#!/usr/bin/env bash
# neon-hyperdrive.sh — Pasos 6.8 y 6.9: Hyperdrive apuntando a Neon, en la cuenta del proyecto.
#
# Uso: playbook/setup/scripts/neon-hyperdrive.sh <dev|prod> [--app api] [--binding HYPERDRIVE] [--name <nombre>] [--url-var <VARIABLE>]
#
# Modelo (guidelines 8.2): dos proyectos de Neon, uno por entorno. En infra.properties, neon.project_id es el de
# PROD y neon.dev.project_id el de DEV. packages/db/.neon (contexto del CLI de Neon) apunta siempre a dev.
#
# La URL: la del rol app_user (sin BYPASSRLS, guidelines 7.1), DIRECTA (sin pooler: Hyperdrive ya hace el pooling)
# y del proyecto del entorno. La persona la exporta en SU terminal solo para este comando y después hace unset:
#   DATABASE_URL_APP_USER_DEV o DATABASE_URL_APP_USER_PROD (o la variable que diga --url-var).
# No sirve la de packages/db/.env.local: esa la escribe `neon env pull`, es del dueño de la base y es de dev.
# El script nunca imprime la URL; solo muestra el rol que trae, para avisar si no es app_user.
#
# Qué hace:
#   1. Si ya hay un Hyperdrive con ese nombre en la cuenta del proyecto, lo reutiliza. Si no, pregunta y lo crea.
#   2. Avisa si un Hyperdrive con ese nombre quedó en OTRA cuenta (pasó en un proyecto real: wrangler eligió otra cuenta).
#   3. Anota hyperdrive.<entorno>.id/.name/.account_id en infra.properties y, desde packages/db/.neon, neon.org_id
#      y neon.dev.project_id. Avisa si .neon apunta al proyecto de prod.
#   4. Comprueba que el id esté en apps/<app>/wrangler.jsonc (prod en la raíz, dev en env.preview y en env.dev);
#      si no, muestra el bloque. Las previews usan env.preview (mismo name que la raíz): ver BASE_DE_DATOS.md, sección 4.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

env_name="${1:-}"; [[ "$env_name" == "dev" || "$env_name" == "prod" ]] || { sed -n '2,24p' "$0"; exit 1; }
shift
app="api"; binding="HYPERDRIVE"; hd_name=""; url_var=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --app) app="$2"; shift 2 ;;
    --binding) binding="$2"; shift 2 ;;
    --name) hd_name="$2"; shift 2 ;;
    --url-var) url_var="$2"; shift 2 ;;
    *) die "Opción desconocida: $1" ;;
  esac
done

ENV_UP="$(tr '[:lower:]' '[:upper:]' <<<"$env_name")"
need_cmd jq; need_cmd npx "Instalá Node."
require_cf_env
root="$(repo_root)"; cfg="$root/apps/$app/wrangler.jsonc"
[[ -f "$cfg" ]] || die "No existe apps/$app/wrangler.jsonc."

# Nombre: <producto>-db-<entorno>. El producto sale del name del Worker (sin el sufijo -<app>).
if [[ -z "$hd_name" ]]; then
  wname="$(jsonc_field "$cfg" name)"; hd_name="${wname%-"$app"}-db-$env_name"
fi

# IDs de Neon desde packages/db/.neon (formato JSON del CLI de Neon: verificar). Ese contexto es el de DEV.
prod_project="$(prop_get neon.project_id)"; dev_project="$(prop_get neon.dev.project_id)"
neon_ctx="$(neon_ctx_file)"
if [[ -n "$neon_ctx" ]]; then
  git -C "$root" check-ignore -q "$neon_ctx" || warn "packages/db/.neon no está en .gitignore."
  if jq -e . "$neon_ctx" >/dev/null 2>&1; then
    v="$(jq -r '.orgId // .org_id // empty' "$neon_ctx")"; [[ -n "$v" ]] && prop_set neon.org_id "$v"
    v="$(jq -r '.projectId // .project_id // empty' "$neon_ctx")"
    if [[ -n "$v" ]]; then
      if [[ -n "$prod_project" && "$v" == "$prod_project" ]]; then
        warn "packages/db/.neon apunta al proyecto de PROD ($v). Tiene que apuntar al de dev: corré neon init desde packages/db con --project-id <proyecto de dev>."
      elif [[ -z "$dev_project" || "$dev_project" == *"<"* ]]; then
        prop_set neon.dev.project_id "$v"; dev_project="$v"
      elif [[ "$v" != "$dev_project" ]]; then
        warn "packages/db/.neon apunta a $v, pero neon.dev.project_id dice $dev_project. Decidí cuál es el de dev."
      fi
    fi
  fi
