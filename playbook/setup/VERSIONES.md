# Versiones y vuelta atrás: cada pase a prod es una versión con tag

Esta guía arma, de punta a punta, las versiones de un proyecto del playbook: `pnpm release`, el job `release-checks` que valida todo en el PR a `main`, el workflow `release` que migra prod, crea el tag y el Release de GitHub y verifica prod, la versión en `GET /health` y cómo volver prod a una versión anterior.

Las reglas están en las guidelines, sección 8.7. Los workflows completos y `turbo.json`, en la 8.5; el health check, en la 3.10; los tests de base, en la 10; los Conventional Commits, en la 14.6. Acá está el armado, con el porqué de cada decisión.

El flujo salió de un proyecto real (monorepo con npm). La plantilla del script lo adapta al flujo del playbook, con PR también a `develop`, y se probó contra un repo local con un `gh` simulado: versión inicial, patch, minor, major, cambios después de la versión y el `--check` sobre la ref de merge de un PR. `esperar-version.sh` se probó contra un servidor local. El primer pase a prod con PRs reales es la prueba de verdad **(verificar)**.

## 0. El mapa

```
develop ──► pnpm release ──► PR release/vX.Y.Z → develop ──► merge (squash) ──► deploy a dev
        ──► pnpm release --pr ──► PR develop → main
            ──► release-checks: versión, todo el monorepo (con base del CI), db:check, audit, dev sano en vX.Y.Z
            ──► merge (merge commit)
main    ──► Workers Builds: deploy de todos los Workers (en paralelo)
        ──► workflow release: migrate-prod ──► tag vX.Y.Z + Release ──► verify-prod (/health de prod en vX.Y.Z)
```

| Pieza | Dónde | Qué hace |
|---|---|---|
| `tools/release.mjs` | copia de [`plantillas/release.mjs`](plantillas/release.mjs) | Calcula la versión, escribe `package.json` y `CHANGELOG.md`, abre los PRs, valida (`--check`) e imprime las notas (`--notes`) |
| `"release": "node tools/release.mjs"` | `package.json` de la raíz | `pnpm release` y `pnpm release --pr` |
| `tools/esperar-version.sh` | copia de [`plantillas/esperar-version.sh`](plantillas/esperar-version.sh) | Espera a que un entorno esté sano en la versión del `package.json` |
| Job `release-checks` | `.github/workflows/ci.yml` (guidelines 8.5) | En el PR a `main`: la versión, todo el monorepo, `db:check`, audit y dev sano en esa versión |
| `passThroughEnv` | `turbo.json` (guidelines 8.5) | Que `TEST_DATABASE_URL` llegue a los tests |
| `release.yml` | `.github/workflows/` (guidelines 8.5) | En push a `main`: `migrate-prod` → `release` (tag y Release) → `verify-prod` |
| `migrate.yml` | `.github/workflows/` (guidelines 8.5) | Solo dev en push a `develop`, y a mano (`workflow_dispatch`); ya no migra prod |
| `version_metadata` | `wrangler.jsonc` de la api | El id de la versión del Worker, para `/health` y `wrangler rollback` |
| `version` en `/health` | `apps/api/src/routes/health.ts` | Qué versión corre en cada entorno |

## 1. Por qué la versión viaja en el PR

Hay dos formas de numerar un pase a prod:

1. Calcular la versión **después** del merge, en un workflow de `main`. El deploy de Workers Builds corre al mismo tiempo y no la conoce: `/health` no la puede mostrar y el tag queda sobre un commit que no dice su versión.
2. Que el PR `develop → main` **ya traiga** la versión, escrita en `develop` antes de abrirlo. El build de prod la incluye y al mergear solo falta crear el tag.

El playbook usa la 2. Como `develop` está protegida (PR obligatorio), la versión entra a `develop` con su propio PR, `chore(release): vX.Y.Z`, y recién después se abre el PR a `main`.

## 2. Instalar

