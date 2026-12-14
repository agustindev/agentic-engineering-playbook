#!/usr/bin/env bash
# Hook Stop de Claude Code (guidelines, sección 14.7).
# Antes de que el agente dé por terminado un cambio, corre lint y typecheck de lo afectado. Si algo falla, lo
# bloquea y le devuelve el error para que lo arregle. Los tests no corren acá (tardan): los de lo que se tocó
# se corren antes de commitear, y la suite completa, con base, la corre el CI (sección 14.7).
# Funciona con npm y con pnpm: lo decide el lockfile de la raíz. El timeout está en .claude/settings.json.
set -u
input=$(cat)

# Si ya se lo bloqueó una vez en este turno, no insistir (evita un bucle).
if grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true' <<<"$input"; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Sin package.json (por ejemplo, el repo del playbook), sin turbo instalado o sin cambios: nada que chequear.
[ -f package.json ] || exit 0
[ -x node_modules/.bin/turbo ] || exit 0
[ -n "$(git status --porcelain 2>/dev/null)" ] || exit 0

if [ -f pnpm-lock.yaml ]; then ejecutar=(pnpm exec); else ejecutar=(npx --no-install); fi

# Lo afectado, contra develop (mismo filtro que el CI). Al principio del arranque, sin origin/develop, todo.
filtro=()
if git rev-parse -q --verify origin/develop >/dev/null; then filtro=(--filter="...[origin/develop]"); fi

if ! salida=$("${ejecutar[@]}" turbo run lint typecheck ${filtro[@]+"${filtro[@]}"} 2>&1); then
  echo "Los checks locales (lint y typecheck) fallaron. Arreglalos antes de terminar o de commitear:" >&2
  tail -n 60 <<<"$salida" >&2
  exit 2
fi
exit 0
