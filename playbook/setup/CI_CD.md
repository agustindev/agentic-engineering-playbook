# Ramas, entornos, CI/CD y versiones: de cero a funcionando

Esta guía deja andando el circuito completo de entrega: dos ramas (`develop` y `main`), dos entornos (dev y prod), checks en GitHub Actions, deploys de Cloudflare Workers Builds, migraciones de Neon, versiones con tag y vuelta atrás, con Sentry y Linear enganchados. Las reglas están en las guidelines (secciones 1.2, 8, 11 y 18). Acá está **cómo se llega**: qué archivos deja el agente, qué carga la persona en cada panel y cómo se verifica.

Está probado en campo (monorepo con `site`, `backoffice` y `api` en Cloudflare, Neon y Neon Auth). Los archivos listos para copiar están en [`templates/`](templates/).

En el arranque guiado corresponde a los pasos 3 (GitHub), 6 (Cloudflare y Neon) y 7 (GitHub Actions) de [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md). Si el proyecto ya existe, se sigue entera, en orden.

## 1. El resultado

```
  trabajo local ── commit (hooks) ── push ──▶ develop
                                               │  ci.yml: lint, typecheck y tests con base (caché de turbo)
                                               │  migrate.yml: migraciones de dev, admin por defecto incluido (si cambiaron)
                                               │  Workers Builds: Worker Preview "dev" de cada app
                                               │  e2e.yml: Playwright contra dev (si hay apps/e2e)
                                               ▼
                                 dev: https://dev-<worker>.<subdominio>.workers.dev   (Neon <producto>-dev)
                                               │
                         npm run release  ──▶  vX.Y.Z en package.json y CHANGELOG.md + PR develop → main
                                               │  ci.yml (release-checks): versión nueva, todo el monorepo,
                                               │  tests con base, build, db:check, audit, dev sano en vX.Y.Z
                                               ▼
                                     la persona mergea el PR
                                               │  Workers Builds: deploy de cada app a prod
                                               │  release.yml: migraciones de prod (admin por defecto incluido) → tag vX.Y.Z y Release → prod sano en vX.Y.Z
                                               ▼
                                 prod: <dominio> o https://<worker>.<subdominio>.workers.dev   (Neon <producto>-prod)
```

| Evento | GitHub Actions | Cloudflare Workers Builds | Linear |
|---|---|---|---|
| Push a `develop` | `ci` (checks con base; el caché de turbo corre solo lo que cambió); `migrate` si cambió `database/migrations/`; `e2e` contra dev | Worker Preview `dev` de cada app cuyos watch paths cambiaron | El agente pasa el issue a **En revisión** y, con la revisión sin bloqueantes, a **En QA** |
| Push a otra rama (opcional) | — | Worker Preview con el nombre de la rama | — |
| PR `develop → main` | `ci` completo: `checks`, `release-checks`, `solo-desde-develop`; y `e2e` | — | Los issues del PR quedan vinculados (`Fixes ABC-123`) |
| Merge a `main` | `release`: migraciones de prod, tag `vX.Y.Z`, Release de GitHub, verificación de prod | Deploy a prod de cada app cuyos watch paths cambiaron | Los issues del PR pasan a **Hecho** |

## 2. Las reglas, en corto

- **Dos ramas largas y nada más:** `develop` (dev) y `main` (prod). `develop` es la rama por defecto del repo.
- **A `develop` se sube directo, sin PR.** Si alguna vez se usa una rama de trabajo, se mergea a `develop` sin PR y se borra. Lo que frena un cambio roto son los hooks locales (sección 14.7) y el CI de cada push; nunca `--no-verify`.
- **El único PR es `develop → main`**, se abre con `npm run release` y solo cuando la persona responsable pide pasar a prod. Lo mergea la persona, con **merge commit**: nunca squash ni rebase, porque `main` y `develop` tienen que compartir historia para que la próxima versión mire solo lo nuevo.
- **Cada pase a prod es una versión** `vX.Y.Z` (Conventional Commits → semver), con tag y Release en GitHub.
- **Dev no son Workers aparte:** es el Worker Preview `dev` de cada Worker, con la configuración del bloque `previews` del `wrangler.jsonc` (la base, Auth y variables de dev).
- **Prod nunca se toca a mano:** ni deploy, ni migración, ni secreto desde una máquina sin que la persona lo pida.