1. Copiá [`plantillas/release.mjs`](plantillas/release.mjs) a `tools/release.mjs`. Funciona con pnpm y con npm: con npm también actualiza `package-lock.json`. Necesita `git` y `gh` con login.
2. En el `package.json` de la raíz, el script `"release": "node tools/release.mjs"`. El campo `"version"` no hace falta: lo escribe la primera versión (`1.0.0`). La raíz es `"private": true`: la versión es del producto, no se publica en npm.
3. Copiá [`plantillas/esperar-version.sh`](plantillas/esperar-version.sh) a `tools/esperar-version.sh` y commitealo **ejecutable** (`chmod +x`; si ya estaba commiteado, `git update-index --chmod=+x`).
4. De la sección 8.5 de las guidelines: el job `release-checks` en `ci.yml`, el workflow `release.yml` (tres jobs) y el `migrate.yml` nuevo, que ya no migra prod en push a `main` (si quedara, prod se migraría dos veces y sin orden). `release-checks` y `release` hacen `checkout` con `fetch-depth: 0`: sin los tags y la historia de `main`, el script no sabe cuál es la última versión.
5. En `turbo.json`, `"passThroughEnv": ["TEST_DATABASE_URL", "TEST_DATABASE_BRANCH"]` en la tarea `test`. Turborepo 2 corre en modo estricto: sin esto, la URL de la base no llega a los tests y los de base se saltean sin fallar.
6. Los tests de base tienen que poder correr contra un Postgres vacío: el `globalSetup` de Vitest aplica todas las migraciones desde cero (guidelines, sección 10). En `release-checks` la base es un service `postgres:18` del propio CI, sin secretos de Neon.
7. En GitHub:
   - `release-checks` como **check obligatorio** en la protección de `main`.
   - Variables del repo (*Settings → Secrets and variables → Actions → Variables*, no secretos): `DEV_API_URL` y `PROD_API_URL` (la URL de la api, sin `/health`) y `DEV_APP_URLS` y `PROD_APP_URLS` (los frontends, separados por espacios).
   - El secreto `DATABASE_URL_MIGRATIONS` en el Environment `prod` (y en `dev`), con aprobación requerida en `prod`: el job `migrate-prod` la pide en cada pase.
   - *Settings → General → Pull Requests*: **merge commits habilitados** (para el PR `develop → main`) y squash (para el resto).
   - El workflow `release` escribe tags con el `GITHUB_TOKEN` (`permissions: contents: write`). Si la organización deja el token de Actions en solo lectura, el permiso del workflow alcanza; si una regla protege los tags `v*`, tiene que dejar crearlos a GitHub Actions.
8. En Workers Builds, el `package.json` de la raíz tiene que estar en las **rutas a vigilar** de cada Worker (ya lo está si se siguió la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)). Así el commit de la versión redespliega todos los Workers y cada uno tiene un deploy por versión.

## 3. La versión en `/health`

El binding `version_metadata` en la raíz del `wrangler.jsonc` de la api **y** en cada entorno, porque los bindings no se heredan:

```jsonc
// apps/api/wrangler.jsonc (lo relevante)
{
  "version_metadata": { "binding": "CF_VERSION_METADATA" },
  "env": {
    "preview": { "name": "<app>-api", "version_metadata": { "binding": "CF_VERSION_METADATA" } /* …y sus bindings de dev */ },
    "dev":     { "name": "<app>-api-dev", "version_metadata": { "binding": "CF_VERSION_METADATA" } /* … */ }
  }
}
```

```ts
// apps/api/src/lib/env.ts
export type Bindings = {
  // …
  /** Versión del Worker en Cloudflare: el id es el que usa `wrangler rollback`. */
  CF_VERSION_METADATA?: WorkerVersionMetadata;
};
```

En el health check de [`BASE_DE_DATOS.md`](BASE_DE_DATOS.md), sección 6, se suma la versión del producto, leída del `package.json` de la raíz (Wrangler lo empaqueta en el build):

```ts
// apps/api/src/routes/health.ts (lo que cambia)
// Versión del producto: la escribe `pnpm release` en el package.json de la raíz (guidelines, sección 8.7).
import rootPackage from "../../../../package.json" with { type: "json" };

const APP_VERSION = (rootPackage as { version?: string }).version ?? null;

// …dentro del handler, después de los checks:
const meta = c.env.CF_VERSION_METADATA;
const version = { app: APP_VERSION, id: meta?.id ?? null, tag: meta?.tag || null, created: meta?.timestamp || null };
return c.json({ ok, env: c.env.APP_ENV ?? "local", version, checks: { db } }, ok ? 200 : 503);
```

