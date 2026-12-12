#!/usr/bin/env bash
# Hook Stop de Claude Code (guidelines, sección 14.7).
# Antes de que el agente dé por terminado un cambio, corre lint, typecheck y tests
# de lo afectado. Si algo falla, lo bloquea y le devuelve el error para que lo arregle.
set -u
input=$(cat)

# Si ya se lo bloqueó una vez en este turno, no insistir (evita un bucle).
if [ "$(jq -r '.stop_hook_active // false' <<<"$input")" = "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Sin package.json (por ejemplo, el repo del playbook) o sin cambios: nada que chequear.
[ -f package.json ] || exit 0
[ -n "$(git status --porcelain 2>/dev/null)" ] || exit 0

if ! salida=$(pnpm turbo run lint typecheck test --filter="...[origin/develop]" 2>&1); then
  echo "Los checks locales fallaron. Arreglalos antes de terminar o de commitear:" >&2
  tail -n 60 <<<"$salida" >&2
  exit 2
fi
exit 0