> Un equipo con más de una persona que revisa puede sumar PRs a `develop` (rama de trabajo → PR → `develop`). Es una excepción a esta guía y se decide con un ADR. El resto del circuito no cambia.

## 3. Archivos que deja el agente [auto]

### 3.1 Copiar las plantillas

```bash
cp -R playbook/setup/templates/. ./
chmod +x scripts/upload-preview.sh
```

| Archivo | Qué hace |
|---|---|
| `.github/workflows/ci.yml` | Lint, typecheck y tests (con un Postgres del CI) en cada push a `develop` y en cada PR, con el caché de turbo: solo corre lo que cambió. En el PR a `main`, además, `release-checks` (todo el monorepo, Postgres del CI, build, `db:check`, audit, dev sano en la versión) y `solo-desde-develop`. |
| `.github/workflows/migrate.yml` | Migraciones de dev en cada push a `develop` que toca `database/migrations/`; a mano (`workflow_dispatch`) para cualquier entorno. Aplica todas, estructura y datos precargados, incluida la del admin por defecto (`<NNNN>_admin_por_defecto.sql`, guidelines 5.7), que crea la cuenta con el hash de la contraseña inicial. No hay variables ni secretos del admin en GitHub. |
| `.github/workflows/release.yml` | Al mergear a `main`: migraciones de prod (las mismas que se probaron en dev, admin por defecto incluido), tag y Release, y espera a que prod responda sano en la versión nueva. |
| `scripts/release.mjs` | `npm run release`: versión nueva, `CHANGELOG.md`, commit, push y PR `develop → main` con los issues de Linear (`Fixes ABC-123`). |
| `scripts/upload-preview.sh` | Preview command de Workers Builds: en `develop` publica el Worker Preview `dev`; en otra rama, uno con el nombre de la rama. |
| `scripts/verify-deploy.mjs` | Espera a que un entorno responda sano (`/health` de la api, `/` de cada frontend), leyendo las URLs de `infra.properties`. |
| `scripts/hours.mjs` y `scripts/hours-extra.json` | `npm run hours`: presencia, neto y bruto desde los registros locales de Claude Code, la presencia de un tramo para el ⏱ y el documento "Reporte de horas" de Linear (`--md`). No es del CI: lo corre la persona (guidelines, sección 18.3). |
| `HOURS.md` | Cómo se registran y se reportan las horas, si el proyecto las lleva. |
| `.github/workflows/e2e.yml` | Playwright contra dev después de cada push a `develop` (espera a que dev corra ese commit) y en el PR `develop → main`. Sin `apps/e2e` termina en verde sin probar nada. Usa del Environment `dev` las variables `E2E_BASE_URL` y `E2E_USER_EMAIL` y el secreto `E2E_USER_PASSWORD` (guidelines, sección 10.1). |
| `.nvmrc` | La versión de Node de la máquina, del CI y de los workflows. |
| `.github/CODEOWNERS` | Quién revisa qué en el PR `develop → main`; se completa con los usuarios del proyecto. |
| `.github/dependabot.yml` | Actualizaciones de dependencias y de actions (guidelines, sección 6). |

Los workflows funcionan con npm o pnpm: miran qué lockfile hay en la raíz. Usan `.nvmrc` para la versión de Node y fijan cada action por SHA (con el número de versión en un comentario): al actualizarlas se cambia el SHA.

### 3.2 `package.json`