- El `tsconfig.json` de la api necesita `"resolveJsonModule": true` para importar el JSON.
- `version` no lleva datos sensibles: una versión y el id del deploy. `/health` sigue sin auth.
- En local y en los tests, `CF_VERSION_METADATA` no existe: `id`, `tag` y `created` salen `null`. El test de `/health` comprueba que `version.app` esté, y con el binding simulado, que `id` lo devuelva.

Respuesta en prod:

```json
200  {"ok":true,"env":"prod","version":{"app":"1.4.0","id":"<id de la versión del Worker>","tag":null,"created":"2026-12-13T01:00:00Z"},"checks":{"db":{"ok":true,"ms":12}}}
```

## 4. Sacar una versión

1. En `develop`, al día (`git switch develop && git pull`):

   ```bash
   pnpm release
   ```

   Mira los commits de `develop` que no están en `main` y calcula la versión: `!` o `BREAKING CHANGE` → major, algún `feat` → minor, si no → patch. Crea la rama `release/vX.Y.Z`, escribe `package.json` y `CHANGELOG.md` (secciones *Nuevo*, *Arreglos* y *Otros cambios*), commitea `chore(release): vX.Y.Z`, sube la rama y abre el PR a `develop`.
2. Checks en verde y merge del PR, **con squash y el mismo título**: el script reconoce la versión por el asunto `chore(release): vX.Y.Z`.
3. De nuevo en `develop`, al día:

   ```bash
   pnpm release --pr
   ```

   Valida la versión como el CI y abre (o actualiza) el PR `develop → main` con el changelog de la versión.
4. `release-checks` corre en el PR: la versión, lint, typecheck, tests (con base) y build de todo el monorepo, `db:check`, audit, y espera hasta 10 minutos a que dev esté sano en `vX.Y.Z` (el merge del paso 2 ya disparó el deploy a dev).
5. El PR pasa por la aprobación humana de siempre. Merge **con merge commit**. Cloudflare despliega en paralelo y el workflow `release`:
   1. `migrate-prod`: aprobación del Environment `prod` y migraciones de prod (sin pendientes no hace nada);
   2. `release`: tag `vX.Y.Z` y su Release;
   3. `verify-prod`: espera hasta 15 minutos a que `/health` de prod dé `ok` con `"app":"X.Y.Z"` y los frontends de prod `200`. Si queda en rojo, prod no está sano en la versión nueva: se mira el deploy de Workers Builds y, si hace falta, se vuelve atrás (sección 5).

Si entre el paso 2 y el 5 entra otro PR a `develop`, `release-checks` falla (“hay cambios en develop después de vX.Y.Z”). Se corre `pnpm release` de nuevo: recalcula la versión desde el último tag, reemplaza su sección del changelog y abre otro PR de versión.

## 5. Volver prod a una versión anterior

**Rápido, sin código** (minutos, lo decide una persona):

```bash
# Por cada Worker afectado: los deploys con su fecha y el id de su versión.
npx wrangler deployments list --name <worker>
# El de la versión buena es el primero después del merge de su PR develop → main (la fecha está en su Release).
npx wrangler rollback <version-id> --name <worker> -m "vuelta a vX.Y.Z"
```

Se verifica con `GET /health`: `version.app` dice la versión buena. Con varios Workers, se vuelven todos los que cambiaron en la versión mala (la api y los frontends que usan su contrato nuevo), para no dejar un front nuevo contra una api vieja.

**Definitivo** (el mismo día): una rama desde `develop` con el `git revert` de los commits que rompieron (o el arreglo), PR a `develop` y una versión nueva (`pnpm release`, sube el patch, y `pnpm release --pr`). Así `main` vuelve a coincidir con lo que corre y el próximo deploy no trae de vuelta el error. Hasta ese merge, nada nuevo pasa a prod: el próximo pase redesplegaría la versión mala.

**La base no vuelve atrás.** El rollback cambia el código del Worker, no las migraciones:

- Como toda migración es compatible hacia atrás (guidelines 8.2, expand → migrate → contract), el código de la versión anterior anda con el esquema nuevo. Por eso el rollback del Worker es seguro.
- Si la versión mala ya hizo un *contract* (borró una columna o una tabla), no se vuelve a una versión anterior a ese cambio: se arregla hacia adelante con una migración nueva. Para datos perdidos, el point-in-time restore de Neon (runbook de la sección 8.6).

