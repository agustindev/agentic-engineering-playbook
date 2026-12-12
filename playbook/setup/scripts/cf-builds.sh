#!/usr/bin/env bash
# cf-builds.sh — Pasos 6.4 a 6.4.3: conectar un Worker al repo con Workers Builds, por API.
#
# Uso: playbook/setup/scripts/cf-builds.sh <app> [--branch main]
#
# Configura la receta del playbook (ver CLOUDFLARE_WORKERS_BUILDS.md):
#   Root directory apps/<app>, build "cd ../.. && npm ci && npm run build -w <paquete>" igual en producción y previews,
#   deploy "npx wrangler deploy" en la rama de producción y "npx wrangler versions upload" en las otras,
#   watch path apps/<app>/** y previews activadas.
#
# Requisitos que son de la persona:
#   - La GitHub App de Cloudflare instalada en la organización del repo (solo desde el panel, una vez).
#   - Un token de USUARIO con "Workers Builds Configuration: Edit" y "Workers Scripts: Read" (los de cuenta no sirven).
#   - Un build token en la cuenta (se crea al conectar el primer Worker desde el panel si no hay ninguno).
#
# Si el Worker ya está conectado, muestra su configuración y pregunta si la reemplaza por la receta.
# AVISO: el cuerpo exacto de la API no se pudo probar con una cuenta real; si Cloudflare lo rechaza,
# el script muestra el error y la ficha del panel sigue sirviendo.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

app="${1:-}"; [[ -n "$app" ]] || { sed -n '2,19p' "$0"; exit 1; }
shift; branch="main"
[[ "${1:-}" == "--branch" && -n "${2:-}" ]] && branch="$2"

need_cmd jq; need_cmd gh "Instalá GitHub CLI y hacé gh auth login."
require_cf_env
root="$(repo_root)"; dir="$root/apps/$app"; cfg="$dir/wrangler.jsonc"
[[ -f "$cfg" ]] || die "No existe apps/$app/wrangler.jsonc."
name="$(jsonc_field "$cfg" name)"
pkg="$(jq -r '.name // empty' "$dir/package.json")"; [[ -n "$pkg" ]] || die "apps/$app/package.json no tiene \"name\"."
A="/accounts/$CLOUDFLARE_ACCOUNT_ID"

# 1. Tag del Worker (la API de Builds usa el tag, no el nombre).
tag="$(cf_api GET "$A/workers/scripts" | jq -r --arg n "$name" '.result[] | select(.id==$n) | .tag')"
[[ -n "$tag" ]] || die "El Worker $name no existe en la cuenta. Crealo primero con cf-workers.sh."
prop_set "worker.$app.name" "$name"; prop_set "worker.$app.tag" "$tag"

# 2. Repo de GitHub: de infra.properties o del remoto origin.
repo="$(prop_get github.repo)"
if [[ -z "$repo" ]]; then
  repo="$(git -C "$root" remote get-url origin | sed -E 's#(git@github\.com:|https://github\.com/)##; s#\.git$##')"
  prop_set github.repo "$repo"
fi
repo_json="$(gh api "repos/$repo")" || die "No pude leer $repo en GitHub con gh."
repo_id="$(jq -r .id <<<"$repo_json")"; owner="$(jq -r .owner.login <<<"$repo_json")"; owner_id="$(jq -r .owner.id <<<"$repo_json")"

# 3. Build token de la cuenta (no es el token de la persona: es el que usa el build para desplegar).
tokens="$(cf_api GET "$A/builds/tokens")" || die "No pude listar los build tokens. ¿El token es de USUARIO y tiene 'Workers Builds Configuration: Edit'?"
count="$(jq '.result | length' <<<"$tokens")"
if [[ "$count" == "0" ]]; then
  die "La cuenta no tiene build tokens. Conectá el primer Worker desde el panel (CLOUDFLARE_WORKERS_BUILDS.md) y corré esto para los demás."
elif [[ "$count" == "1" ]]; then
  bt="$(jq -r '.result[0].build_token_uuid' <<<"$tokens")"
else
  info "Hay varios build tokens:"; jq -r '.result[] | "    \(.build_token_uuid)  \(.build_token_name)"' <<<"$tokens"
  read -r -p "¿Cuál uso? (uuid) " bt
fi

build_cmd="cd ../.. && npm ci && npm run build -w $pkg"
settings() { jq -n --arg b "$build_cmd" --arg d "$1" --arg r "apps/$app" --arg p "apps/$app/**" --arg t "$bt" \
  '{build_command:$b, deploy_command:$d, root_directory:$r, path_includes:[$p], build_token_uuid:$t}'; }
prod="$(settings "npx wrangler deploy")"; prev="$(settings "npx wrangler versions upload")"

# 4. ¿Ya está conectado?
if current="$(cf_api GET "$A/builds/workers/$tag" 2>/dev/null)" && [[ "$(jq -r '.result // empty' <<<"$current")" != "" ]]; then
  info "$name ya está conectado. Configuración actual:"
  jq '.result | {branch: .git_repository.branch, previews_enabled, production_settings, previews_base_config}' <<<"$current" 2>/dev/null || jq '.result' <<<"$current"
  confirm "¿La reemplazo por la receta del playbook?" || { info "No cambié nada."; exit 0; }
  body="$(jq -n --argjson p "$prod" --argjson v "$prev" --arg br "$branch" \
    '{git_repository:{branch:$br}, production_settings:$p, previews_enabled:true, previews_base_config:$v}')"
  cf_api PATCH "$A/builds/workers/$tag" "$body" >/dev/null || die "Cloudflare rechazó el cambio (arriba está el error). Hacelo desde el panel con la ficha."
else
  info "Voy a conectar $name a $repo (rama $branch), root apps/$app, con previews en las otras ramas."
  confirm "¿Sigo?" || { info "No cambié nada."; exit 0; }
  body="$(jq -n --arg tag "$tag" --arg oid "$owner_id" --arg own "$owner" --arg rid "$repo_id" --arg rn "${repo#*/}" --arg br "$branch" \
    --argjson p "$prod" --argjson v "$prev" \
    '{script_tag:$tag,
      git_repository:{provider_type:"github", provider_account_id:$oid, provider_account_name:$own, repo_id:$rid, repo_name:$rn, branch:$br},
      production_settings:$p, previews_enabled:true, previews_base_config:$v}')"
  cf_api POST "$A/builds/workers" "$body" >/dev/null || die "Cloudflare rechazó la conexión (arriba está el error). ¿Está instalada la GitHub App de Cloudflare en $owner? Si no, seguí la ficha del panel."
fi

# 5. Verificación.
after="$(cf_api GET "$A/builds/workers/$tag")"
jq -e '.result.previews_enabled == true' <<<"$after" >/dev/null && ok "Previews activadas." || warn "Las previews no quedaron activadas."
ok "$name conectado. Falta probar con una rama (paso 6.4.4) y activar Preview URLs (\"preview_urls\": true en wrangler.jsonc + deploy)."