- Raíz: `"release": "node scripts/release.mjs"` y `"hours": "node scripts/hours.mjs"` en `scripts`. El campo `version` lo escribe la primera release (1.0.0).
- Cada app desplegable (`apps/site`, `apps/backoffice`, `apps/api`, …): `"upload:preview": "sh ../../scripts/upload-preview.sh"`. En un Worker auxiliar de `apps/api` (sección 3.2 de la ficha de Workers Builds), el Preview command le pasa su archivo: `npm run upload:preview -- -c wrangler.<tipo>.jsonc`.
- `turbo.json`: la tarea `test` deja pasar la base de los tests: `"passThroughEnv": ["TEST_DATABASE_URL"]`. Los tests que necesitan base la leen de ahí; en local, la rama efímera de Neon (guidelines, sección 10).

### 3.3 `wrangler.jsonc` de cada app: la raíz es prod, `previews` es dev

```jsonc
// apps/api/wrangler.jsonc
{
  "name": "<producto>-api",
  "account_id": "<cloudflare.account_id>",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  // Raíz = PROD (rama main, `npx wrangler deploy`).
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<hyperdrive.prod.id>" }],
  "vars": {
    "APP_ENV": "prod",
    "NEON_AUTH_URL": "<neon.auth.prod.url>",
    "CORS_ORIGINS": "https://<producto>-backoffice.<subdominio>.workers.dev",
    "SENTRY_DSN": "<DSN del proyecto api de Sentry>"
  },
  // El id de la versión del Worker: /health lo muestra y es el release de Sentry.
  "version_metadata": { "binding": "CF_VERSION_METADATA" },
  "observability": { "enabled": true },
  "workers_dev": true,
  "preview_urls": true,
  // previews = DEV: los Worker Previews (rama develop → Preview "dev"). No heredan NADA de la raíz:
  // cada binding, variable y version_metadata se repite acá con su valor de dev.
  "previews": {
    "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<hyperdrive.dev.id>" }],
    "vars": {
      "APP_ENV": "dev",
      "NEON_AUTH_URL": "<neon.auth.dev.url>",
      "CORS_ORIGINS": "https://dev-<producto>-backoffice.<subdominio>.workers.dev",
      "SENTRY_DSN": "<la misma DSN: los eventos llegan con environment dev>"
    },
    "version_metadata": { "binding": "CF_VERSION_METADATA" },
    "observability": { "enabled": true }
  }
}
```

```jsonc
// apps/backoffice/wrangler.jsonc (SPA, archivos estáticos, sin script)
{
  "name": "<producto>-backoffice",
  "account_id": "<cloudflare.account_id>",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application" },
  "workers_dev": true,
  "preview_urls": true,
  // Sin bindings ni variables propias: el bloque va vacío, pero va.
  "previews": {}
}
```

```jsonc
// apps/site/wrangler.jsonc (sitio de varias páginas, archivos estáticos, sin script)
{
  "name": "<producto>-site",
  "account_id": "<cloudflare.account_id>",
  "compatibility_date": "2026-12-01",
  // Una ruta que no existe sirve dist/404.html con estado 404 (no index.html como la SPA).
  "assets": { "directory": "./dist", "not_found_handling": "404-page" },
  "workers_dev": true,
  "preview_urls": true,
  "previews": {}
}
```

Reglas que salieron de usarlo:
- **Toda variable o binding nuevo va dos veces:** en la raíz (prod) y en `previews` (dev).
- Los Previews tienen **sus propios secretos**: `npx wrangler preview secret put <NOMBRE> --name dev` (prod: `npx wrangler secret put <NOMBRE>`). Los corre la persona.
- Un **service binding** desde un Preview llama a la versión desplegada (prod) del otro Worker, no a su Preview.
- Los Previews **no corren crons ni consumen colas**. Un cron o un consumer se prueba en local (`wrangler dev --test-scheduled`); si un módulo necesita correr de verdad en dev, cómo se hace se decide con un ADR (guidelines, sección 8.3).
- `rate limiting` y otros recursos con contador llevan un `namespace_id` distinto en `previews`, para que dev no gaste el de prod.

### 3.4 Frontends: entorno y release desde el build

