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
#   4. Comprueba que el id esté en apps/<app>/wrangler.jsonc (prod en la raíz, dev en el bloque "previews");
#      si no, muestra el bloque. Dev son los Worker Previews: ver BASE_DE_DATOS.md, sección 4.
#
# El Hyperdrive se crea con la API de Cloudflare (POST /accounts/<id>/hyperdrive/configs) y no con
# `wrangler hyperdrive create --connection-string=…`: wrangler solo acepta la URL (o la contraseña) como argumento,
# y un argumento se ve en `ps`. Acá la URL la lee node desde la variable de entorno y el cuerpo llega a curl por
# stdin. Con ASSUME_YES=1 igual frena si la URL no es de app_user: ese aviso lo contesta la persona.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

env_name="${1:-}"; [[ "$env_name" == "dev" || "$env_name" == "prod" ]] || { sed -n '2,27p' "$0"; exit 1; }
shift
app="api"; binding="HYPERDRIVE"; hd_name=""; url_var=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --app) need_arg "$1" "${2:-}"; app="$2"; shift 2 ;;
    --binding) need_arg "$1" "${2:-}"; binding="$2"; shift 2 ;;
    --name) need_arg "$1" "${2:-}"; hd_name="$2"; shift 2 ;;
    --url-var) need_arg "$1" "${2:-}"; url_var="$2"; shift 2 ;;
    -h|--help) sed -n '2,27p' "$0"; exit 0 ;;
    *) die "Opción desconocida: $1 (ver --help)" ;;
  esac
done

ENV_UP="$(tr '[:lower:]' '[:upper:]' <<<"$env_name")"
need_cmd jq; need_cmd curl; need_cmd node "Instalá Node."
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
  # Nunca se imprime la URL, ni siquiera cuando está mal.
  [[ "${!url_var}" == postgres://* || "${!url_var}" == postgresql://* ]] \
    || die "$url_var no empieza con postgres:// ni postgresql:// (no la muestro). Exportá solo la URL, sin comillas de más ni el comando psql."
  [[ "${!url_var}" == *"-pooler"* ]] && warn "La URL en $url_var es la del pooler. Para Hyperdrive va la directa (sin -pooler)."
  role="$(url_role "${!url_var}")"
  if [[ "$role" != "app_user" ]]; then
    warn "La URL en $url_var usa el rol '${role:-desconocido}'. Hyperdrive va con app_user, sin BYPASSRLS (guidelines 7.1)."
    confirm_riesgo "¿Sigo igual con el rol '${role:-desconocido}'?" || { info "No creé nada."; exit 0; }
  fi
  confirm "¿Creo el Hyperdrive $hd_name en la cuenta $CLOUDFLARE_ACCOUNT_ID con la URL de $url_var (rol ${role:-desconocido})?" || { info "No creé nada."; exit 0; }
  # Cuerpo de la API armado por node desde la variable (la URL no pasa por ningún argumento). La respuesta no se
  # muestra para no imprimir datos de la base.
  export "${url_var?}"
  body="$(node -e '
    try {
      const u = new URL(process.env[process.argv[1]]);
      const origin = {
        scheme: "postgres",
        host: u.hostname,
        port: Number(u.port || 5432),
        database: decodeURIComponent(u.pathname.replace(/^\//, "")),
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
      };
      if (!origin.host || !origin.database || !origin.user || !origin.password) throw new Error();
      process.stdout.write(JSON.stringify({ name: process.argv[2], origin }));
    } catch {
      console.error("La URL no tiene host, base, usuario y contraseña (no la muestro).");
      process.exit(1);
    }' "$url_var" "$hd_name")" || die "No pude armar el pedido con la URL de $url_var."
  cf_api POST "/accounts/$CLOUDFLARE_ACCOUNT_ID/hyperdrive/configs" "$body" >/dev/null \
    || die "Cloudflare no creó el Hyperdrive (arriba está el error). Hyperdrive prueba la conexión antes de crearse: revisá la URL y que la base acepte conexiones."
  body=""
  hd_id="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/hyperdrive/configs" | jq -r --arg n "$hd_name" '.result[] | select(.name==$n) | .id' | head -n1)"
  [[ -n "$hd_id" ]] || die "El Hyperdrive no aparece en la cuenta del proyecto después de crearlo. Revisá en qué cuenta quedó."
  ok "Hyperdrive $hd_name creado en la cuenta del proyecto ($hd_id). Ya podés hacer: unset $url_var"
fi

prop_set "hyperdrive.$env_name.name" "$hd_name"
prop_set "hyperdrive.$env_name.id" "$hd_id"
prop_set "hyperdrive.$env_name.account_id" "$CLOUDFLARE_ACCOUNT_ID"

# El id de prod va en la raíz del wrangler.jsonc; el de dev, dentro de "previews" (los Worker Previews).
cfg_json="$(jsonc_json "$cfg")" || die "No pude leer apps/$app/wrangler.jsonc."
en_raiz="$(jq -r --arg id "$hd_id" '[.hyperdrive[]?.id] | index($id) != null' <<<"$cfg_json")"
en_previews="$(jq -r --arg id "$hd_id" '[.previews.hyperdrive[]?.id] | index($id) != null' <<<"$cfg_json")"
tiene_previews="$(jq -r 'has("previews")' <<<"$cfg_json")"
if [[ "$env_name" == "prod" ]]; then bien="$en_raiz"; mal="$en_previews"; where="en la raíz del archivo (prod)"; otro="dentro de \"previews\" (dev)"
else bien="$en_previews"; mal="$en_raiz"; where="dentro del bloque \"previews\": { … } (dev, los Worker Previews)"; otro="en la raíz (prod)"; fi
if [[ "$mal" == "true" ]]; then
  warn "El id de $hd_name ($env_name) está $otro en apps/$app/wrangler.jsonc: ese lugar es del otro entorno. Movelo $where."
  exit 1
fi
if [[ "$bien" == "true" ]]; then
  ok "apps/$app/wrangler.jsonc ya tiene el id de $hd_name $where."
else
  warn "Falta el binding en apps/$app/wrangler.jsonc. Agregá $where:"
  printf '  "hyperdrive": [{ "binding": "%s", "id": "%s" }]\n' "$binding" "$hd_id"
fi
if [[ "$tiene_previews" != "true" ]]; then
  warn "apps/$app/wrangler.jsonc no tiene el bloque previews: dev no tendría la base de dev. Ver BASE_DE_DATOS.md, sección 4."
fi
exit 0
