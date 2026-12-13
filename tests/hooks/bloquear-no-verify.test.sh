#!/usr/bin/env bash
# Pruebas del hook .claude/hooks/bloquear-no-verify.sh: tabla de comandos → código de salida esperado
# (2 = bloquea, 0 = deja pasar). Corre con el bash 3.2 de macOS y en Linux.
#
#   bash tests/hooks/bloquear-no-verify.test.sh
set -u
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
hook="$raiz/.claude/hooks/bloquear-no-verify.sh"

# JSON del hook, escapado a mano (sin depender de node ni jq).
json_de() {
  local s="$1"
  s="${s//\\/\\\\}"; s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"; s="${s//$'\t'/\\t}"
  printf '{"tool_name":"Bash","tool_input":{"command":"%s"}}' "$s"
}

# Cada caso corre dos veces: con node (lo normal) y, si hay jq, con un PATH sin node (el respaldo del hook).
sin_node=""
if command -v jq >/dev/null 2>&1; then
  sin_node="$(mktemp -d)"
  trap 'rm -rf "$sin_node"' EXIT
  for c in bash cat awk grep sed jq; do ln -s "$(command -v "$c")" "$sin_node/$c"; done
fi

fallas=0; total=0
correr() {
  local esperado="$1" cmd="$2" modo="$3" salida
  total=$((total + 1))
  if [ "$modo" = "jq" ]; then
    json_de "$cmd" | PATH="$sin_node" "$sin_node/bash" "$hook" >/dev/null 2>&1
  else
    json_de "$cmd" | bash "$hook" >/dev/null 2>&1
  fi
  salida=$?
  if [ "$salida" -ne "$esperado" ]; then
    fallas=$((fallas + 1))
    printf 'FALLA (%s): esperaba %s y salió %s: %s\n' "$modo" "$esperado" "$salida" "$cmd"
  fi
}
caso() {
  correr "$1" "$2" node
  [ -z "$sin_node" ] || correr "$1" "$2" jq
}

NL=$'\n'

# --- Se bloquean (2) ---
caso 2 'git commit --no-verify -m "fix: algo"'
caso 2 'git commit "--no-verify" -m "fix: algo"'
caso 2 "git commit '--no-verify' -m 'fix: algo'"
caso 2 'git commit --no-verif -m x'
caso 2 'git commit --no-veri -m x'
caso 2 'git commit --no-ver -m x'
caso 2 'git commit --no\-verify -m x'
caso 2 "git commit --no-verif''y -m x"
caso 2 'git commit -n -m "fix: algo"'
caso 2 'git commit -m "fix: algo" -n'
caso 2 'git commit -am "fix: algo" -n'
caso 2 'git commit -nm "fix: algo"'
caso 2 'git commit -vn'
caso 2 'git commit "-n" -m x'
caso 2 'git -C . commit -n -m x'
caso 2 'git -C "mi carpeta" commit -n -m x'
caso 2 'git -c user.name=x commit -n -m x'
caso 2 'git --git-dir=.git commit -n -m x'
caso 2 'git -C apps/api -c a=b commit --no-verify -m x'
caso 2 'git add . && git commit -n -m "fix: algo"'
caso 2 "git add .${NL}git commit --no-verify -m x"
caso 2 'HUSKY=0 git commit -m "fix: algo"'
caso 2 'HUSKY="0" git commit -m "fix: algo"'
caso 2 "HUSKY='0' git commit -m 'fix: algo'"
caso 2 'export HUSKY=0 && git commit -m x'
caso 2 'env HUSKY=0 git push origin develop'
caso 2 'git -c core.hooksPath=/dev/null commit -m "fix: algo"'
caso 2 'git -c core.hookspath=/tmp/nada commit -m x'
caso 2 'git config core.hooksPath .nada'
caso 2 "GIT_CONFIG_PARAMETERS=\"'core.hooksPath=/dev/null'\" git commit -m x"
caso 2 'sh -c "git commit --no-verify -m x"'
caso 2 "bash -c 'git commit -n -m x'"
caso 2 'git push --no-verify origin develop'
caso 2 'git merge --no-verify develop'
caso 2 "git commit --no-verify -m \"\$(cat <<'EOF'${NL}fix: algo${NL}EOF${NL})\""
# Falso positivo aceptado: un mensaje que nombra a git y trae la flag se analiza como comando anidado.
caso 2 'git commit -m "docs: nunca uses git commit --no-verify"'

# --- Pasan (0) ---
caso 0 ''
caso 0 'git commit -m "fix: algo"'
caso 0 "git commit -m 'fix: algo'"
caso 0 'git commit -m "docs: explica --no-verify"'
caso 0 "git commit -m 'docs: explica HUSKY=0 y la flag -n'"
caso 0 'git commit -mn'
caso 0 'git commit -m n'
caso 0 'git commit --amend --no-edit'
caso 0 'git commit -S -m "feat: firmado"'
caso 0 'git commit --author "Ana Pérez <ana@example.com>" -m x'
caso 0 "git commit -m \"\$(cat <<'EOF'${NL}feat: algo${NL}${NL}Co-Authored-By: Claude <noreply@anthropic.com>${NL}EOF${NL})\""
caso 0 'git commit -m "fix: algo" && git log -n 3'
caso 0 'git log -n 5 --oneline'
caso 0 'git push origin develop'
caso 0 'git push -u origin mejora/algo'
caso 0 'git status'
caso 0 'npm test'
caso 0 'npm run lint -- --fix'
caso 0 'echo hola | head -n 1'
caso 0 'grep -n "commit" README.md'

if [ "$fallas" -gt 0 ]; then
  printf '%s de %s casos fallaron.\n' "$fallas" "$total"
  exit 1
fi
printf 'bloquear-no-verify: %s casos OK.\n' "$total"