Workers Builds define `WORKERS_CI`, `WORKERS_CI_BRANCH` y `WORKERS_CI_COMMIT_SHA` (verificado). El build de Vite los convierte en el entorno y el release:

```ts
// apps/backoffice/vite.config.ts
// main es prod; cualquier otra rama (develop y las demás) es dev; fuera de Workers Builds, local.
const appEnv = process.env.WORKERS_CI !== '1' ? 'local' : process.env.WORKERS_CI_BRANCH === 'main' ? 'prod' : 'dev'

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_ENV': JSON.stringify(appEnv),
    'import.meta.env.VITE_RELEASE': JSON.stringify(process.env.WORKERS_CI_COMMIT_SHA ?? ''),
  },
  // …
})
```

El frontend elige la API con `VITE_APP_ENV`: `prod` → `worker.api.url`, `dev` → `worker.api.dev_url`, `local` → `http://localhost:8787`. Sentry solo se inicializa en `prod` y `dev`.

### 3.5 `/health` dice qué corre y contra qué

El `/health` de la api (guidelines, sección 3.10) es lo que verifican el CI y `verify-deploy.mjs`. Además de las pruebas de dependencias, responde:

```json
{ "ok": true, "env": "dev",
  "version": { "app": "1.4.0", "id": "<id de la versión del Worker>" },
  "checks": { "db": { "ok": true, "project": "<producto>-dev" }, "auth": { "ok": true, "project": "<producto>-dev" } } }
```

- `version.app`: la versión del producto, leída del `package.json` de la raíz (`import rootPackage from '../../../../package.json' with { type: 'json' }`).
- `version.id`: `CF_VERSION_METADATA.id`, la versión del Worker en Cloudflare (sirve para `wrangler rollback`).
- Si la base o Auth no son del proyecto de Neon del entorno (un dev contra la base de prod), esa prueba falla y `/health` responde 503.

### 3.6 `infra.properties`

`verify-deploy.mjs` y `release.mjs` leen de acá (formato en [`infra.properties.example`](infra.properties.example)):
- `worker.<app>.url` (prod) y `worker.<app>.dev_url` (dev, `https://dev-<worker>.<subdominio>.workers.dev`) de cada app con URL.
- `linear.team`: la clave del team (el `ABC` de `ABC-123`), para listar los issues del PR a `main`.

## 4. GitHub [mixto]

1. [auto] Repo, ramas y merge: `playbook/setup/scripts/gh-initial-repo.sh <org>/<repo>`, parado en `develop` con al menos un commit (`gh auth login` y `jq`). Crea el repo privado si no existe (o usa uno **vacío**), sube `develop` y crea `main` por la API en el mismo commit (los agentes no pushean a `main`). Pregunta antes de cada cambio y se puede correr dos veces; corta si `origin` apunta a otro repo o si el remoto ya tiene un `main` con otra historia. Detalle: [`scripts/README.md`](scripts/README.md).
2. [auto] El script deja `develop` como rama por defecto y solo merge commit (paso 6). A mano: `gh repo edit --default-branch develop`.
3. [auto] Environments `dev` y `prod`: `gh api -X PUT repos/<org>/<repo>/environments/dev` y lo mismo con `prod`.
4. [manual] En `prod`, *Settings → Environments → prod → Deployment branches and tags*: **Selected branches**, solo `main`. Así el secreto de prod solo lo ve un workflow que corre en `main`.
5. [manual] Cargar el secreto de migraciones en cada Environment (URL directa, sin `-pooler`, del rol `app_owner`; guidelines, sección 14.8). Los corre la persona:
   ```bash
   gh secret set DATABASE_URL_MIGRATIONS --env dev
   gh secret set DATABASE_URL_MIGRATIONS --env prod
   ```
