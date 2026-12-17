#!/usr/bin/env bash
# cf-builds.sh — Pasos 6.4 a 6.4.5: Workers Builds de cada Worker.
#
# Uso:
#   playbook/setup/scripts/cf-builds.sh [app…]              Imprime la checklist del panel, con los valores de cada Worker.
#   playbook/setup/scripts/cf-builds.sh <app> --api [--branch main] [--build-token <uuid>]
#                                                           Lo configura por la API. Probado reconfigurando un Worker ya conectado
#                                                           (PATCH); conectar desde cero (POST) sigue SIN PROBAR.
#                                                           --build-token elige el build token si la cuenta tiene varios.
#
# Wrangler NO configura Workers Builds: no tiene comandos para el Root directory, el build, las ramas, las previews
# ni los watch paths, y el login de Wrangler no tiene permiso para la API de Builds. En un proyecto real todos esos
# campos se cargaron a mano en el panel (Settings → Build). Por eso el modo normal de este script es la checklist:
# lee infra.properties, el wrangler.jsonc y los package.json, y muestra el valor exacto de cada campo para copiar.
#
# El modo --api necesita un token de USUARIO creado por la persona con "Workers Builds Configuration: Edit" y
# "Workers Scripts: Read", la GitHub App de Cloudflare instalada en la organización y un build token en la cuenta.
# Si falta el token o el permiso, o Cloudflare rechaza el cambio, se detiene y muestra la checklist manual.
#
# Watch paths: apps/<app>/*, packages/<paquete>/* y database/* (o database-<nombre>/*) por cada paquete del monorepo
# que la app usa, package.json y el lockfile de la raíz. Se pueden fijar a mano con worker.<app>.watch_paths=a,b,c en infra.properties.
# Comandos que usa: ver playbook/setup/WRANGLER_AND_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

apps=(); mode="checklist"; branch="main"; build_token=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --api) mode="api" ;;
    --branch) need_arg "$1" "${2:-}"; branch="$2"; shift ;;
    --build-token) need_arg "$1" "${2:-}"; build_token="$2"; shift ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    -*) die "Opción desconocida: $1 (ver --help)" ;;
    *) apps+=("$1") ;;
  esac
  shift
done

need_cmd jq; need_cmd node "Instalá Node."
root="$(repo_root)"

# Lockfile y gestor de paquetes de la raíz (pnpm-lock.yaml → pnpm; si no, npm).
pm_detect
lockfile="$LOCKFILE"
build_cmd_for() { pm_build_cmd "$1"; }

# Watch paths de una app: los de infra.properties si están; si no, se calculan y se anotan.
watch_paths_for() {
  local app="$1" fixed deps d pname out
  fixed="$(prop_get "worker.$app.watch_paths")"
  if [[ -n "$fixed" ]]; then printf '%s' "$fixed"; return; fi
  out="apps/$app/*"
  deps="$(jq -r '((.dependencies // {}) + (.devDependencies // {})) | keys[]' "$root/apps/$app/package.json" 2>/dev/null || true)"
  # Los paquetes compartidos (packages/*) y la base, que vive en la raíz (database/, o database-<nombre>/ si hay más
  # de una; guidelines, sección 14.8).
  for d in "$root"/packages/*/ "$root"/database/ "$root"/database-*/; do
    [[ -f "$d/package.json" ]] || continue
    pname="$(jq -r '.name // empty' "$d/package.json")"
    if [[ -n "$pname" ]] && grep -qxF "$pname" <<<"$deps"; then d="${d#"$root"/}"; out="$out,${d%/}/*"; fi
  done
  out="$out,package.json,$lockfile"
  prop_set "worker.$app.watch_paths" "$out" >/dev/null 2>&1 || true
  printf '%s' "$out"
}

# Preview command de las otras ramas: Worker Previews con el bloque "previews" del wrangler.jsonc
# (scripts/upload-preview.sh; en develop, el Preview "dev"). Ver CI_CD.md, sección 3.
preview_cmd_for() {
  printf 'npm run upload:preview'
}

