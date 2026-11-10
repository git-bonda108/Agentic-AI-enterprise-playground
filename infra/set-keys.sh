#!/usr/bin/env bash
# Adds or replaces the platform's AI provider keys on a running deployment, then restarts the API so they take effect.
# Keys are typed with hidden input, stored as Container App secrets, and never printed. Press Enter to skip a provider
# (its current key, if any, stays as it is).
#
# Usage:  infra/set-keys.sh <resource-group> [prefix=aiplay]
#   WNS edition:        infra/set-keys.sh rg-ai-playground aiplay
#   Unbranded edition:  infra/set-keys.sh rg-ai-playground-demo aiplaydemo
set -euo pipefail

RG="${1:?resource group}"
PREFIX="${2:-aiplay}"
APP="${PREFIX}-api"

az containerapp show -n "$APP" -g "$RG" --query name -o tsv >/dev/null 2>&1 \
  || { echo "No container app '$APP' in '$RG'. Deploy first (infra/deploy.sh), then run this again." >&2; exit 1; }

# label | secret name | environment variable
PROVIDERS=(
  "Anthropic|anthropic-api-key|ANTHROPIC_API_KEY"
  "OpenAI|openai-api-key|OPENAI_API_KEY"
  "Azure OpenAI|azure-api-key|AZURE_API_KEY"
  "Google Gemini|gemini-api-key|GEMINI_API_KEY"
  "DeepSeek|deepseek-api-key|DEEPSEEK_API_KEY"
  "Groq|groq-api-key|GROQ_API_KEY"
  "Mistral|mistral-api-key|MISTRAL_API_KEY"
  "xAI|xai-api-key|XAI_API_KEY"
  "NVIDIA NIM|nvidia-nim-api-key|NVIDIA_NIM_API_KEY"
  "Cohere|cohere-api-key|COHERE_API_KEY"
  "Hugging Face|huggingface-api-key|HUGGINGFACE_API_KEY"
)

echo "Updating keys on $APP in $RG. Paste each key and press Enter (input is hidden); press Enter alone to skip."
secrets=(); envs=(); changed=()
for p in "${PROVIDERS[@]}"; do
  IFS='|' read -r label secret env <<<"$p"
  read -r -s -p "  $label key: " value; echo
  value="$(printf '%s' "$value" | tr -d '[:space:]')"
  if [[ -n "$value" ]]; then
    secrets+=("$secret=$value"); envs+=("$env=secretref:$secret"); changed+=("$label")
    if [[ "$env" == "AZURE_API_KEY" ]]; then
      read -r -p "  Azure OpenAI endpoint (e.g. https://<resource>.openai.azure.com): " base
      [[ -n "$base" ]] && envs+=("AZURE_API_BASE=$base")
    fi
  fi
done

if [[ ${#secrets[@]} -eq 0 ]]; then echo "No keys entered; nothing changed."; exit 0; fi

az containerapp secret set -n "$APP" -g "$RG" --secrets "${secrets[@]}" --output none
# The timestamp guarantees a new revision, so the API restarts and reads the new secret values even when only a value changed.
az containerapp update -n "$APP" -g "$RG" --set-env-vars "${envs[@]}" "PLAYGROUND_KEYS_UPDATED_AT=$(date -u +%Y%m%dT%H%M%SZ)" --output none
unset value secrets

echo "Updated: ${changed[*]}"
echo "The API restarts with the new keys in about a minute. Check Admin -> Settings in the app: each provider shows 'Configured'."
