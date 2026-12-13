#!/usr/bin/env bash
# Inventario de solo lectura para el arranque guiado (ver ARRANQUE_GUIADO.md, sección 3).
# Lista lo que se puede comprobar por comandos. No cambia nada, no crea nada y no muestra secretos.
# Uso, desde la raíz del repo del proyecto: bash playbook/setup/detectar-estado.sh
set -u

ok()   { printf '  [sí]  %s\n' "$*"; }
no()   { printf '  [no]  %s\n' "$*"; }
info() { printf '  [··]  %s\n' "$*"; }
titulo() { printf '\n%s\n' "$*"; }

PLAYBOOK_REPO="${PLAYBOOK_REPO:-agentic-engineering-playbook}"

# Primer "name" de un archivo JSON, JSONC o TOML.
nombre_de() { grep -oE '"?name"?[[:space:]]*[:=][[:space:]]*"[^"]+"' "$1" 2>/dev/null | head -n1 | sed -E 's/.*"([^"]+)"$/\1/'; }

titulo "Registro"
if [ -f SETUP_STATUS.md ]; then
  ok "SETUP_STATUS.md existe: retomar desde el primer paso abierto"
else
  no "SETUP_STATUS.md no existe: crearlo desde playbook/setup/SETUP_STATUS.template.md"
fi

if [ -f SETUP_STATUS.md ]; then
  ver=$(grep -m1 -oE 'Versión del playbook:\*\*[[:space:]]*[^[:space:]]+' SETUP_STATUS.md | sed -E 's/.*\*\*[[:space:]]*//')
  [ -n "$ver" ] && info "versión del playbook registrada: $ver (ver ARRANQUE_GUIADO.md, sección 7, para actualizarla)"
fi

titulo "Git y GitHub (bloque 3)"
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  no "esta carpeta no es un repo de git"
else
  origin=$(git remote get-url origin 2>/dev/null || true)
  if [ -z "$origin" ]; then
    no "sin remoto origin (3.3)"
  else
    info "origin: $origin"
    slug=$(sed -E 's#(\.git)?$##; s#^.*github\.com[:/]##' <<<"$origin")
    case "$slug" in
      */"$PLAYBOOK_REPO") no "origin apunta al repo del playbook: es una copia limpia, no pushear acá (3.3)";;
    esac
  fi
  for f in AGENTS.md CLAUDE.md playbook; do
    [ -e "$f" ] && ok "$f presente" || no "$f falta (3.3)"
  done
  if command -v gh >/dev/null 2>&1 && gh api user --jq .login >/dev/null 2>&1; then
    ok "gh con sesión iniciada (0.1)"
    if [ -n "${slug:-}" ] && [[ "$slug" != */"$PLAYBOOK_REPO" ]]; then
      tipo=$(gh api "repos/$slug" --jq '.owner.type' 2>/dev/null || true)
      if [ -n "$tipo" ]; then
        info "repo $slug, dueño de tipo: $tipo"
        [ "$tipo" = "Organization" ] && ok "repo en una organización (3.2)" || no "repo en una cuenta personal: transferir a la organización (3.2)"
        for rama in main develop; do
          if gh api "repos/$slug/branches/$rama" >/dev/null 2>&1; then
            ok "rama $rama existe"
            gh api "repos/$slug/branches/$rama/protection" >/dev/null 2>&1 \
              && info "rama $rama con regla de protección" || info "rama $rama sin regla de protección (con el plan Free y repo privado no se puede; CI_CD.md, sección 4)"
          else
            no "rama $rama no existe (3.5)"
          fi
        done
        defecto=$(gh api "repos/$slug" --jq .default_branch 2>/dev/null || true)
        [ "$defecto" = "develop" ] && ok "rama por defecto: develop (3.5)" || no "rama por defecto: ${defecto:-?}, tiene que ser develop (3.5)"
        otras=$(gh api "repos/$slug/branches" --paginate --jq '.[].name' 2>/dev/null | grep -vxE 'main|develop' | tr '\n' ' ' || true)
        [ -z "$otras" ] && ok "solo existen develop y main (3.5)" || info "otras ramas: $otras(se mergean a develop y se borran)"
        for f in .github/workflows/ci.yml .github/workflows/migrate.yml .github/workflows/release.yml scripts/release.mjs scripts/upload-preview.sh scripts/verify-deploy.mjs; do
          [ -f "$f" ] && ok "$f (7.1)" || no "falta $f: copiar de playbook/setup/plantillas/ (7.1)"
        done
        if envs=$(gh api "repos/$slug/environments" --jq '[.environments[].name] | join(", ")' 2>/dev/null) && [ -n "$envs" ] && [ "${envs#\{}" = "$envs" ]; then
          info "environments: $envs (3.6)"
        else
          no "sin environments, o no se pudieron leer (3.6)"
        fi
      else
        no "no se pudo leer el repo $slug con gh (¿acceso de la app o del token?)"
      fi
    fi
  else
    no "gh sin sesión: la persona corre 'gh auth login' (0.1)"
  fi
