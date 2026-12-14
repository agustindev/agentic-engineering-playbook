#!/usr/bin/env bash
# gh-initial-repo.sh — Arranque: el repo de GitHub del proyecto, con develop y main, sin pushear nunca a main.
#
# Uso: playbook/setup/scripts/gh-initial-repo.sh <org>/<repo>
#   Se corre desde el repo local, parado en develop y con al menos un commit.
#
# Qué hace (pregunta antes de cada cambio; ASSUME_YES=1 si la persona ya aprobó; se puede correr dos veces):
#   1. Si el repo no existe en GitHub, lo crea PRIVADO y sube develop: gh repo create <org>/<repo> --private
#      --source=. --remote=origin --push. Si ya existe (vacío o con develop), conecta origin y sube develop si falta.
#   2. main nace en GitHub sin `git push … main` (que bloquean .claude/settings.json y el pre-push): se crea la ref
#      por la API, en el mismo commit que develop: gh api repos/<org>/<repo>/git/refs -f ref=refs/heads/main -f sha=<sha>.
#   3. develop queda como rama por defecto, y los PR solo con merge commit (sin squash ni rebase), para que
#      main y develop compartan la historia (guidelines, sección 8):
#      gh api -X PATCH repos/<org>/<repo> -f default_branch=develop -F allow_merge_commit=true
#        -F allow_squash_merge=false -F allow_rebase_merge=false
#   4. Muestra cómo quedó y, si existe infra.properties, anota github.repo.
# Necesita git y gh (con gh auth login hecho). No toca nada más del repo (reglas de rama, secretos, Environments).
set -euo pipefail
source "$(dirname "$0")/_lib.sh"

case "${1:-}" in -h|--help) sed -n '2,18p' "$0"; exit 0 ;; esac
[[ $# -eq 1 ]] || { sed -n '2,18p' "$0"; die "Pasá un solo argumento: <org>/<repo>."; }
repo="$1"
[[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die "'$repo' no tiene la forma <org>/<repo>."

need_cmd git; need_cmd gh "Instalá GitHub CLI (brew install gh) y hacé gh auth login."; need_cmd jq
gh auth status >/dev/null 2>&1 || die "gh no tiene sesión. Que la persona corra gh auth login."
root="$(repo_root)"; cd "$root"

[[ "$(git branch --show-current)" == "develop" ]] || die "Parate en develop (git switch -c develop, o git switch develop) antes de crear el repo."
git rev-parse -q --verify HEAD >/dev/null || die "develop no tiene commits todavía. Hacé el primer commit y volvé a correrlo."
[[ -z "$(git status --porcelain)" ]] || warn "Hay cambios sin commitear: no se suben (solo va lo commiteado en develop)."

# URL del remoto según el protocolo que usa gh (ssh o https).
remote_url() {
  local proto; proto="$(gh config get git_protocol -h github.com 2>/dev/null || true)"
  if [[ "$proto" == "ssh" ]]; then printf 'git@github.com:%s.git' "$repo"; else printf 'https://github.com/%s.git' "$repo"; fi
}

# origin tiene que apuntar a este repo (si no existe, se agrega).
ensure_origin() {
  local url
  if url="$(git config --get remote.origin.url)"; then
    [[ "$url" =~ github\.com[:/]$repo(\.git)?$ ]] || die "origin apunta a otro repo ($url). Corregilo a mano antes de seguir."
  else
    git remote add origin "$(remote_url)"; ok "origin → $repo"
  fi
}

# 1. El repo y develop.
if ! gh repo view "$repo" --json name >/dev/null 2>&1; then
  if git remote get-url origin >/dev/null 2>&1; then
    confirm "¿Creo el repo $repo (privado) en GitHub?" || { info "No creé nada."; exit 0; }
    gh repo create "$repo" --private >/dev/null
    ensure_origin
  else
    confirm "¿Creo el repo $repo (privado) en GitHub y subo develop?" || { info "No creé nada."; exit 0; }
    # Sube la rama actual (develop): el push no toca main.
    gh repo create "$repo" --private --source=. --remote=origin --push
  fi
  ok "Repo $repo creado (privado)."
else
  ok "El repo $repo ya existe en GitHub."
  ensure_origin
fi

git fetch -q origin
if git rev-parse -q --verify refs/remotes/origin/main >/dev/null && ! git rev-parse -q --verify refs/remotes/origin/develop >/dev/null \
  && ! git merge-base --is-ancestor origin/main HEAD; then
  die "$repo ya tiene un main con otra historia (¿se creó con README desde la web?). develop tiene que salir de main: decidí con la persona si se borra ese commit o se trae a develop (git pull origin main --allow-unrelated-histories) y volvé a correrlo."
fi
if ! git rev-parse -q --verify refs/remotes/origin/develop >/dev/null; then
  confirm "¿Subo develop a $repo?" || { info "No subí develop."; exit 0; }
  git push -u origin develop
  git fetch -q origin
fi
develop_sha="$(git rev-parse refs/remotes/origin/develop)"
ok "develop está en GitHub (${develop_sha:0:7})."

# 2. main, creada por la API en el commit de develop.
if gh api "repos/$repo/git/ref/heads/main" --silent >/dev/null 2>&1; then
  ok "main ya existe en GitHub. No la toco."
else
  confirm "¿Creo main en GitHub en el mismo commit que develop (${develop_sha:0:7})?" || { info "No creé main."; exit 0; }
  gh api "repos/$repo/git/refs" -f ref=refs/heads/main -f sha="$develop_sha" --silent
  ok "main creada en GitHub (${develop_sha:0:7}), sin pushear."
fi

# 3. Rama por defecto y tipos de merge.
estado="$(gh api "repos/$repo" --jq '{default_branch, allow_merge_commit, allow_squash_merge, allow_rebase_merge}')"
if [[ "$(jq -r '.default_branch == "develop" and .allow_merge_commit and (.allow_squash_merge | not) and (.allow_rebase_merge | not)' <<<"$estado")" == "true" ]]; then
  ok "develop es la rama por defecto y los PR se mergean solo con merge commit."
else
  info "Hoy: $(jq -c . <<<"$estado")"
  confirm "¿Dejo develop como rama por defecto y apago squash y rebase (solo merge commit)?" || { info "No cambié la configuración."; exit 0; }
  gh api -X PATCH "repos/$repo" -f default_branch=develop \
    -F allow_merge_commit=true -F allow_squash_merge=false -F allow_rebase_merge=false --silent
  ok "Rama por defecto develop; PR solo con merge commit."
fi

# 4. Cómo quedó.
git fetch -q origin
final="$(gh api "repos/$repo" --jq '{private, default_branch, allow_merge_commit, allow_squash_merge, allow_rebase_merge}')"
info "Repo $repo: $(jq -c . <<<"$final")"
[[ "$(jq -r .private <<<"$final")" == "true" ]] || warn "$repo es público. El playbook lo crea privado: si no fue a propósito, cambialo en Settings → General."
info "Ramas en GitHub: $(git ls-remote --heads origin | awk '{sub("refs/heads/","",$2); printf "%s ", $2}')"
if [[ -f "$root/infra.properties" ]]; then prop_set github.repo "$repo"; fi
ok "Listo: develop (por defecto) y main en GitHub. A main solo se llega por el PR develop → main."
