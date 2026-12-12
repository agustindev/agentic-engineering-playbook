#!/usr/bin/env bash
# neon-hyperdrive.sh — Pasos 6.8 y 6.9: Hyperdrive apuntando a Neon, en la cuenta del proyecto.
#
# Uso: playbook/setup/scripts/neon-hyperdrive.sh <dev|prod> [--app api] [--binding DB] [--name <nombre>] [--url-var <VARIABLE>]
#
# Antes: la base de Neon existe y su URL está en .env.local (ignorado por git). Usá la URL SIN pooler
# (Hyperdrive ya hace el pooling). El script busca, en este orden: --url-var, DATABASE_URL_UNPOOLED_<DEV|PROD>,
# DATABASE_URL_UNPOOLED. Nunca imprime la URL.
#
# Qué hace:
#   1. Si ya hay un Hyperdrive con ese nombre en la cuenta del proyecto, lo reutiliza. Si no, pregunta y lo crea.
#   2. Avisa si un Hyperdrive con ese nombre quedó en OTRA cuenta (pasó en un proyecto real: wrangler eligió otra cuenta).
#   3. Anota hyperdrive.<entorno>.id/.name/.account_id en infra.properties y, si hay archivo .neon, los IDs de Neon.
#   4. Comprueba que el id esté en apps/<app>/wrangler.jsonc; si no, muestra el bloque para pegar.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

env_name="${1:-}"; [[ "$env_name" == "dev" || "$env_name" == "prod" ]] || { sed -n '2,15p' "$0"; exit 1; }
shift
app="api"; binding="DB"; hd_name=""; url_var=""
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

# IDs de Neon desde .neon, si existe (formato del CLI de Neon: verificar).
# Estándar: packages/db/.neon (guidelines, sección 14.8); la raíz queda por compatibilidad.
neon_ctx=""
for f in "$root/packages/db/.neon" "$root/.neon"; do [[ -f "$f" ]] && { neon_ctx="$f"; break; }; done
if [[ -n "$neon_ctx" ]]; then
  git -C "$root" check-ignore -q "$neon_ctx" || warn "${neon_ctx#"$root"/} no está en .gitignore."
  if jq -e . "$neon_ctx" >/dev/null 2>&1; then
    v="$(jq -r '.orgId // .org_id // empty' "$neon_ctx")"; [[ -n "$v" ]] && prop_set neon.org_id "$v"
    v="$(jq -r '.projectId // .project_id // empty' "$neon_ctx")"; [[ -n "$v" ]] && prop_set neon.project_id "$v"
  fi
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
  load_env_local
  for cand in "$url_var" "DATABASE_URL_UNPOOLED_$ENV_UP" DATABASE_URL_UNPOOLED; do
    [[ -n "$cand" && -n "${!cand:-}" ]] && { url_var="$cand"; break; }
  done
  [[ -n "$url_var" && -n "${!url_var:-}" ]] || die "No encontré la URL de Neon sin pooler en .env.local (DATABASE_URL_UNPOOLED_$ENV_UP o DATABASE_URL_UNPOOLED)."
  [[ "${!url_var}" == *"-pooler"* ]] && warn "La URL en $url_var parece la del pooler. Para Hyperdrive conviene la directa (sin -pooler)."
  confirm "¿Creo el Hyperdrive $hd_name en la cuenta $CLOUDFLARE_ACCOUNT_ID con la URL de $url_var?" || { info "No creé nada."; exit 0; }
  # La cuenta va explícita (CLOUDFLARE_ACCOUNT_ID exportada) y la salida no se muestra para no imprimir datos de la base.
  (cd "$root/apps/$app" && npx --yes wrangler hyperdrive create "$hd_name" --connection-string="${!url_var}" >/dev/null) \
    || die "wrangler hyperdrive create falló. Hyperdrive prueba la conexión antes de crearse: revisá la URL y que la base acepte conexiones."
  hd_id="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/hyperdrive/configs" | jq -r --arg n "$hd_name" '.result[] | select(.name==$n) | .id' | head -n1)"
  [[ -n "$hd_id" ]] || die "El Hyperdrive no aparece en la cuenta del proyecto después de crearlo. Revisá en qué cuenta quedó."
  ok "Hyperdrive $hd_name creado en la cuenta del proyecto ($hd_id)."
fi

prop_set "hyperdrive.$env_name.name" "$hd_name"
prop_set "hyperdrive.$env_name.id" "$hd_id"
prop_set "hyperdrive.$env_name.account_id" "$CLOUDFLARE_ACCOUNT_ID"

if grep -q "$hd_id" "$cfg"; then
  ok "apps/$app/wrangler.jsonc ya tiene el id de $hd_name."
else
  warn "Falta el binding en apps/$app/wrangler.jsonc. Agregá (para prod en la raíz; para dev dentro de \"env\": { \"dev\": { … } }):"
  printf '  "hyperdrive": [{ "binding": "%s", "id": "%s" }]\n' "$binding" "$hd_id"
fi