fi

titulo "Monorepo (3.4)"
if [ -f package.json ]; then
  ok "package.json en la raíz"
  grep -q '"workspaces"' package.json && ok "workspaces declarados" || info "sin 'workspaces' en package.json (con pnpm van en pnpm-workspace.yaml)"
  pm=$(sed -nE 's/.*"packageManager"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/p' package.json | head -n1)
  [ -n "$pm" ] && ok "packageManager: $pm" || no "falta packageManager con versión exacta"
else
  no "sin package.json en la raíz"
fi
for f in turbo.json pnpm-workspace.yaml; do [ -f "$f" ] && ok "$f presente"; done
lock=""
for f in package-lock.json pnpm-lock.yaml yarn.lock; do [ -f "$f" ] && lock="$f"; done
[ -n "$lock" ] && ok "lockfile en la raíz: $lock" || no "sin lockfile en la raíz"
if [ -d apps ]; then
  for d in apps/*/; do
    d=${d%/}
    [ -d "$d" ] || continue
    nombre=""
    [ -f "$d/package.json" ] && nombre=$(nombre_de "$d/package.json")
    worker=""
    for w in "$d"/wrangler.jsonc "$d"/wrangler.json "$d"/wrangler.toml; do
      [ -f "$w" ] && worker=$(nombre_de "$w") && break
    done
    info "$d · paquete: ${nombre:-—} · Worker: ${worker:-sin wrangler (6.2)}"
    for w in "$d"/wrangler.*.jsonc; do
      [ -f "$w" ] || continue
      aux=$(nombre_de "$w")
      info "    $(basename "$w") · Worker auxiliar: ${aux:-—}"
    done
  done
else
  no "sin carpeta apps/"
fi

titulo "Paquete de la base (3.4.1)"
if [ -d packages/db ]; then
  ok "packages/db existe"
  for f in packages/db/package.json packages/db/drizzle.config.ts packages/db/src/client.ts packages/db/src/schema/index.ts; do
    [ -f "$f" ] && ok "$f" || no "falta $f (guidelines, sección 14.8)"
  done
  [ -d packages/db/migrations ] && info "migraciones: $(find packages/db/migrations -maxdepth 1 -name '*.sql' | wc -l | tr -d ' ')" || no "falta packages/db/migrations"
  [ -f packages/db/neon.ts ] && ok "neon.ts en packages/db"
  [ -f neon.ts ] && no "neon.ts en la raíz: moverlo a packages/db junto con .neon (sección 14.8)"
  for f in packages/db/.neon packages/db/.env.local; do
    if git check-ignore -q "$f" 2>/dev/null; then ok "$f está en .gitignore"; else no "$f no está en .gitignore"; fi
  done
else
  no "sin packages/db (3.4.1)"
fi

titulo "Plataforma anterior (6.5)"
found=0
for f in vercel.json .vercel netlify.toml; do [ -e "$f" ] && { no "$f presente: revisar si se migra"; found=1; }; done
[ "$found" = 0 ] && ok "sin archivos de Vercel ni Netlify"

titulo "Cloudflare (6.1)"
if command -v npx >/dev/null 2>&1; then
  if salida=$(npx --no-install wrangler whoami 2>/dev/null); then
    if grep -qi "not authenticated\|not logged in" <<<"$salida"; then
      no "wrangler sin sesión: la persona corre 'npx wrangler login' (6.1)"
    else
      ok "wrangler con sesión (6.1)"
    fi
  else
    info "wrangler no está instalado todavía (se instala con las dependencias del monorepo)"
  fi
else
  info "sin node/npx en esta máquina"
fi

titulo "Lo que no se puede comprobar desde acá"
info "cuentas, Linear (usar el MCP), Sentry, vistas y permisos de apps: preguntarlos en un solo mensaje"
