#!/bin/sh
# Preview command de Workers Builds para todas las ramas que no son main (guidelines, sección 8.3).
# Cada app lo expone como script: "upload:preview": "sh ../../scripts/upload-preview.sh".
#
# Crea o actualiza un Worker Preview con la configuración del bloque "previews" del wrangler.jsonc
# (los bindings y vars de dev). En develop el Preview se llama "dev": dev-<worker>.<subdominio>.workers.dev
# es el entorno dev. En cualquier otra rama, el Preview toma el nombre de la rama.
#
# Workers Builds define WORKERS_CI_BRANCH. Los argumentos extra pasan a wrangler
# (ej. "-c wrangler.crons.jsonc" en un Worker de apps/api/src/workers/).
set -eu
if [ "${WORKERS_CI_BRANCH:-}" = "develop" ]; then
  exec npx wrangler preview --name dev "$@"
fi
exec npx wrangler preview "$@"
