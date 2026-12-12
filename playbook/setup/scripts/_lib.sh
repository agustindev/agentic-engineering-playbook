#!/usr/bin/env bash
# Funciones comunes de los scripts de setup. No se ejecuta solo: lo cargan los demás con `source`.
# Reglas: nunca imprimir un token, una contraseña ni una connection string; preguntar antes de crear;
# poder correr dos veces sin romper nada.

CF_API="https://api.cloudflare.com/client/v4"

info()  { printf '\033[1;34m›\033[0m %s\n' "$*"; }
ok()    { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn()  { printf '\033[1;33m!\033[0m %s\n' "$*" >&2; }
die()   { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

# Raíz del repo (los scripts se corren desde cualquier carpeta del monorepo).
repo_root() { git rev-parse --show-toplevel 2>/dev/null || die "Corré esto dentro del repo del proyecto."; }

need_cmd() { command -v "$1" >/dev/null 2>&1 || die "Falta el comando '$1'. ${2:-}"; }

# Carga .env.local de la raíz si existe, sin imprimir nada. Antes comprueba que esté ignorado por git.
load_env_local() {
  local root f
  root="$(repo_root)"; f="$root/.env.local"
  [[ -f "$f" ]] || return 0
  git -C "$root" check-ignore -q "$f" || die ".env.local existe pero NO está en .gitignore. Agregalo antes de seguir."
  set -a; # shellcheck disable=SC1090
  source "$f"; set +a
}

# ---------------------------------------------------------------------------
# infra.properties: referencia rápida de IDs de infraestructura en la raíz del repo.
# Formato key=value, una por línea, # para comentarios. Solo IDs que no son secretos.
# Ver playbook/setup/infra.properties.example.
# ---------------------------------------------------------------------------
props_file() { printf '%s/infra.properties' "$(repo_root)"; }

# prop_get <clave> → el valor, o vacío si no está.
prop_get() {
  local f; f="$(props_file)"; [[ -f "$f" ]] || return 0
  grep -E "^[[:space:]]*$(sed 's/[.]/\\./g' <<<"$1")[[:space:]]*=" "$f" | tail -n1 | cut -d= -f2- | sed -E 's/^[[:space:]]+|[[:space:]]+$//g' || true
}

# prop_set <clave> <valor>: reemplaza la línea o la agrega al final. Se niega a guardar algo con pinta de secreto.
prop_set() {
  local key="$1" val="$2" f tmp
  f="$(props_file)"
  if [[ "$val" =~ ://[^/]*@ || "$val" =~ ^(postgres|postgresql|mysql)://  || "$key" =~ (token|password|secret|connection_string|api_key) ]]; then
    die "No guardo '$key' en infra.properties: parece un secreto. Ahí van solo IDs."
  fi
  [[ -f "$f" ]] || printf '# Referencia rápida de infraestructura. Solo IDs, nunca secretos.\n' > "$f"
  if grep -qE "^[[:space:]]*$(sed 's/[.]/\\./g' <<<"$key")[[:space:]]*=" "$f"; then
    [[ "$(prop_get "$key")" == "$val" ]] && return 0
    tmp="$(mktemp)"
    awk -v k="$key" -v v="$val" -F= 'BEGIN{OFS="="} { kk=$1; gsub(/^[ \t]+|[ \t]+$/,"",kk); if (kk==k) print k, v; else print $0 }' "$f" > "$tmp" && mv "$tmp" "$f"
  else
    printf '%s=%s\n' "$key" "$val" >> "$f"
  fi
  info "infra.properties: $key=$val"
}

# Exige las variables que la persona carga ella misma. Nunca las pide por el chat ni las imprime.
# El account id sale de infra.properties (cloudflare.account_id) si no está en el entorno;
# si están los dos y no coinciden, frena: es la forma de no desplegar en la cuenta equivocada.
require_cf_env() {
  load_env_local
  [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]] || die "Falta CLOUDFLARE_API_TOKEN. Cargalo vos en tu terminal (export) o en .env.local. Ver CLOUDFLARE_AUTOMATIZADO.md §3."
  local from_props; from_props="$(prop_get cloudflare.account_id)"
  if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" && -n "$from_props" && "$CLOUDFLARE_ACCOUNT_ID" != "$from_props" ]]; then
    die "CLOUDFLARE_ACCOUNT_ID ($CLOUDFLARE_ACCOUNT_ID) no coincide con cloudflare.account_id de infra.properties ($from_props). Decidí cuál es la cuenta del proyecto."
  fi
  CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-$from_props}"
  [[ -n "$CLOUDFLARE_ACCOUNT_ID" ]] || die "Falta la cuenta: poné cloudflare.account_id en infra.properties (o exportá CLOUDFLARE_ACCOUNT_ID). Ver CLOUDFLARE_AUTOMATIZADO.md §2."
  export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
}

# Llamada a la API de Cloudflare. Devuelve el JSON; falla con el mensaje de error de Cloudflare.
cf_api() {
  local method="$1" path="$2" data="${3:-}" out
  if [[ -n "$data" ]]; then
    out="$(curl -sS -X "$method" "$CF_API$path" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" --data "$data")"
  else
    out="$(curl -sS -X "$method" "$CF_API$path" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN")"
  fi
  if [[ "$(jq -r '.success // false' <<<"$out")" != "true" ]]; then
    warn "Cloudflare respondió con error en $method $path:"
    jq -c '.errors // .' <<<"$out" >&2
    return 1
  fi
  printf '%s' "$out"
}

