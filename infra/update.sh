#!/usr/bin/env bash
# Rolls new code onto an existing deployment without touching the database, secrets or infrastructure: builds both
# images, points the two container apps at them, and sets only the settings you pass. Safe to rerun.
#
# Usage:  infra/update.sh <resource-group> [prefix=aiplay] [tag=git sha]
#
# Optional settings (environment variables; anything left unset keeps its current value):
#   AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET        Google sign-in (OAuth client of type Web application)
#   AUTH_MICROSOFT_ENTRA_ID_ID, AUTH_MICROSOFT_ENTRA_ID_SECRET   Microsoft sign-in for any organisation's work account (app registration, multitenant)
#   AUTH_MICROSOFT_ENTRA_ID_ISSUER            optional: https://login.microsoftonline.com/<tenant-id>/v2.0 to allow one organisation only
#   AUTH_ADMIN_EMAILS                         comma-separated e-mails that become admins on first sign-in
#   AUTH_ALLOWED_DOMAINS                      comma-separated domains allowed to sign in (empty: any Google account)
#   AUTH_ALLOWED_EMAILS                       individual addresses allowed in addition to those domains
#   PLAYGROUND_ORG_CREDITS_USD                the allowance shown on the console (display only; caps are set under Admin -> Budgets)
#   ALLOW_DEV_LOGIN                           true | false: the password-less demo accounts on the sign-in page (turned off when
#                                             Google, Microsoft or approvals are set, unless given). People sign in with their
#                                             work e-mail and a password instead: "Request access", then an admin approves.
#   PLAYGROUND_APPROVAL_REQUIRED              true | false: new accounts wait for approval
#   PLAYGROUND_APPROVAL_EMAIL                 who receives access requests, e.g. bonda.career@gmail.com
#   PLAYGROUND_APPROVAL_AUTO                  addresses or @domains approved without a request
#   PLAYGROUND_SMTP_HOST, PLAYGROUND_SMTP_PORT, PLAYGROUND_SMTP_USER, PLAYGROUND_SMTP_PASSWORD   outgoing mail (Gmail: smtp.gmail.com, 587, the address, an app password)
#   PLAYGROUND_TRIAL_ENDS_AT=YYYY-MM-DD, PLAYGROUND_TRIAL_LICENSEE, PLAYGROUND_TRIAL_CONTACT, PLAYGROUND_EVALUATION_MODE=true
#                                             starting values for the evaluation controls (admins change them later under Admin -> Settings)
#   IMAGE_BUILD=skip                          the images were already pushed with this tag (GitHub "Build and push images" workflow)
set -euo pipefail

RG="${1:?resource group}"
PREFIX="${2:-aiplay}"
TAG="${3:-$(git rev-parse --short HEAD 2>/dev/null || echo latest)}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API_APP="${PREFIX}-api"
WEB_APP="${PREFIX}-web"