# Imprime la checklist del panel para una app, con los valores ya resueltos.
checklist() {
  local app="$1" dir cfg name pkg repo acct wp bc aux
  dir="$root/apps/$app"; cfg="$dir/wrangler.jsonc"
  [[ -f "$cfg" ]] || die "No existe apps/$app/wrangler.jsonc."
  name="$(prop_get "worker.$app.name")"; [[ -n "$name" && "$name" != *"<"* ]] || name="$(jsonc_field "$cfg" name)"
  pkg="$(jq -r '.name // empty' "$dir/package.json" 2>/dev/null || true)"; [[ -n "$pkg" ]] || pkg="@<scope>/$app"
  repo="$(prop_get github.repo)"
  [[ -n "$repo" ]] || repo="$(git -C "$root" remote get-url origin 2>/dev/null | sed -E 's#(git@github\.com:|https://github\.com/)##; s#\.git$##' || true)"
  acct="$(prop_get cloudflare.account_name)"
  wp="$(watch_paths_for "$app")"; bc="$(build_cmd_for "$pkg")"

  printf '\n### Worker %s (apps/%s)%s\n\n' "$name" "$app" "${acct:+, cuenta $acct}"
  printf 'Workers & Pages → %s → Settings → Build. Cargá cada campo y confirmá con "listo".\n\n' "$name"
  printf '| # | Campo | Dónde | Valor |\n|---|---|---|---|\n'
  printf '| 1 | Nombre del Worker | Settings → General | `%s` |\n' "$name"
  printf '| 2 | Git repository | Settings → Build → Git repository | `%s` |\n' "${repo:-<org>/<repo>}"
  printf '| 3 | Root directory | Build configuration (al crear: Advanced settings → Path) | `apps/%s` |\n' "$app"
  printf '| 4 | Build command | Build configuration | `%s` |\n' "$bc"
  printf '| 5 | Deploy command | Build configuration | `npx wrangler deploy` |\n'
  printf '| 6 | Preview command (otras ramas) | Build configuration | `%s` |\n' "$(preview_cmd_for "$cfg")"
  printf '| 7 | Production branch | Branch control | `%s` |\n' "$branch"
  printf '| 8 | Builds for non-production branches | Branch control | activado (todas las ramas) |\n'
  printf '| 9 | Build watch paths → Include | Build watch paths | %s |\n' "$(sed -E 's/([^,]+)/`\1`/g; s/,/, /g' <<<"$wp")"
  printf '| 10 | Build watch paths → Exclude | Build watch paths | vacío |\n'
  printf '| 11 | Preview URLs | Settings → Domains & Routes | Enable |\n'
  printf '| 12 | API token | al conectar el repo | el que crea Cloudflare en ese paso; no se pega ninguno |\n'
  [[ "$(jsonc_json "$cfg" | jq -r 'has("previews")')" == "true" ]] || printf '\n**Ojo:** apps/%s/wrangler.jsonc no tiene el bloque `previews`: dev (los Worker Previews) no tendría sus bindings. Ver CI_CD.md, sección 3.3.\n' "$app"
  grep -q '"upload:preview"' "$dir/package.json" 2>/dev/null || printf '\n**Ojo:** apps/%s/package.json no tiene el script `upload:preview` (`sh ../../scripts/upload-preview.sh`).\n' "$app"
  for aux in "$dir"/wrangler.*.jsonc; do
    [[ -f "$aux" ]] || continue
    printf '\nWorker auxiliar `%s` (%s): mismos campos 2, 3, 4, 7 a 10; deploy `npx wrangler deploy -c %s` y Preview command `npm run upload:preview -- -c %s`.\n' \
      "$(jsonc_field "$aux" name)" "$(basename "$aux")" "$(basename "$aux")" "$(basename "$aux")"
  done
  printf '\nNo tocar **Disable builds**. Después: paso 6.4.4 (dev publicado desde develop) y 6.4.5 (la persona confirma estos campos).\n'
}