6. [auto, con el OK de la persona] Solo merge commit: `gh api -X PATCH repos/<org>/<repo> -F allow_merge_commit=true -F allow_squash_merge=false -F allow_rebase_merge=false`. Funciona en cualquier plan, también en Free. Lo deja así `gh-initial-repo.sh`. Lección de campo: sin esto, alguien elige squash por error y `main` deja de compartir historia con `develop`.
7. Reglas de rama, según el plan:
   - **GitHub Team, o repo público:** regla en `main` con PR obligatorio y checks obligatorios `checks`, `release-checks`, `solo-desde-develop` y `e2e` (si el proyecto tiene e2e); regla en `develop` que impida borrarla y el force push. En `prod`, además, aprobación requerida.
   - **Plan Free con repo privado:** no hay reglas de rama ni aprobadores de Environment (la API responde 403; el panel deja crear la regla, pero avisa que no se aplica hasta pasar a Team). Los checks avisan en rojo pero no bloquean. Lo que frena un push o un commit directo a `main` por error es local: los hooks `pre-commit` y `pre-push` de `.husky/` y el `permissions.deny` de `.claude/settings.json` para los agentes (guidelines, sección 14.7). No frenan a quien lo haga a propósito. La aprobación de prod es que la persona mergea el PR.

8. [mixto] Secret scanning y push protection (*Settings → Code security*, paso 3.8 del arranque). Si el plan no los ofrece para un repo privado **(verificar)**, queda anotado.

**Chequeo [auto]:** `gh api repos/<org>/<repo> --jq .default_branch` dice `develop`; `gh api repos/<org>/<repo> --jq .security_and_analysis` muestra el estado del secret scanning; `gh api repos/<org>/<repo>/environments --jq '.environments[].name'` lista `dev` y `prod`; `gh api repos/<org>/<repo>/environments/prod/secrets --jq '.secrets[].name'` lista `DATABASE_URL_MIGRATIONS`.

## 5. Cloudflare Workers Builds [manual]

Cada Worker se conecta al repo con la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md). Lo que importa para este circuito:

| Campo | Valor |
|---|---|
| Production branch | `main` |
| Deploy command (producción) | `npx wrangler deploy` |
| Builds de las otras ramas | activados, todas las ramas |
| Preview command (las otras ramas) | `npm run upload:preview` (con pnpm: `pnpm run upload:preview`) |
| Preview URLs | **Enable** |

- El build command de las otras ramas es el mismo que el de producción.
- Workers Builds copia la configuración de las otras ramas a cada Preview nuevo. Si se cambia después, se aplica también a los Previews que ya existen (por la API de Builds, `PATCH /builds/workers/<tag>?patch_existing_previews=true`, con un token de la persona; o a mano en cada Preview).
- Nunca `npx wrangler versions upload` como Preview command: con Worker Previews el build falla con *“The name in your wrangler.jsonc file must match the name of your Worker”*.

**Chequeo [auto]:** después del primer push a `develop`, `https://dev-<worker>.<subdominio>.workers.dev` responde en cada app, y `node scripts/verify-deploy.mjs dev --minutes 10` termina bien (`/health` con `"env":"dev"` y la base `<producto>-dev`).

## 6. Neon y Neon Auth [mixto]

- Dos proyectos, `<producto>-dev` y `<producto>-prod` (guidelines, sección 8.2), con su Hyperdrive cada uno. El Hyperdrive de dev va en `previews`; el de prod, en la raíz.
- Neon Auth de cada proyecto confía solo en los dominios de su entorno: el de dev en `https://dev-<producto>-backoffice.<subdominio>.workers.dev` (y `localhost`), el de prod en el dominio de prod. Igual con `CORS_ORIGINS` de la api.

## 7. Sentry [mixto]

- Workers: `environment: env.APP_ENV`, `release: env.CF_VERSION_METADATA?.id` (cada deploy y cada Preview es un release). Frontends: `environment: VITE_APP_ENV`, `release: VITE_RELEASE`. En local y en los tests no se inicializa.
- La alerta “Todo error nuevo → Linear” filtra `environment:prod`: dev no notifica (guidelines, sección 11.4).
- Un monitor de uptime sobre el `/health` de prod. Si `/health` prueba los otros Workers por service binding (sección 3.10), ese único monitor cubre todas las apps, lo que alcanza con el plan Free.

