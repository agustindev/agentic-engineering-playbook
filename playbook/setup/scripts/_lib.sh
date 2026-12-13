#!/usr/bin/env bash
# Funciones comunes de los scripts de setup. No se ejecuta solo: lo cargan los demás con `source`.
# Reglas: nunca imprimir un token, una contraseña ni una connection string (tampoco dejarlos en los argumentos
# de un proceso, que se ven con `ps`); preguntar antes de crear; poder correr dos veces sin romper nada.

CF_API="https://api.cloudflare.com/client/v4"

info()  { printf '\033[1;34m›\033[0m %s\n' "$*"; }
ok()    { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn()  { printf '\033[1;33m!\033[0m %s\n' "$*" >&2; }
die()   { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

# Raíz del repo (los scripts se corren desde cualquier carpeta del monorepo).
repo_root() { git rev-parse --show-toplevel 2>/dev/null || die "Corré esto dentro del repo del proyecto."; }

need_cmd() { command -v "$1" >/dev/null 2>&1 || die "Falta el comando '$1'. ${2:-}"; }

# need_arg <opción> <valor>: corta con un mensaje claro si a una opción le falta el valor.
# Uso en el parseo: --app) need_arg "$1" "${2:-}"; app="$2"; shift 2 ;;
need_arg() { [[ -n "${2:-}" && "$2" != --* ]] || die "Falta el valor de $1."; }

# load_env_local [CLAVE…]: lee de .env.local de la raíz SOLO esas claves (por defecto CLOUDFLARE_API_TOKEN y
# CLOUDFLARE_ACCOUNT_ID), sin imprimir nada y sin ejecutar el archivo. Lo que ya está exportado en la terminal
# gana. Antes comprueba que .env.local esté ignorado por git.
load_env_local() {
  local root f key val
  root="$(repo_root)"; f="$root/.env.local"
  [[ -f "$f" ]] || return 0
  git -C "$root" check-ignore -q "$f" || die ".env.local existe pero NO está en .gitignore. Agregalo antes de seguir."
  [[ $# -gt 0 ]] || set -- CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
  for key in "$@"; do
    [[ -z "${!key:-}" ]] || continue
    val="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=" "$f" | tail -n1 | sed -E 's/^[^=]*=[[:space:]]*//; s/[[:space:]]*$//; s/\r$//' || true)"
    # Sin comillas alrededor ("valor" o 'valor').
    if [[ "$val" == \"*\" || "$val" == \'*\' ]]; then val="${val:1:${#val}-2}"; fi
    [[ -n "$val" ]] || continue
    printf -v "$key" '%s' "$val"
    export "${key?}"
  done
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
  if [[ "$val" =~ ://[^/]*@ || "$val" =~ ^(postgres|postgresql|mysql):// || "$key" =~ (token|password|secret|connection_string|api_key) ]]; then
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

# Config de curl con el header del token. Se le pasa a curl por un descriptor (-K <(…)), nunca como argumento:
# así el token no aparece en `ps`. printf es un builtin de bash: tampoco crea un proceso con el token.
cf_auth_config() { printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_API_TOKEN"; }

# cf_api <método> <ruta> [cuerpo JSON]: llamada a la API de Cloudflare. Devuelve el JSON; falla con el mensaje de
# error de Cloudflare. El cuerpo va por stdin (--data-binary @-), no por argumentos: puede llevar una contraseña.
cf_api() {
  local method="$1" path="$2" data="${3:-}" out
  if [[ -n "$data" ]]; then
    out="$(printf '%s' "$data" | curl -sS -X "$method" "$CF_API$path" -K <(cf_auth_config) \
      -H "Content-Type: application/json" --data-binary @-)"
  else
    out="$(curl -sS -X "$method" "$CF_API$path" -K <(cf_auth_config))"
  fi
  if [[ "$(jq -r '.success // false' <<<"$out" 2>/dev/null)" != "true" ]]; then
    warn "Cloudflare respondió con error en $method $path:"
    jq -c '.errors // .' <<<"$out" >&2 2>/dev/null || warn "(la respuesta no es JSON)"
    return 1
  fi
  printf '%s' "$out"
}

# ---------------------------------------------------------------------------
# Preguntas. Los agentes corren sin terminal: sin una, nunca se contesta "no" en silencio, se corta y se explica.
# ---------------------------------------------------------------------------
_preguntar() {
  local r; read -r -p "$1 [s/N] " r || true
  [[ "$r" =~ ^[sSyY]$ ]]
}

# confirm <pregunta>: sí/no. Con ASSUME_YES=1 responde que sí (para cuando la persona ya dijo que sí a todo).
confirm() {
  [[ "${ASSUME_YES:-0}" == "1" ]] && return 0
  [[ -t 0 ]] || die "Sin terminal para preguntar «$1». Si la persona ya aprobó, corré con ASSUME_YES=1."
  _preguntar "$1"
}

# confirm_riesgo <pregunta>: para avisos de riesgo (seguir con algo que el playbook desaconseja). ASSUME_YES NO
# la contesta: la tiene que responder la persona, en su terminal.
confirm_riesgo() {
  if [[ "${ASSUME_YES:-0}" == "1" ]]; then
    die "ASSUME_YES no contesta avisos de riesgo: «$1». Que la persona corra el comando en su terminal, sin ASSUME_YES, y responda ella."
  fi
  [[ -t 0 ]] || die "Sin terminal para preguntar «$1». Es un aviso de riesgo: que la persona corra el comando en su terminal y responda ella."
  _preguntar "$1"
}

# ---------------------------------------------------------------------------
# wrangler.jsonc
# ---------------------------------------------------------------------------
# jsonc_json <archivo>: el JSONC como JSON estricto (sin comentarios // y /* */ ni comas finales), para jq.
# Respeta los textos entre comillas (una URL con // no se toma como comentario).
jsonc_json() {
  node -e '
    const fs = require("fs");
    const file = process.argv[1];
    let t;
    try { t = fs.readFileSync(file, "utf8"); } catch { console.error(`No pude leer ${file}.`); process.exit(1); }
    let o = "", s = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i], n = t[i + 1];
      if (s) { o += c; if (c === "\\") { o += n ?? ""; i++; } else if (c === "\"") s = false; continue; }
      if (c === "\"") { s = true; o += c; continue; }
      if (c === "/" && n === "/") { while (i < t.length && t[i] !== "\n") i++; o += "\n"; continue; }
      if (c === "/" && n === "*") { const e = t.indexOf("*/", i + 2); i = e < 0 ? t.length : e + 1; continue; }
      o += c;
    }
    let r = ""; s = false;
    for (let k = 0; k < o.length; k++) {
      const c = o[k];
      if (s) { r += c; if (c === "\\") { r += o[k + 1] ?? ""; k++; } else if (c === "\"") s = false; continue; }
      if (c === "\"") { s = true; r += c; continue; }
      if (c === ",") { let m = k + 1; while (m < o.length && /\s/.test(o[m])) m++; if (o[m] === "}" || o[m] === "]") continue; }
      r += c;
    }
    try { process.stdout.write(JSON.stringify(JSON.parse(r))); }
    catch (e) { console.error(`${file} no es un JSONC válido: ${e.message}`); process.exit(1); }
  ' "$1"
}

# jsonc_field <archivo> <clave>: un campo de PRIMER nivel de un wrangler.jsonc ("name", "account_id", "main"…),
# como texto. No mira adentro de "previews" ni de otros bloques. Vacío si no está o no es un valor simple.
jsonc_field() {
  local json
  json="$(jsonc_json "$1")" || return 1
  jq -r --arg k "$2" 'if type == "object" and has($k) and ((.[$k] | type) as $t | $t == "string" or $t == "number" or $t == "boolean")
    then .[$k] | tostring else empty end' <<<"$json"
}

# ---------------------------------------------------------------------------
# Gestor de paquetes: lo decide el lockfile de la raíz (pnpm-lock.yaml → pnpm; si no, npm), como los workflows.
# ---------------------------------------------------------------------------
# Deja PM (pnpm|npm) y LOCKFILE (el nombre del lockfile) para quien la llama.
# shellcheck disable=SC2034
pm_detect() {
  local root; root="$(repo_root)"
  if [[ -f "$root/pnpm-lock.yaml" ]]; then PM="pnpm"; LOCKFILE="pnpm-lock.yaml"
  else PM="npm"; LOCKFILE="package-lock.json"; fi
}

# pm_build_cmd <paquete>: el build command de Workers Builds (corre en apps/<app>, por eso el cd ../..).
pm_build_cmd() {
  pm_detect
  if [[ "$PM" == "pnpm" ]]; then printf 'cd ../.. && pnpm install --frozen-lockfile && pnpm --filter %s build' "$1"
  else printf 'cd ../.. && npm ci && npm run build -w %s' "$1"; fi
}

# pm_build <paquete>: construye un paquete del monorepo desde la raíz, con el gestor del proyecto.
pm_build() {
  local root; root="$(repo_root)"; pm_detect
  if [[ "$PM" == "pnpm" ]]; then info "Build: pnpm --filter $1 build"; (cd "$root" && pnpm --filter "$1" build)
  else info "Build: npm run build -w $1"; (cd "$root" && npm run build -w "$1"); fi
}

# wrangler_en <carpeta> <args…>: corre wrangler desde esa carpeta. Usa el del proyecto (node_modules/.bin de la
# app o de la raíz) y solo si no hay ninguno lo baja con npx --yes.
wrangler_en() {
  local dir="$1" root bin; shift
  root="$(repo_root)"
  for bin in "$dir/node_modules/.bin/wrangler" "$root/node_modules/.bin/wrangler"; do
    if [[ -x "$bin" ]]; then (cd "$dir" && "$bin" "$@"); return; fi
  done
  (cd "$dir" && npx --yes wrangler "$@")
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

# url_role <url> → el usuario (rol) de una URL postgres:// o postgresql://, o vacío si no la reconoce.
# Nunca devuelve la entrada: solo lo que captura la expresión.
url_role() {
  local re='^postgres(ql)?://([^:@/?#]+)(:[^@]*)?@'
  if [[ "$1" =~ $re ]]; then printf '%s' "${BASH_REMATCH[2]}"; fi
  return 0
}

# Lista las carpetas de apps con wrangler.jsonc (apps/<app>), o las que se pasen como argumento.
list_apps() {
  local root; root="$(repo_root)"
  if [[ $# -gt 0 ]]; then printf '%s\n' "$@"; return; fi
  for d in "$root"/apps/*/; do [[ -f "$d/wrangler.jsonc" ]] && basename "$d"; done
  return 0
}
