#!/bin/sh
# Workers Builds preview command for every branch other than main (guidelines, section 8.3).
# Each app exposes it as a script: "upload:preview": "sh ../../scripts/upload-preview.sh".
#
# Creates or updates a Worker Preview with the config of the "previews" block in wrangler.jsonc
# (the dev bindings and vars). On develop the Preview is named "dev": dev-<worker>.<subdomain>.workers.dev
# is the dev environment. On any other branch, the Preview takes the branch name.
#
# Workers Builds sets WORKERS_CI_BRANCH. Extra arguments are passed to wrangler
# (e.g. "-c wrangler.crons.jsonc" for a Worker in apps/api/src/workers/).
set -eu
if [ "${WORKERS_CI_BRANCH:-}" = "develop" ]; then
  exec npx wrangler preview --name dev "$@"
fi
exec npx wrangler preview "$@"
