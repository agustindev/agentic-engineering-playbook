#!/usr/bin/env bash
# cf-check.sh — Paso 6.0 / 6.0.1: ¿el token sirve y apunta a la cuenta correcta?
# No crea nada. Se puede correr las veces que haga falta.
#
# Uso: playbook/setup/scripts/cf-check.sh
# El token sale del entorno o de .env.local (ignorado por git); la cuenta, de infra.properties
# (cloudflare.account_id) o del entorno. Anota en infra.properties el nombre de la cuenta y el subdominio workers.dev.
# Comandos que usa: ver playbook/setup/WRANGLER_Y_NEON.md.
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

case "${1:-}" in
  "") ;;
  -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
  *) die "cf-check.sh no recibe argumentos (recibió '$1')." ;;
esac

need_cmd jq; need_cmd curl; need_cmd node "Instalá Node."; need_cmd npx "Instalá Node."
require_cf_env
root="$(repo_root)"
fail=0

# 1. El token está activo (tokens de usuario y, si no, tokens de cuenta).
if cf_api GET /user/tokens/verify >/dev/null 2>&1; then
  ok "Token activo (token de usuario: sirve también para la API de Workers Builds)."
elif cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/tokens/verify" >/dev/null 2>&1; then
  ok "Token activo (token de cuenta)."
  warn "La API de Workers Builds solo acepta tokens de usuario: cf-builds.sh va a fallar con este token."
else
  die "El token no es válido o está vencido. Creá uno nuevo (CLOUDFLARE_AUTOMATIZADO.md §3)."
fi

# 2. El token ve la cuenta del proyecto.
acc="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID")" || die "El token no tiene acceso a la cuenta $CLOUDFLARE_ACCOUNT_ID."
ok "Cuenta: $(jq -r '.result.name' <<<"$acc") ($CLOUDFLARE_ACCOUNT_ID)"
prop_set cloudflare.account_id "$CLOUDFLARE_ACCOUNT_ID"
prop_set cloudflare.account_name "$(jq -r '.result.name' <<<"$acc")"
sub="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/subdomain" 2>/dev/null | jq -r '.result.subdomain // empty' || true)"
[[ -n "$sub" ]] && prop_set cloudflare.workers_subdomain "$sub.workers.dev"

# 3. Wrangler usa el token (y no un login OAuth de otra cuenta). Con el wrangler del proyecto si está instalado,
#    desde la primera app (o la raíz).
wdir="$root"; first_app="$(list_apps | head -n1)"; [[ -z "$first_app" ]] || wdir="$root/apps/$first_app"
whoami_out="$(wrangler_en "$wdir" whoami 2>&1 || true)"
if grep -qi "api token" <<<"$whoami_out"; then
  ok "wrangler whoami: autenticado con el token."
else
  warn "wrangler whoami no dice que use el token. Revisá que CLOUDFLARE_API_TOKEN esté exportado en esta terminal."
fi

# 4. Cada wrangler.jsonc fija account_id = la cuenta del proyecto.
#    Sin esto, si el login ve más de una cuenta, un deploy o un Hyperdrive puede caer en la equivocada.
while IFS= read -r f; do
  rel="${f#"$root"/}"
  id="$(jsonc_field "$f" account_id || true)"
  if [[ -z "$id" ]]; then
    warn "$rel no tiene \"account_id\". Agregá \"account_id\": \"$CLOUDFLARE_ACCOUNT_ID\" para que nunca despliegue en otra cuenta."; fail=1
  elif [[ "$id" != "$CLOUDFLARE_ACCOUNT_ID" ]]; then
    warn "$rel apunta a otra cuenta ($id)."; fail=1
  else
    ok "$rel fija la cuenta del proyecto."
  fi
done < <(find "$root/apps" -maxdepth 2 -name 'wrangler*.jsonc' 2>/dev/null | sort)

# 5. Lo que nunca se commitea está ignorado (infra.properties SÍ se commitea: solo tiene IDs).
for p in .env.local .neon packages/db/.neon packages/db/.env.local .secrets.dev.json .secrets.prod.json .dev.vars; do
  if git -C "$root" check-ignore -q "$p"; then ok "$p está en .gitignore."
  else warn "$p no está en .gitignore. Agregalo."; fail=1; fi
done

[[ $fail -eq 0 ]] && ok "Todo listo para el bloque 6 automatizado." || { warn "Hay cosas para corregir arriba."; exit 1; }