if [[ ${#apps[@]} -eq 0 ]]; then
  [[ "$mode" == "api" ]] && die "Con --api pasá una sola app: cf-builds.sh <app> --api"
  while IFS= read -r a; do apps+=("$a"); done < <(list_apps)
  [[ ${#apps[@]} -gt 0 ]] || die "No encontré apps/*/wrangler.jsonc."
fi

if [[ "$mode" == "checklist" ]]; then
  info "Workers Builds se configura en el panel de Cloudflare: Wrangler no tiene comandos para esto."
  for a in "${apps[@]}"; do checklist "$a"; done
  exit 0
fi

# ---------------------------------------------------------------------------
# Modo --api (PATCH probado en una cuenta real; POST sin probar). Ante cualquier falta, muestra la checklist y sale con 2.
# ---------------------------------------------------------------------------
app="${apps[0]}"
fallback() { warn "$1"; warn "Workers Builds queda para el panel. Esta es la checklist:"; checklist "$app"; exit 2; }

load_env_local
[[ -n "${CLOUDFLARE_API_TOKEN:-}" ]] || fallback "No hay CLOUDFLARE_API_TOKEN en la terminal. El login de Wrangler no sirve para la API de Builds."
need_cmd gh "Instalá GitHub CLI y hacé gh auth login."
require_cf_env
dir="$root/apps/$app"; cfg="$dir/wrangler.jsonc"
[[ -f "$cfg" ]] || die "No existe apps/$app/wrangler.jsonc."
name="$(jsonc_field "$cfg" name)"
pkg="$(jq -r '.name // empty' "$dir/package.json")"; [[ -n "$pkg" ]] || die "apps/$app/package.json no tiene \"name\"."
A="/accounts/$CLOUDFLARE_ACCOUNT_ID"

# 1. Tag del Worker (la API de Builds usa el tag, no el nombre).
scripts="$(cf_api GET "$A/workers/scripts")" || fallback "El token no puede leer los Workers (falta 'Workers Scripts: Read')."
tag="$(jq -r --arg n "$name" '.result[] | select(.id==$n) | .tag' <<<"$scripts")"
[[ -n "$tag" ]] || die "El Worker $name no existe en la cuenta. Crealo primero con cf-workers.sh."
prop_set "worker.$app.name" "$name"; prop_set "worker.$app.tag" "$tag"

# 2. Build token de la cuenta: si no se pueden listar, el token no tiene permiso de Workers Builds.
tokens="$(cf_api GET "$A/builds/tokens")" || fallback "El token no tiene permiso de Workers Builds (hace falta un token de USUARIO con 'Workers Builds Configuration: Edit')."
count="$(jq '.result | length' <<<"$tokens")"
if [[ "$count" == "0" ]]; then
  fallback "La cuenta no tiene build tokens: se crea al conectar el primer Worker desde el panel."
elif [[ -n "$build_token" ]]; then
  jq -e --arg t "$build_token" '.result[] | select(.build_token_uuid == $t)' <<<"$tokens" >/dev/null \
    || die "El build token $build_token no está en la cuenta. Corré sin --build-token para ver la lista."
  bt="$build_token"
elif [[ "$count" == "1" ]]; then
  bt="$(jq -r '.result[0].build_token_uuid' <<<"$tokens")"
else
  info "Hay varios build tokens:"; jq -r '.result[] | "    \(.build_token_uuid)  \(.build_token_name)"' <<<"$tokens"
  [[ -t 0 ]] || die "Hay varios build tokens y no hay terminal para preguntar: elegí uno y pasalo con --build-token <uuid>."
  read -r -p "¿Cuál uso? (uuid) " bt || true
  jq -e --arg t "$bt" '.result[] | select(.build_token_uuid == $t)' <<<"$tokens" >/dev/null || die "Ese build token no está en la lista."
fi

# 3. Repo de GitHub: de infra.properties o del remoto origin.
repo="$(prop_get github.repo)"
if [[ -z "$repo" ]]; then
  repo="$(git -C "$root" remote get-url origin | sed -E 's#(git@github\.com:|https://github\.com/)##; s#\.git$##')"
  prop_set github.repo "$repo"
fi
repo_json="$(gh api "repos/$repo")" || die "No pude leer $repo en GitHub con gh."
repo_id="$(jq -r .id <<<"$repo_json")"; owner="$(jq -r .owner.login <<<"$repo_json")"; owner_id="$(jq -r .owner.id <<<"$repo_json")"

build_cmd="$(build_cmd_for "$pkg")"
paths_json="$(watch_paths_for "$app" | jq -R 'split(",")')"
settings() { jq -n --arg b "$build_cmd" --arg d "$1" --arg r "apps/$app" --argjson p "$paths_json" --arg t "$bt" \
  '{build_command:$b, deploy_command:$d, root_directory:$r, path_includes:$p, path_excludes:[], build_token_uuid:$t}'; }
prod="$(settings "npx wrangler deploy")"; prev="$(settings "$(preview_cmd_for "$root/apps/$app/wrangler.jsonc")")"

# 4. ¿Ya está conectado?
if current="$(cf_api GET "$A/builds/workers/$tag" 2>/dev/null)" && [[ "$(jq -r '.result // empty' <<<"$current")" != "" ]]; then
  info "$name ya está conectado. Configuración actual:"
  jq '.result | {branch: .git_repository.branch, previews_enabled, production_settings, previews_base_config}' <<<"$current" 2>/dev/null || jq '.result' <<<"$current"
  confirm "¿La reemplazo por la receta del playbook?" || { info "No cambié nada."; exit 0; }
  body="$(jq -n --argjson p "$prod" --argjson v "$prev" --arg br "$branch" \
    '{git_repository:{branch:$br}, production_settings:$p, previews_enabled:true, previews_base_config:$v}')"
  cf_api PATCH "$A/builds/workers/$tag" "$body" >/dev/null || fallback "Cloudflare rechazó el cambio (arriba está el error)."
else
  info "Voy a conectar $name a $repo (rama $branch), root apps/$app, con previews en las otras ramas."
  confirm "¿Sigo?" || { info "No cambié nada."; exit 0; }
  body="$(jq -n --arg tag "$tag" --arg oid "$owner_id" --arg own "$owner" --arg rid "$repo_id" --arg rn "${repo#*/}" --arg br "$branch" \
    --argjson p "$prod" --argjson v "$prev" \
    '{script_tag:$tag,
      git_repository:{provider_type:"github", provider_account_id:$oid, provider_account_name:$own, repo_id:$rid, repo_name:$rn, branch:$br},
      production_settings:$p, previews_enabled:true, previews_base_config:$v}')"
  cf_api POST "$A/builds/workers" "$body" >/dev/null || fallback "Cloudflare rechazó la conexión (arriba está el error). ¿Está instalada la GitHub App de Cloudflare en $owner?"
fi

# 5. El trigger de las otras ramas. Probado en una cuenta real: el PATCH deja previews_enabled en true pero NO crea
#    el trigger que construye las ramas que no son la de producción, así que develop no publica dev. Si falta, se crea
#    con POST /builds/triggers, copiando el de producción y cambiando ramas y deploy command.
triggers="$(cf_api GET "$A/builds/workers/$tag/triggers")" || fallback "No pude leer los triggers de $name."
if jq -e --arg br "$branch" '.result[] | select((.branch_excludes // []) | index($br))' <<<"$triggers" >/dev/null; then
  ok "El trigger de las otras ramas ya existe."
else
  prod_trigger="$(jq --arg br "$branch" '[.result[] | select(.branch_includes == [$br])][0] // empty' <<<"$triggers")"
  [[ -n "$prod_trigger" ]] || fallback "No encontré el trigger de producción ($branch) de $name."
  body="$(jq --arg br "$branch" --arg d "$(preview_cmd_for "$root/apps/$app/wrangler.jsonc")" \
    '{external_script_id, repo_connection_uuid: .repo_connection.repo_connection_uuid, build_token_uuid,
      trigger_name: "Deploy non-production branches", build_command, deploy_command: $d, root_directory,
      branch_includes: ["*"], branch_excludes: [$br], path_includes, path_excludes, build_caching_enabled}' <<<"$prod_trigger")"
  cf_api POST "$A/builds/triggers" "$body" >/dev/null || fallback "Cloudflare rechazó el trigger de las otras ramas (arriba está el error)."
  ok "Trigger de las otras ramas creado (todas menos $branch, deploy: $(preview_cmd_for "$root/apps/$app/wrangler.jsonc"))."
fi

# 6. Verificación: lo que dice la API no reemplaza la confirmación de la persona en el panel (paso 6.4.5).
after="$(cf_api GET "$A/builds/workers/$tag")"
if jq -e '.result.previews_enabled == true' <<<"$after" >/dev/null; then ok "Previews activadas."; else warn "Las previews no quedaron activadas."; fi
n_triggers="$(cf_api GET "$A/builds/workers/$tag/triggers" | jq '.result | length')"
[[ "$n_triggers" == "2" ]] && ok "Dos triggers: producción ($branch) y las otras ramas." || warn "$name tiene $n_triggers triggers; se esperaban 2 (producción y las otras ramas)."
ok "$name configurado por API. Igual pedile a la persona que confirme en el panel los campos de la ficha (paso 6.4.5):"
checklist "$app"
