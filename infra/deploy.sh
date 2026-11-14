#!/usr/bin/env bash
# Deploys the Enterprise AI Playground to Azure in four steps: resource group, registry and images, infrastructure, smoke test.
# Usage:  PG_PASSWORD=... PLAYGROUND_INTERNAL_KEY=... AUTH_SECRET=... PLAYGROUND_KEY_ENCRYPTION_KEY=... ANTHROPIC_API_KEY=... infra/deploy.sh <resource-group> <location> [prefix] [tag]
# Requires: az CLI signed in (az login). Images are built by `az acr build` in the cloud, so no local Docker is needed.
set -euo pipefail

RG="${1:?resource group}"
LOCATION="${2:-westeurope}"
PREFIX="${3:-aiplay}"
TAG="${4:-$(git rev-parse --short HEAD 2>/dev/null || echo latest)}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

: "${PG_PASSWORD:?set PG_PASSWORD}"
: "${PLAYGROUND_INTERNAL_KEY:?set PLAYGROUND_INTERNAL_KEY}"
: "${AUTH_SECRET:?set AUTH_SECRET}"
: "${PLAYGROUND_KEY_ENCRYPTION_KEY:?set PLAYGROUND_KEY_ENCRYPTION_KEY (python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())')}"

echo "1/4 resource group $RG in $LOCATION"
az group create --name "$RG" --location "$LOCATION" --output none

echo "2/4 registry and images (built in Azure)"
ACR_NAME=$(az acr list --resource-group "$RG" --query "[?starts_with(name, '${PREFIX}acr')].name | [0]" -o tsv)
if [[ -z "$ACR_NAME" ]]; then
  # First run: create the registry with a deterministic name the template will adopt (same prefix, same resource group hash).
  # shasum on macOS, sha1sum on Linux and Azure Cloud Shell: the same SHA-1, so the name is the same either way.
  SHA1=$(command -v shasum || command -v sha1sum)
  ACR_NAME="${PREFIX}acr$(az group show --name "$RG" --query id -o tsv | "$SHA1" | cut -c1-13)"
  az acr create --resource-group "$RG" --name "$ACR_NAME" --sku Basic --admin-enabled true --output none
fi
LOGIN_SERVER=$(az acr show --name "$ACR_NAME" --query loginServer -o tsv)
# IMAGE_BUILD=acr (default) builds in Azure with ACR Tasks. Subscriptions where ACR Tasks are not permitted use
# IMAGE_BUILD=skip: build and push the images first with the "Build and push images" GitHub Actions workflow
# (.github/workflows/images.yml, tag = the git sha) and rerun this script with the same tag.
IMAGE_BUILD="${IMAGE_BUILD:-acr}"
if [[ "$IMAGE_BUILD" == "acr" ]]; then
  ( cd "$ROOT" && npm run build:jupyterlite >/dev/null )
  az acr build --registry "$ACR_NAME" --image "playground-api:$TAG" --file "$ROOT/apps/api/Dockerfile" "$ROOT/apps/api" --output none
  az acr build --registry "$ACR_NAME" --image "playground-web:$TAG" --file "$ROOT/apps/web/Dockerfile" --build-arg NEXT_PUBLIC_BRAND="${NEXT_PUBLIC_BRAND:-wns}" "$ROOT" --output none
else
  for repo in playground-api playground-web; do
    az acr repository show-tags --name "$ACR_NAME" --repository "$repo" --query "[?@=='$TAG'] | [0]" -o tsv | grep -q "$TAG" \
      || { echo "image $repo:$TAG is not in $LOGIN_SERVER; run the images workflow with tag=$TAG first" >&2; exit 1; }
  done
fi

