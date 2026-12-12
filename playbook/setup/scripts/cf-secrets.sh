#!/usr/bin/env bash
# cf-secrets.sh — Paso 6.9: cargar los secretos de un Worker desde un archivo local.
#
# Uso: playbook/setup/scripts/cf-secrets.sh <app> <archivo> [--env <entorno>]
#   <archivo> es JSON {"NOMBRE":"valor"} o .env (NOMBRE=valor), por ejemplo apps/api/.secrets.dev.json.
#   Lo escribe la persona. Tiene que estar en .gitignore: si no, el script no sigue.
#
# Nunca imprime los valores: solo los nombres.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

[[ $# -ge 2 ]] || { sed -n '2,8p' "$0"; exit 1; }
app="$1"; file="$2"; shift 2
envargs=(); [[ "${1:-}" == "--env" && -n "${2:-}" ]] && envargs=(--env "$2")

need_cmd jq; need_cmd npx "Instalá Node."
require_cf_env
root="$(repo_root)"; dir="$root/apps/$app"
[[ -f "$dir/wrangler.jsonc" ]] || die "No existe apps/$app/wrangler.jsonc."
[[ "$file" = /* ]] || file="$PWD/$file"
[[ -f "$file" ]] || die "No existe $file."
git -C "$root" check-ignore -q "$file" || die "$file NO está en .gitignore. Agregalo antes de cargar secretos."

# Nombres que se van a cargar (sin valores).
if jq -e 'type=="object"' "$file" >/dev/null 2>&1; then
  names="$(jq -r 'keys[]' "$file")"
else
  names="$(grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$file" | cut -d= -f1)"
fi
[[ -n "$names" ]] || die "$file no tiene secretos."
info "Secretos para $(jsonc_field "$dir/wrangler.jsonc" name)${envargs[1]:+ (entorno ${envargs[1]})}:"
sed 's/^/    /' <<<"$names"

confirm "¿Los cargo? (si ya existen, se reemplazan)" || { info "No cargué nada."; exit 0; }
(cd "$dir" && npx --yes wrangler secret bulk "$file" "${envargs[@]+"${envargs[@]}"}" >/dev/null)

# Verificación: cada nombre aparece en la lista del Worker.
listed="$(cd "$dir" && npx --yes wrangler secret list --format json "${envargs[@]+"${envargs[@]}"}" | jq -r '.[].name')"
missing=0
while IFS= read -r n; do
  grep -qx "$n" <<<"$listed" && ok "$n" || { warn "$n no aparece en el Worker"; missing=1; }
done <<<"$names"
[[ $missing -eq 0 ]] || exit 1
ok "Secretos cargados. Si querés, borrá $file."