## 8. Linear [mixto]

- Cada commit nombra su issue: `feat(api): filtro por estado (ABC-123)`.
- Al subir a `develop` el issue pasa a **En revisión** y, con la revisión sin bloqueantes, a **En QA**. Sin PR no hay regla de merge que lo mueva: lo mueve el agente con el MCP de Linear (o la persona). Si una regla de commits de Linear lo hace sola en la rama por defecto **(verificar)**, se configura así.
- El PR `develop → main` lista `Fixes ABC-123` por cada issue (lo escribe `npm run release`). Con la regla por rama destino (merge a `main` → **Hecho**, guidelines, sección 18.2), al mergear quedan en Hecho.

## 9. El día a día

1. Commit en `develop` (los hooks corren lint y typecheck de lo afectado; los tests de lo que tocaste, a mano; con una migración nueva, también los de base) y push. En dev no hay code review por cambio: se revisa todo junto antes del pase a prod. El CI corre la suite completa, con base, en GitHub: no se espera con la sesión frenada, se mira al final y, si falla, se arregla enseguida.
2. Workers Builds publica dev; si hubo migraciones, `migrate` las aplica en dev. Se prueba en `dev-<worker>` y el issue pasa a En QA. El code review se hace todo junto antes del pase a prod (`playbook/team/CODE_REVIEW.md`).
3. Cuando la persona pide pasar a prod: primero los revisores revisan juntos todo lo que entró desde el último tag (`git log -p <último tag>..HEAD`) y lo bloqueante se arregla, y después `npm run release` en `develop`. Abre (o actualiza) el PR `develop → main`. Correrlo dos veces antes de mergear no duplica nada.
4. `release-checks` espera a que dev corra esa versión y valida todo. Con todo en verde, la persona mergea con *Create a merge commit*.
5. `release` migra prod, crea el tag y el Release, y espera a que prod responda sano en la versión nueva. Si queda en rojo, se vuelve atrás (sección 10).

## 10. Volver atrás

1. **Rápido, sin código:** en cada Worker afectado, `npx wrangler deployments list` (desde `apps/<app>`) muestra los deploys; el de la versión buena es el último antes del merge que rompió. `npx wrangler rollback <version-id> -m "vuelta a vX.Y.Z"` lo vuelve a poner. Se verifica con `node scripts/verify-deploy.mjs prod --version X.Y.Z`.
2. **Definitivo:** en `develop`, `git revert` de lo que rompió, `npm run release` (sube el patch) y PR a `main`. Así `main` vuelve a coincidir con lo que corre.
3. **Las migraciones no vuelven atrás** con el rollback del Worker: por eso son siempre compatibles hacia atrás (expand → migrate → contract) y un problema de esquema se arregla hacia adelante.

## 11. Checklist de verificación

El agente marca cada línea en `SETUP_STATUS.md` con cómo lo comprobó.

- [ ] Solo existen `develop` y `main`; `develop` es la rama por defecto; el repo permite solo merge commits (`gh api repos/<org>/<repo> --jq '[.allow_merge_commit, .allow_squash_merge, .allow_rebase_merge]'` dice `[true,false,false]`).
- [ ] Environments `dev` y `prod` con `DATABASE_URL_MIGRATIONS`; `prod` solo acepta `main`.
- [ ] Cada Worker: producción `npx wrangler deploy` en `main`, Preview command `npm run upload:preview` en las otras ramas, Preview URLs activadas.
- [ ] Cada `wrangler.jsonc` tiene `previews` (vacío en los frontends) y `preview_urls: true`.
- [ ] Un push a `develop` deja el CI en verde y `verify-deploy.mjs dev` termina bien: `/health` de dev dice `"env":"dev"` y la base y Auth son de `<producto>-dev`.
- [ ] Una migración de prueba en `develop` la aplica `migrate` en dev.
- [ ] La migración del admin por defecto (`database/migrations/*_admin_por_defecto.sql`, paso 3.4.2 del arranque) llegó a dev con `migrate`: la persona entra al backoffice de dev con el admin y la contraseña inicial, y la app la lleva a cambiarla. Después del primer pase a prod, lo mismo en prod.
- [ ] `npm run release` abre el PR `develop → main` con la versión, el changelog y los `Fixes`; `release-checks`, `solo-desde-develop` y `e2e` corren.
- [ ] Al mergear, `release` termina en verde: hay tag `vX.Y.Z`, Release en GitHub y `/health` de prod dice esa versión.
- [ ] Un error forzado en dev llega a Sentry con `environment:dev` y no crea issue; uno en prod crea el issue en Linear.
- [ ] Los issues del PR quedaron en Hecho en Linear.