fi
if [[ -n "$prod_project" && -n "$dev_project" && "$prod_project" == "$dev_project" && "$prod_project" != *"<"* ]]; then
  warn "neon.project_id (prod) y neon.dev.project_id (dev) son el mismo proyecto. El playbook usa dos proyectos (guidelines 8.2)."
fi

configs="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/hyperdrive/configs")"
hd_id="$(jq -r --arg n "$hd_name" '.result[] | select(.name==$n) | .id' <<<"$configs" | head -n1)"

# ¿Quedó uno con el mismo nombre en otra cuenta? (si el token ve otras cuentas)
if others="$(cf_api GET "/accounts?per_page=50" 2>/dev/null)"; then
  while IFS= read -r other; do
    [[ "$other" == "$CLOUDFLARE_ACCOUNT_ID" ]] && continue
    if cf_api GET "/accounts/$other/hyperdrive/configs" 2>/dev/null | jq -e --arg n "$hd_name" '.result[] | select(.name==$n)' >/dev/null 2>&1; then
      warn "Hay un Hyperdrive '$hd_name' en OTRA cuenta ($other). Probablemente quedó ahí por error: borralo desde esa cuenta."
    fi
  done < <(jq -r '.result[].id' <<<"$others")
fi

if [[ -n "$hd_id" ]]; then
  ok "Hyperdrive $hd_name ya existe en la cuenta del proyecto ($hd_id). No lo toco."
else
  [[ -n "$url_var" ]] || url_var="DATABASE_URL_APP_USER_$ENV_UP"
  [[ -n "${!url_var:-}" ]] || die "Falta $url_var en tu terminal: la URL del rol app_user del proyecto de $env_name, directa (sin -pooler). Exportala solo para este comando (después: unset $url_var). Nunca en el chat ni en un archivo."
  [[ "${!url_var}" == *"-pooler"* ]] && warn "La URL en $url_var es la del pooler. Para Hyperdrive va la directa (sin -pooler)."
  role="$(url_role "${!url_var}")"
  if [[ "$role" != "app_user" ]]; then
    warn "La URL en $url_var usa el rol '$role'. Hyperdrive va con app_user, sin BYPASSRLS (guidelines 7.1)."
    confirm "¿Sigo igual con el rol '$role'?" || { info "No creé nada."; exit 0; }
  fi
  confirm "¿Creo el Hyperdrive $hd_name en la cuenta $CLOUDFLARE_ACCOUNT_ID con la URL de $url_var (rol $role)?" || { info "No creé nada."; exit 0; }
  # La cuenta va explícita (CLOUDFLARE_ACCOUNT_ID exportada) y la salida no se muestra para no imprimir datos de la base.
  (cd "$root/apps/$app" && npx --yes wrangler hyperdrive create "$hd_name" --connection-string="${!url_var}" >/dev/null) \
    || die "wrangler hyperdrive create falló. Hyperdrive prueba la conexión antes de crearse: revisá la URL y que la base acepte conexiones."
  hd_id="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/hyperdrive/configs" | jq -r --arg n "$hd_name" '.result[] | select(.name==$n) | .id' | head -n1)"
  [[ -n "$hd_id" ]] || die "El Hyperdrive no aparece en la cuenta del proyecto después de crearlo. Revisá en qué cuenta quedó."
  ok "Hyperdrive $hd_name creado en la cuenta del proyecto ($hd_id). Ya podés hacer: unset $url_var"
fi

prop_set "hyperdrive.$env_name.name" "$hd_name"
prop_set "hyperdrive.$env_name.id" "$hd_id"
prop_set "hyperdrive.$env_name.account_id" "$CLOUDFLARE_ACCOUNT_ID"

if grep -q "$hd_id" "$cfg"; then
  ok "apps/$app/wrangler.jsonc ya tiene el id de $hd_name."
else
  if [[ "$env_name" == "prod" ]]; then where="en la raíz del archivo (prod)"; else where="dentro de \"env\": { \"preview\": { \"name\": <el de la raíz>, … } } (y de \"dev\" si el proyecto usa develop)"; fi
  warn "Falta el binding en apps/$app/wrangler.jsonc. Agregá $where:"
  printf '  "hyperdrive": [{ "binding": "%s", "id": "%s" }]\n' "$binding" "$hd_id"
fi
if [[ "$env_name" == "prod" ]] && ! grep -Eq '"preview"[[:space:]]*:[[:space:]]*\{' "$cfg"; then
  warn "apps/$app/wrangler.jsonc no tiene env.preview: las previews de las ramas usarían este Hyperdrive de prod. Ver BASE_DE_DATOS.md, sección 4."
fi
exit 0