say() { echo "[$(date +%H:%M:%S)] $*"; }
say "finding the registry and the web app in $RG"
ACR_NAME=$(az acr list --resource-group "$RG" --query "[?starts_with(name, '${PREFIX}acr')].name | [0]" -o tsv)
[[ -n "$ACR_NAME" ]] || { echo "no registry named ${PREFIX}acr* in $RG" >&2; exit 1; }
LOGIN_SERVER=$(az acr show --name "$ACR_NAME" --query loginServer -o tsv)
WEB_FQDN=$(az containerapp show -n "$WEB_APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)
say "registry $LOGIN_SERVER · web https://$WEB_FQDN · tag $TAG"

if [[ "${IMAGE_BUILD:-acr}" == "acr" ]]; then
  say "1/4 building the in-browser notebook runtime (3-6 minutes, downloads Pyodide)"
  ( cd "$ROOT" && npm run build:jupyterlite )
  say "1/4 building the API image in Azure (about 3 minutes)"
  az acr build --registry "$ACR_NAME" --image "playground-api:$TAG" --file "$ROOT/apps/api/Dockerfile" "$ROOT/apps/api" --output none
  say "1/4 building the web image in Azure (about 5 minutes)"
  az acr build --registry "$ACR_NAME" --image "playground-web:$TAG" --file "$ROOT/apps/web/Dockerfile" --build-arg NEXT_PUBLIC_BRAND="${NEXT_PUBLIC_BRAND:-wns}" "$ROOT" --output none
else
  say "1/4 using images already pushed with tag $TAG"
fi

say "2/4 secrets"
[[ -n "${PLAYGROUND_SMTP_PASSWORD:-}" ]] && az containerapp secret set -n "$API_APP" -g "$RG" --secrets "smtp-password=$PLAYGROUND_SMTP_PASSWORD" --output none
[[ -n "${AUTH_GOOGLE_SECRET:-}" ]] && az containerapp secret set -n "$WEB_APP" -g "$RG" --secrets "google-client-secret=$AUTH_GOOGLE_SECRET" --output none
[[ -n "${AUTH_MICROSOFT_ENTRA_ID_SECRET:-}" ]] && az containerapp secret set -n "$WEB_APP" -g "$RG" --secrets "entra-client-secret=$AUTH_MICROSOFT_ENTRA_ID_SECRET" --output none

api_env=("PLAYGROUND_PUBLIC_URL=https://$WEB_FQDN" "PLAYGROUND_APP_NAME=${PLAYGROUND_APP_NAME:-WNS Agentic AI Playground}")
for v in PLAYGROUND_APPROVAL_REQUIRED PLAYGROUND_APPROVAL_EMAIL PLAYGROUND_APPROVAL_AUTO PLAYGROUND_SMTP_HOST PLAYGROUND_SMTP_PORT PLAYGROUND_SMTP_USER PLAYGROUND_TRIAL_ENDS_AT PLAYGROUND_TRIAL_LICENSEE PLAYGROUND_TRIAL_CONTACT PLAYGROUND_EVALUATION_MODE PLAYGROUND_ORG_CREDITS_USD; do
  [[ -n "${!v:-}" ]] && api_env+=("$v=${!v}")
done
[[ -n "${PLAYGROUND_SMTP_USER:-}" ]] && api_env+=("PLAYGROUND_SMTP_FROM=${PLAYGROUND_SMTP_FROM:-$PLAYGROUND_SMTP_USER}")
[[ -n "${PLAYGROUND_SMTP_PASSWORD:-}" ]] && api_env+=("PLAYGROUND_SMTP_PASSWORD=secretref:smtp-password")

web_env=()
[[ -n "${AUTH_GOOGLE_ID:-}" ]] && web_env+=("AUTH_GOOGLE_ID=$AUTH_GOOGLE_ID")
[[ -n "${AUTH_GOOGLE_SECRET:-}" ]] && web_env+=("AUTH_GOOGLE_SECRET=secretref:google-client-secret")
[[ -n "${AUTH_MICROSOFT_ENTRA_ID_ID:-}" ]] && web_env+=("AUTH_MICROSOFT_ENTRA_ID_ID=$AUTH_MICROSOFT_ENTRA_ID_ID")
[[ -n "${AUTH_MICROSOFT_ENTRA_ID_SECRET:-}" ]] && web_env+=("AUTH_MICROSOFT_ENTRA_ID_SECRET=secretref:entra-client-secret")
[[ -n "${AUTH_MICROSOFT_ENTRA_ID_ISSUER:-}" ]] && web_env+=("AUTH_MICROSOFT_ENTRA_ID_ISSUER=$AUTH_MICROSOFT_ENTRA_ID_ISSUER")
for v in AUTH_ADMIN_EMAILS AUTH_ALLOWED_DOMAINS AUTH_ALLOWED_EMAILS; do [[ -n "${!v:-}" ]] && web_env+=("$v=${!v}"); done
if [[ -n "${ALLOW_DEV_LOGIN:-}" ]]; then web_env+=("ALLOW_DEV_LOGIN=$ALLOW_DEV_LOGIN")
elif [[ -n "${AUTH_GOOGLE_ID:-}${AUTH_MICROSOFT_ENTRA_ID_ID:-}" || "${PLAYGROUND_APPROVAL_REQUIRED:-}" == "true" ]]; then web_env+=("ALLOW_DEV_LOGIN=false"); fi  # real sign-in replaces the password-less pilot accounts (they would skip approval)

say "3/4 rolling out the new images"
az containerapp update -n "$API_APP" -g "$RG" --image "$LOGIN_SERVER/playground-api:$TAG" --set-env-vars "${api_env[@]}" --output none
if [[ ${#web_env[@]} -gt 0 ]]; then
  az containerapp update -n "$WEB_APP" -g "$RG" --image "$LOGIN_SERVER/playground-web:$TAG" --set-env-vars "${web_env[@]}" --output none
else
  az containerapp update -n "$WEB_APP" -g "$RG" --image "$LOGIN_SERVER/playground-web:$TAG" --output none
fi

say "4/4 waiting for the app to answer"
for _ in $(seq 1 30); do
  if curl -fsS "https://$WEB_FQDN/api/health" | grep -q '"api":"online"'; then say "live: https://$WEB_FQDN"; exit 0; fi
  sleep 10
done
echo "not healthy after five minutes; check: az containerapp logs show -n $WEB_APP -g $RG --follow (and -n $API_APP)" >&2
exit 1
