#!/usr/bin/env bash
# Hook PreToolUse (Bash) de Claude Code (guidelines, sección 14.7).
# Bloquea los comandos que saltean los hooks de git: --no-verify, git commit -n o HUSKY=0.
input=$(cat)
cmd=$(jq -er '.tool_input.command // ""' <<<"$input") || {
  echo "Bloqueado: el hook no pudo leer el comando." >&2
  exit 2
}

# Se sacan los textos entre comillas (mensajes de commit) para no confundirlos con flags.
sin_textos=$(sed -E "s/\"[^\"]*\"//g; s/'[^']*'//g" <<<"$cmd")

if grep -Eq -- '--no-verify|HUSKY=0' <<<"$sin_textos" \
  || grep -Eq -- 'git[[:space:]]+commit([[:space:]][^;&|]*)?[[:space:]]-[a-zA-Z]*n' <<<"$sin_textos"; then
  echo "Bloqueado: no se saltean los hooks de git. Arreglá lo que falla y volvé a commitear." >&2
  exit 2
fi
exit 0
