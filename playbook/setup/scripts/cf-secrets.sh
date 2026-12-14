#!/usr/bin/env bash
# cf-secrets.sh — Paso 6.9: cargar los secretos de un Worker desde un archivo local, en dev o en prod.
#
# Uso: playbook/setup/scripts/cf-secrets.sh <app> <archivo> <dev|prod>
#   <archivo> es JSON {"NOMBRE":"valor"} o .env (NOMBRE=valor), por ejemplo apps/api/.secrets.dev.json.
#   Lo escribe la persona. Tiene que estar en .gitignore: si no, el script no sigue.
#   prod → los secretos del Worker:            npx wrangler secret bulk <archivo>                (desde apps/<app>)
#   dev  → los del Worker Preview "dev":        npx wrangler preview secret bulk <archivo> --name dev
#   Dev no es un Worker aparte ni un env de wrangler: es el Preview "dev" (CI_CD.md, sección 3). Los Previews tienen
#   sus propios secretos y no heredan los de prod. El Preview "dev" tiene que existir (paso 6.4.4: dev publicado
#   desde develop); cargar sus secretos crea un deployment nuevo del Preview.
#
# Nunca imprime los valores: solo los nombres. Pregunta antes de cargar (ASSUME_YES=1 si la persona ya aprobó).
# `wrangler preview secret` está en beta abierta: sintaxis revisada con wrangler 4.173 (`--help`).
# Comandos que usa: ver playbook/setup/WRANGLER_AND_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

case "${1:-}" in -h|--help) sed -n '2,15p' "$0"; exit 0 ;; esac
[[ $# -eq 3 ]] || { sed -n '2,15p' "$0"; die "Faltan argumentos: cf-secrets.sh <app> <archivo> <dev|prod>"; }
app="$1"; file="$2"; env_name="$3"
[[ "$env_name" == "dev" || "$env_name" == "prod" ]] || die "El entorno es dev o prod, no '$env_name'."

need_cmd jq; need_cmd node "Instalá Node."
require_cf_env
root="$(repo_root)"; dir="$root/apps/$app"
[[ -f "$dir/wrangler.jsonc" ]] || die "No existe apps/$app/wrangler.jsonc."
[[ "$file" = /* ]] || file="$PWD/$file"
[[ -f "$file" ]] || die "No existe $file."
git -C "$root" check-ignore -q "$file" || die "$file NO está en .gitignore. Agregalo antes de cargar secretos."

# Un archivo con el nombre del otro entorno casi siempre es un error: cargaría secretos de dev en prod (o al revés).
base="$(basename "$file")"
if [[ "$env_name" == "prod" && "$base" == *.dev.* ]] || [[ "$env_name" == "dev" && "$base" == *.prod.* ]]; then
  die "$base parece de otro entorno y pediste $env_name. Si de verdad es para $env_name, renombralo."
fi

# Nombres que se van a cargar (sin valores).
if jq -e 'type=="object"' "$file" >/dev/null 2>&1; then
  names="$(jq -r 'keys[]' "$file")"
else
  names="$(grep -E '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$file" | sed -E 's/^[[:space:]]*(export[[:space:]]+)?//' | cut -d= -f1)"
fi
[[ -n "$names" ]] || die "$file no tiene secretos."

worker="$(jsonc_field "$dir/wrangler.jsonc" name)"
if [[ "$env_name" == "prod" ]]; then destino="el Worker $worker (prod)"; else destino="el Worker Preview dev de $worker (dev-$worker)"; fi
info "Secretos para $destino:"
sed 's/^/    /' <<<"$names"

confirm "¿Los cargo en $destino? (si ya existen, se reemplazan)" || { info "No cargué nada."; exit 0; }
if [[ "$env_name" == "prod" ]]; then
  wrangler_en "$dir" secret bulk "$file" >/dev/null
  listed="$(wrangler_en "$dir" secret list --format json | jq -r '.[].name')"
else
  wrangler_en "$dir" preview secret bulk "$file" --name dev >/dev/null
  listed="$(wrangler_en "$dir" preview secret list --name dev --json | jq -r '.[].name')"
fi

# Verificación: cada nombre aparece en la lista del Worker (o del Preview dev).
missing=0
while IFS= read -r n; do
  if grep -qxF "$n" <<<"$listed"; then ok "$n"; else warn "$n no aparece en $destino"; missing=1; fi
done <<<"$names"
[[ $missing -eq 0 ]] || exit 1
ok "Secretos cargados en $destino. Si querés, borrá $file."