# Pregunta sí/no. Con ASSUME_YES=1 responde que sí (para cuando la persona ya dijo que sí a todo).
confirm() {
  [[ "${ASSUME_YES:-0}" == "1" ]] && return 0
  local r; read -r -p "$1 [s/N] " r
  [[ "$r" =~ ^[sSyY]$ ]]
}

# Lee un campo de primer nivel de un wrangler.jsonc ("name", "account_id", "main"…). Ignora comentarios //.
jsonc_field() {
  local file="$1" key="$2"
  { sed -E 's#(^|[^:])//.*$#\1#' "$file" | grep -m1 -E "(^|[{,])[[:space:]]*\"$key\"[[:space:]]*:" \
    | sed -E "s/.*\"$key\"[[:space:]]*:[[:space:]]*\"?([^\",}]*)\"?.*$/\1/; s/[[:space:]]+$//"; } || true
}

# ---------------------------------------------------------------------------
# Neon: dos proyectos, uno por entorno (guidelines 8.2). En infra.properties, neon.project_id es el de PROD
# y neon.dev.project_id el de DEV. El contexto local del CLI vive en packages/db/.neon y apunta siempre a dev.
# ---------------------------------------------------------------------------
# neon_ctx_file → la ruta de packages/db/.neon si existe (vacío si no). Avisa si quedó un .neon en la raíz.
neon_ctx_file() {
  local root; root="$(repo_root)"
  [[ -f "$root/.neon" ]] && warn ".neon está en la raíz: va en packages/db (guidelines, sección 14.8). No lo uso."
  [[ -f "$root/packages/db/.neon" ]] && printf '%s' "$root/packages/db/.neon"
  return 0
}

# url_role <url> → el usuario (rol) de una URL de Postgres, sin imprimir nada más de la URL.
url_role() { sed -E 's#^[a-z]+://([^:@/]*).*#\1#' <<<"$1"; }

# Lista las carpetas de apps con wrangler.jsonc (apps/<app>), o las que se pasen como argumento.
list_apps() {
  local root; root="$(repo_root)"
  if [[ $# -gt 0 ]]; then printf '%s\n' "$@"; return; fi
  for d in "$root"/apps/*/; do [[ -f "$d/wrangler.jsonc" ]] && basename "$d"; done
}