## 12. Problemas típicos

| Lo que ves | Causa | Arreglo |
|---|---|---|
| El build de una rama falla con *“The name in your wrangler.jsonc file must match the name of your Worker”* | El Preview command es `wrangler versions upload`, del modelo anterior a Worker Previews | Preview command `npm run upload:preview` (sección 5) |
| `/health` de dev dice `"env":"prod"` o la base de prod | Falta el bloque `previews`, o le falta ese binding o variable | Repetir en `previews` todo lo de la raíz con valores de dev |
| Un Preview viejo no toma el cambio de configuración de builds | La configuración se copia solo a los Previews nuevos | Aplicarla a los existentes (sección 5) |
| Dev no ve un secreto | Los Previews tienen sus propios secretos | `npx wrangler preview secret put <NOMBRE> --name dev` |
| `release-checks` espera 10 minutos y falla con “corre X, no Y” | El deploy a dev de la release no terminó o falló | Mirar el build en Workers Builds; corregir en `develop` y volver a correr `npm run release` |
| `release` no crea el tag (“ya existe”) | Se mergeó a `main` sin `npm run release` | `npm run release` en `develop` y otro PR |
| No puedo entrar con el admin por defecto | Se perdió la contraseña inicial antes del primer ingreso, o falta la migración del admin (el starter no la trae) | Si no existe `database/migrations/*_admin_por_defecto.sql`: la persona corre `npm run db:initial-admin` (paso 3.4.2). Si existe y la contraseña se perdió: la persona corre `npm run db:initial-admin -- --nueva`, que escribe otra migración con un hash nuevo; se commitea y se pushea, y en cada entorno se aplica solo si el admin todavía no cambió la contraseña. Si ya la había cambiado, `--nueva` no la toca: se resetea desde Neon Auth **(verificar)** cómo, en el panel o con su API. Si el login falla con la contraseña correcta, revisar que Neon Auth no haya cambiado sus tablas o el formato del hash (guidelines 5.7, riesgo conocido) |
| `migrate-prod` falla por el secreto | Falta `DATABASE_URL_MIGRATIONS` en el Environment `prod`, o `prod` no acepta `main` | Sección 4, pasos 4 y 5 |
| `npm run release` lista commits que ya estaban en prod | El PR anterior se mergeó con squash o rebase y `main` dejó de compartir historia con `develop` | Solo merge commit en el repo (sección 4, paso 6). `release.mjs` ya cuenta desde la última versión con tag, así que la próxima versión sale bien. Para que el PR `develop → main` no tenga conflictos, una sola vez: comprobar que `git diff origin/main <commit chore(release) de esa versión>` sale vacío y unir main sin cambiar archivos, `git merge -s ours origin/main` en `develop`, y push |
| Todos los builds de Workers Builds fallan con `husky: not found` | El script `prepare` es `husky` y Workers Builds instala desde `apps/<app>`, donde husky no está | `"prepare": "husky \|\| true"` en el `package.json` raíz (guidelines, sección 14.7) |
| Los checks fallan pero el PR se puede mergear igual | Plan Free con repo privado: no hay reglas de rama | Es así; no se mergea en rojo. Para que bloquee: GitHub Team o repo público |
