#!/usr/bin/env bash
# Hook PreToolUse (Bash) de Claude Code (guidelines, sección 14.7).
# Bloquea los comandos que saltean los hooks de git: --no-verify (y sus abreviaturas), git commit -n,
# HUSKY=0 y core.hooksPath.
#
# Es una barrera para el agente, NO una frontera de seguridad: un comando armado a propósito (un alias de git,
# una variable, un script) la pasa igual. El respaldo real es el CI, que corre los mismos checks en cada push
# y en cada PR.
#
# Lee el JSON del hook con node (requisito del playbook) y, si no hay node, con jq.
# Sale con 2 para bloquear (Claude Code le muestra el mensaje de stderr al agente) y con 0 para dejar pasar.
# Pruebas: tests/hooks/bloquear-no-verify.test.sh.

bloquear() {
  printf 'Bloqueado: %s\n' "$1" >&2
  exit 2
}

# 1. El comando, desde el JSON de stdin.
input=$(cat)
if command -v node >/dev/null 2>&1; then
  cmd=$(node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try {
        const c = (JSON.parse(s).tool_input || {}).command;
        process.stdout.write(typeof c === "string" ? c : "");
      } catch {
        process.exit(3);
      }
    });' <<<"$input") || bloquear "el hook no pudo leer el JSON del comando."
elif command -v jq >/dev/null 2>&1; then
  cmd=$(jq -er '.tool_input.command // ""' <<<"$input") || bloquear "el hook no pudo leer el JSON del comando."
else
  bloquear "falta node (o jq) para leer el comando. Instalá Node (requisito del playbook) o jq (brew install jq / apt install jq)."
fi
[ -n "$cmd" ] || exit 0

MOTIVO="no se saltean los hooks de git. Arreglá lo que falla y volvé a commitear."
AYUDA="Si era solo el texto de un mensaje de commit, escribilo sin la flag literal (por ejemplo 'no-verify', sin los guiones)."

# 2. core.hooksPath en cualquier forma (git -c, git config, GIT_CONFIG_*): apunta los hooks a otra carpeta.
if grep -qi 'core\.hookspath' <<<"$cmd"; then
  bloquear "$MOTIVO (core.hooksPath cambia la carpeta de los hooks) $AYUDA"
fi

# 3. Normalización de las comillas, como haría el shell, para no confundir mensajes con flags:
#    - un texto entre comillas sin espacios es un solo argumento: se deja sin comillas ("--no-verify" → --no-verify,
#      HUSKY="0" → HUSKY=0);
#    - un texto con espacios que nombra a git es un comando anidado (sh -c "git commit -n"): se analiza también;
#    - cualquier otro texto con espacios es un mensaje: se reemplaza por __TEXTO__ (un argumento, sin contenido).
#    Las barras invertidas fuera de comillas se sacan (--no\-verify → --no-verify).
norm=$(awk -v q="'" '
  function emitir(b) {
    if (b !~ /[ \t\n]/) return b
    if (b ~ /(^|[^A-Za-z0-9_])git([^A-Za-z0-9_]|$)/) return " " b " "
    return "__TEXTO__"
  }
  {
    linea = $0 "\n"; n = length(linea)
    for (i = 1; i <= n; i++) {
      c = substr(linea, i, 1)
      if (estado == 1) {                     # dentro de comillas simples
        if (c == q) { out = out emitir(buf); estado = 0 } else buf = buf c
      } else if (estado == 2) {              # dentro de comillas dobles
        if (c == "\\" && i < n) { d = substr(linea, i + 1, 1); if (d ~ /["\\$`]/) { buf = buf d; i++ } else buf = buf c }
        else if (c == "\"") { out = out emitir(buf); estado = 0 }
        else buf = buf c
      } else {
        if (c == "\\" && i < n) { i++; d = substr(linea, i, 1); if (d != "\n") out = out d }
        else if (c == q) { estado = 1; buf = "" }
        else if (c == "\"") { estado = 2; buf = "" }
        else out = out c
      }
    }
  }
  END { if (estado) out = out emitir(buf); printf "%s", out }
' <<<"$cmd")

# 4. --no-verify y sus abreviaturas (git acepta prefijos: --no-veri, --no-verif…), en cualquier comando de git.
if grep -Eq -- '(^|[^[:alnum:]_-])--no-ver[a-z]*([^[:alnum:]_-]|$)' <<<"$norm"; then
  bloquear "$MOTIVO $AYUDA"
fi

# 5. HUSKY=0 (también HUSKY="0" o HUSKY='0', ya normalizados) apaga husky.
if grep -Eq '(^|[^[:alnum:]_])HUSKY=0([^[:alnum:]_]|$)' <<<"$norm"; then
  bloquear "$MOTIVO (HUSKY=0 apaga los hooks) $AYUDA"
fi

# 6. git [opciones globales] commit … -n (también agrupada: -an, -vn). Se recorre cada comando simple.
commit_con_n() {
  local -a t
  local i j k tok c resto
  read -r -a t <<<"$1"
  for ((i = 0; i < ${#t[@]}; i++)); do
    [[ "${t[i]}" == "git" || "${t[i]}" == */git ]] || continue
    # Opciones globales de git antes del subcomando (algunas llevan el valor aparte).
    j=$((i + 1))
    while ((j < ${#t[@]})) && [[ "${t[j]}" == -* ]]; do
      case "${t[j]}" in
        -C | -c | --git-dir | --work-tree | --namespace | --config-env | --super-prefix | --attr-source) j=$((j + 2)) ;;
        *) j=$((j + 1)) ;;
      esac
    done
    ((j < ${#t[@]})) && [[ "${t[j]}" == "commit" ]] || continue
    # Argumentos de commit: -n suelta o dentro de un grupo de opciones cortas.
    for ((k = j + 1; k < ${#t[@]}; k++)); do
      tok="${t[k]}"
      case "$tok" in
        --) break ;;
        --message | --file | --author | --date | --reuse-message | --reedit-message | --fixup | --squash | --template | --trailer | --cleanup | --pathspec-from-file)
          k=$((k + 1)) ;;
        --*) ;;
        -?*)
          resto="${tok#-}"
          while [[ -n "$resto" ]]; do
            c="${resto:0:1}"; resto="${resto:1}"
            case "$c" in
              n) return 0 ;;
              m | F | c | C | t) [[ -z "$resto" ]] && k=$((k + 1)); break ;;  # llevan valor: pegado o el que sigue
              S | u) break ;;                                                   # valor opcional, siempre pegado
              [a-zA-Z]) ;;
              *) break ;;
            esac
          done
          ;;
      esac
    done
  done
  return 1
}

while IFS= read -r segmento; do
  if commit_con_n "$segmento"; then
    bloquear "$MOTIVO (git commit -n es --no-verify) $AYUDA"
  fi
done < <(sed -E 's/&&|\|\||[;|&(){}`]|\$\(/\
/g' <<<"$norm")

exit 0