echo "3/4 infrastructure"
az deployment group create \
  --resource-group "$RG" \
  --template-file "$ROOT/infra/bicep/main.bicep" \
  --parameters prefix="$PREFIX" \
               registryName="$ACR_NAME" \
               apiImage="$LOGIN_SERVER/playground-api:$TAG" \
               webImage="$LOGIN_SERVER/playground-web:$TAG" \
               postgresPassword="$PG_PASSWORD" \
               postgresLocation="${PG_LOCATION:-$LOCATION}" \
               postgresSku="${PG_SKU:-}" \
               postgresServerName="${PG_NAME:-}" \
               externalDatabaseUrl="${EXTERNAL_DATABASE_URL:-}" \
               postgresTier="${PG_TIER:-}" \
               internalKey="$PLAYGROUND_INTERNAL_KEY" \
               authSecret="$AUTH_SECRET" \
               anthropicApiKey="${ANTHROPIC_API_KEY:-}" \
               openaiApiKey="${OPENAI_API_KEY:-}" \
               geminiApiKey="${GEMINI_API_KEY:-}" \
               deepseekApiKey="${DEEPSEEK_API_KEY:-}" \
               nvidiaNimApiKey="${NVIDIA_NIM_API_KEY:-}" \
               mistralApiKey="${MISTRAL_API_KEY:-}" \
               xaiApiKey="${XAI_API_KEY:-}" \
               groqApiKey="${GROQ_API_KEY:-}" \
               keyEncryptionKey="$PLAYGROUND_KEY_ENCRYPTION_KEY" \
               entraClientId="${AUTH_MICROSOFT_ENTRA_ID_ID:-}" \
               entraClientSecret="${AUTH_MICROSOFT_ENTRA_ID_SECRET:-}" \
               entraIssuer="${AUTH_MICROSOFT_ENTRA_ID_ISSUER:-}" \
               oidcIssuer="${AUTH_OIDC_ISSUER:-}" \
               oidcClientId="${AUTH_OIDC_ID:-}" \
               oidcClientSecret="${AUTH_OIDC_SECRET:-}" \
               oidcName="${AUTH_OIDC_NAME:-Company sign-in}" \
               allowedDomains="${AUTH_ALLOWED_DOMAINS:-}" \
               adminEmails="${AUTH_ADMIN_EMAILS:-}" \
               appName="${PLAYGROUND_APP_NAME:-Enterprise AI Playground}" \
               googleClientId="${AUTH_GOOGLE_ID:-}" \
               googleClientSecret="${AUTH_GOOGLE_SECRET:-}" \
               allowDevLogin="${ALLOW_DEV_LOGIN:-auto}" \
               approvalRequired="${PLAYGROUND_APPROVAL_REQUIRED:-false}" \
               approvalEmail="${PLAYGROUND_APPROVAL_EMAIL:-}" \
               approvalAuto="${PLAYGROUND_APPROVAL_AUTO:-}" \
               smtpHost="${PLAYGROUND_SMTP_HOST:-}" \
               smtpPort="${PLAYGROUND_SMTP_PORT:-587}" \
               smtpUser="${PLAYGROUND_SMTP_USER:-}" \
               smtpPassword="${PLAYGROUND_SMTP_PASSWORD:-}" \
  --query "properties.outputs" -o json > "$ROOT/infra/last-deployment.json"

# Container Apps read secrets only when a revision starts. A rerun can change the shared internal key and session
# secret, so both apps get a new revision here and always run with the same, current values.
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
for app in "${PREFIX}-api" "${PREFIX}-web"; do
  az containerapp update -n "$app" -g "$RG" --set-env-vars "PLAYGROUND_DEPLOYED_AT=$STAMP" --output none
done

WEB_URL=$(python3 -c "import json; print(json.load(open('$ROOT/infra/last-deployment.json'))['webUrl']['value'])")

echo "4/4 smoke test"
for _ in $(seq 1 30); do
  # The web app answers even when the API is down, so wait until it reports the API online too.
  if curl -fsS "$WEB_URL/api/health" 2>/dev/null | grep -q '"api":"online"'; then echo "web and API are up: $WEB_URL"; exit 0; fi
  sleep 10
done
echo "web or API not ready within five minutes; check: az containerapp logs show -n ${PREFIX}-api -g $RG --type console --tail 80" >&2
exit 1
