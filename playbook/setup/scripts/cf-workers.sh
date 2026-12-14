#!/usr/bin/env bash
# cf-workers.sh — Paso 6.3: un Worker por app, creado en la cuenta del proyecto.
#
# Uso:
#   playbook/setup/scripts/cf-workers.sh                  # todas las apps/<app> con wrangler.jsonc
#   playbook/setup/scripts/cf-workers.sh site api         # solo esas
#   playbook/setup/scripts/cf-workers.sh --placeholder backoffice
#       crea un Worker "Hello world" con el nombre de la app, sin URL pública, para poder
#       conectarlo a Workers Builds antes de que la app tenga código. El primer build lo reemplaza.
#   playbook/setup/scripts/cf-workers.sh --deploy site    # vuelve a desplegar aunque ya exista
#
# Pregunta antes de crear cada Worker. Si ya existe, no lo toca (salvo --deploy).
# Anota worker.<app>.name (y .url si tiene workers.dev) en infra.properties.
# Comandos que usa: ver playbook/setup/WRANGLER_AND_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

mode="code"; redeploy=0; apps=()
for a in "$@"; do
  case "$a" in
    --placeholder) mode="placeholder" ;;
    --deploy) redeploy=1 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    -*) die "Opción desconocida: $a (ver --help)" ;;
    *) apps+=("$a") ;;
  esac
done

need_cmd jq; need_cmd curl; need_cmd node "Instalá Node."; need_cmd npx "Instalá Node."
require_cf_env
root="$(repo_root)"

existing="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts" | jq -r '.result[].id')"

app_list=()
while IFS= read -r a; do app_list+=("$a"); done < <(list_apps "${apps[@]+"${apps[@]}"}")
[[ ${#app_list[@]} -gt 0 ]] || die "No encontré apps/<app>/wrangler.jsonc."

for app in "${app_list[@]}"; do
  dir="$root/apps/$app"; cfg="$dir/wrangler.jsonc"
  [[ -f "$cfg" ]] || { warn "apps/$app no tiene wrangler.jsonc, la salteo."; continue; }
  name="$(jsonc_field "$cfg" name)"; [[ -n "$name" ]] || die "apps/$app/wrangler.jsonc no tiene \"name\"."
  acc="$(jsonc_field "$cfg" account_id || true)"
  [[ -z "$acc" || "$acc" == "$CLOUDFLARE_ACCOUNT_ID" ]] || die "apps/$app/wrangler.jsonc apunta a otra cuenta ($acc). Corregilo antes de desplegar."

  if grep -qx "$name" <<<"$existing" && [[ $redeploy -eq 0 ]]; then
    ok "$name ya existe en la cuenta. No lo toco (usá --deploy para volver a desplegar)."
    prop_set "worker.$app.name" "$name"
    continue
  fi

  if [[ "$mode" == "placeholder" ]]; then
    confirm "¿Creo el Worker $name como placeholder (Hello world, sin URL pública)?" || { info "Salteado: $name"; continue; }
    tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
    printf 'export default { fetch() { return new Response("Hello world"); } };\n' > "$tmp/index.js"
    jq -n --arg n "$name" --arg a "$CLOUDFLARE_ACCOUNT_ID" --arg d "$(date -u +%F)" \
      '{name:$n, account_id:$a, main:"index.js", compatibility_date:$d, workers_dev:false, preview_urls:false}' > "$tmp/wrangler.json"
    wrangler_en "$tmp" deploy
    rm -rf "$tmp"; trap - EXIT
  else
    confirm "¿Construyo y despliego $name desde apps/$app?" || { info "Salteado: $name"; continue; }
    pkg="$(jq -r '.name // empty' "$dir/package.json" 2>/dev/null || true)"
    if [[ -n "$pkg" ]] && jq -e '.scripts.build' "$dir/package.json" >/dev/null 2>&1; then
      pm_build "$pkg"
    fi
    wrangler_en "$dir" deploy
  fi

  # Verificación: el Worker aparece en la cuenta del proyecto.
  if cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts" | jq -e --arg n "$name" '.result[] | select(.id==$n)' >/dev/null; then
    ok "$name está en la cuenta $CLOUDFLARE_ACCOUNT_ID."
    prop_set "worker.$app.name" "$name"
    sub="$(prop_get cloudflare.workers_subdomain)"
    if [[ -n "$sub" && "$mode" != "placeholder" && "$(jsonc_field "$cfg" workers_dev || true)" != "false" ]]; then
      prop_set "worker.$app.url" "https://$name.$sub"
    fi
  else
    die "$name no aparece en la cuenta del proyecto. Revisá en qué cuenta quedó."
  fi
done