El rollback queda registrado en el issue del incidente en Linear: de qué versión se salió, a cuál se volvió y el id de deploy de cada Worker.

## 6. Checklist de verificación

- [ ] `tools/release.mjs` existe y `node tools/release.mjs --check` corre (en un repo sin tags dice qué falta). `tools/esperar-version.sh` existe y es ejecutable.
- [ ] El `package.json` de la raíz tiene el script `release`; `turbo.json` tiene `passThroughEnv` en `test`.
- [ ] `ci.yml` tiene el job `release-checks` y es check obligatorio en `main`; `release.yml` tiene `migrate-prod`, `release` y `verify-prod`; `migrate.yml` ya no corre en push a `main`.
- [ ] Las variables `DEV_API_URL`, `DEV_APP_URLS`, `PROD_API_URL` y `PROD_APP_URLS` están cargadas.
- [ ] En el log de `release-checks`, los tests de base corrieron (no dicen “se saltean”).
- [ ] El repo permite merge commits y squash.
- [ ] El primer pase a prod dejó el tag `v1.0.0`, su Release y `CHANGELOG.md`.
- [ ] `GET /health` de prod muestra `version.app` y `version.id`; el de dev también.
- [ ] `npx wrangler deployments list --name <app>-api` muestra un deploy por cada versión.

## 7. Trampas

| Síntoma | Causa | Arreglo |
|---|---|---|
| La versión siguiente trae en el changelog cambios que ya estaban en prod | El PR `develop → main` se mergeó con squash: `main` y `develop` se separaron | Merge commit siempre en ese PR. Si ya pasó, se corrige a mano esa sección (y el número, si subió de más) en el PR de la versión siguiente; después de un pase con merge commit, las ramas vuelven a quedar juntas |
| `release-checks` falla con “no es mayor que la última” | Se abrió el PR a `main` sin `pnpm release` | `pnpm release` en `develop` |
| `release-checks` falla con “hay cambios en develop después de vX.Y.Z” | Entró un PR a `develop` después de la versión | `pnpm release` de nuevo |
| `release-checks` o `release` no encuentran el último tag | `checkout` sin `fetch-depth: 0` | `with: { fetch-depth: 0 }` |
| `release-checks` espera 10 minutos y falla en “dev sano” | Dev no se redesplegó con la versión, o está caído | Revisar el deploy de `develop` en Workers Builds y `/health` de dev; volver a correr el job |
| Los tests de base no corren en `release-checks` y el job pasa igual | `TEST_DATABASE_URL` no está en `passThroughEnv` de `turbo.json` | Agregarla (sección 2, paso 5) |
| Las migraciones fallan contra el Postgres del CI | Una migración depende de algo que en Neon ya existe (un rol, una extensión, el esquema de Neon Auth) | Que el `globalSetup` lo cree antes de migrar, o que la migración lo cree si falta **(verificar)** |
| `tools/esperar-version.sh: Permission denied` | Se commiteó sin permiso de ejecución | `git update-index --chmod=+x tools/esperar-version.sh` |
| Prod se migró dos veces en un pase | Quedó el `push` a `main` en `migrate.yml` | Sacarlo: prod se migra solo desde `release.yml` |
| El workflow `release` avisa que el tag ya existe | Se mergeó a `main` algo sin versión nueva | No se crea nada. La próxima versión lo incluye; revisar por qué `release-checks` no lo frenó (¿no es obligatorio?) |
| `verify-prod` queda en rojo | Prod no respondió `ok` con la versión nueva en 15 minutos: falló el deploy, una migración o una dependencia | Mirar Workers Builds y `/health` de prod; si prod está roto, vuelta atrás (sección 5) |
| `pnpm release` dice que la rama `release/vX.Y.Z` ya existe | Quedó de un intento anterior | Borrarla (local y en origin) y volver a correr |
| `/health` muestra la versión vieja en un Worker | Ese Worker no se redesplegó: el `package.json` de la raíz no está en sus rutas a vigilar | Sumarlo en Workers Builds (sección 2, paso 8) |
| `/health` da `id: null` en prod | Falta `version_metadata` en la raíz del `wrangler.jsonc` (o en `env.preview` para las previews) | Agregarlo en cada entorno: los bindings no se heredan |
