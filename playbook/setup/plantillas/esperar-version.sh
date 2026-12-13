#!/usr/bin/env bash
# Plantilla del playbook (guidelines, sección 8.7; guía en playbook/setup/VERSIONES.md).
# Se copia al proyecto como `tools/esperar-version.sh` (ejecutable). La usan el job `release-checks` del CI
# (dev) y el job `verify-prod` de `release.yml` (prod).
#
# Espera a que un entorno esté sano y corra la versión del package.json de la raíz:
# - `GET $API_URL/health` responde `ok: true`, `env: $ENV` y `version.app` igual a la versión;
# - cada URL de `$APP_URLS` (frontends, separadas por espacios) responde 200.
# Reintenta cada 15 segundos hasta `$MINUTES` minutos (el deploy de Workers Builds corre en paralelo).
#
#   API_URL=https://api-dev.<dominio> APP_URLS="https://dev.<dominio>" ENV=dev MINUTES=10 tools/esperar-version.sh
set -euo pipefail

: "${API_URL:?falta API_URL (URL de la api del entorno, sin /health)}"
: "${ENV:?falta ENV (dev o prod)}"
APP_URLS="${APP_URLS:-}"
MINUTES="${MINUTES:-10}"
VERSION="$(node -p "require('./package.json').version")"
export ENV VERSION

HEALTH=""
for _ in $(seq 1 $((MINUTES * 4))); do
  HEALTH="$(curl -s -m 20 "${API_URL%/}/health" || true)"
  if node -e '
    const h = JSON.parse(require("fs").readFileSync(0, "utf8"));
    process.exit(h.ok && h.env === process.env.ENV && h.version?.app === process.env.VERSION ? 0 : 1);
  ' <<<"$HEALTH" 2>/dev/null; then
    for url in $APP_URLS; do
      curl -sf -m 20 -o /dev/null "$url" || { echo "::error::$url no responde 200."; exit 1; }
    done
    echo "$ENV sano en v$VERSION: $HEALTH"
    exit 0
  fi
  sleep 15
done
echo "::error::${API_URL%/}/health no está ok en $ENV con v$VERSION después de $MINUTES minutos. Último: $HEALTH"
exit 1
