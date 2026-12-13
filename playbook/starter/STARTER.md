# Starter: el código base de un proyecto nuevo

Este es el monorepo base que se copia en el **paso 3.4 del arranque** (`playbook/setup/ARRANQUE_GUIADO.md`, bloque 3). Sale de un proyecto real que corre en producción, sin nada de ese cliente: los patrones de las guidelines ya armados y probados, con un recurso de ejemplo (**tareas**) que muestra el camino completo de punta a punta.

Se copia tal cual, se renombra con un comando y compila, pasa lint y tests sin red ni base. Lo que depende de cuentas (Cloudflare, Neon, Sentry) queda como placeholder y se completa en los pasos 5 y 6.

## Qué trae

```
.
├─ package.json            → npm workspaces (apps/*, packages/*, database), scripts raíz y db:* (con db:admin-inicial), version 0.0.0
├─ package-lock.json       → lockfile en la raíz (Workers Builds lo necesita para `npm ci`)
├─ turbo.json  .nvmrc  .editorconfig  .gitignore
├─ eslint.config.mjs       → ESLint de todo el monorepo (TS + Vue), sin console.log
├─ .prettierrc.json  .prettierignore
├─ apps/
│  ├─ api/                 → Hono en Workers (`starter-api`)
│  │  ├─ src/index.ts      → Sentry envolviendo la app
│  │  ├─ src/app.ts        → orden de montaje: middleware, /health, control de sesión, base, routers bajo /v1, OpenAPI
│  │  ├─ src/public-routes.ts → lo único público de la API (método + path exactos, con por qué) y lo que responde con el cambio de contraseña pendiente
│  │  ├─ src/routes/       → health.ts, auth.ts, access-control.ts, tareas.ts
│  │  ├─ src/lib/          → env, errors, logger, neon-auth, permissions (catálogo), cors, rate-limit, openapi, neon
│  │  ├─ scripts/          → dev.mjs (wrangler dev contra la base de dev), test-db.mjs (rama efímera de Neon)
│  │  ├─ test/             → vitest en el runtime de Workers, con JWKS y Neon Auth mockeados; rutas-protegidas.test.ts
│  │  └─ wrangler.jsonc    → raíz = prod, `previews` = dev
│  ├─ backoffice/          → Vue 3 + Vite + TS + Tailwind, SPA (`starter-backoffice`)
│  │  └─ src/              → app/ (router con guard de sesión y de cambio de contraseña), lib/ (api, auth, sentry), features/auth (login y cambio de contraseña) y features/tareas
│  └─ site/                → página estática genérica con Vite (`starter-site`), con 404.html
├─ packages/
│  └─ auth-guard/          → la auth de todos los Workers (`@starter/auth-guard`)
│     └─ src/              → session.ts (sessionGuard), jwt.ts (requireAuth con jose), password-change.ts (passwordChangeGuard), permissions.ts (requirePermission)
└─ database/               → la base: Drizzle + pg (`@starter/db`)
   ├─ src/                 → client.ts (connectDb), hono.ts (withDb, `@starter/db/hono`), health.ts (ping), with-user.ts (RLS), schema/, repositories/
   ├─ migrations/          → 0000_inicial (tablas), 0001_datos_y_rls (rol admin, permisos y RLS de tareas) y 0002_user_profiles. Sin admin por defecto: lo agrega cada proyecto
   ├─ scripts/             → admin-inicial.ts (`npm run db:admin-inicial`): la migración del admin por defecto; la corre la persona
   ├─ seeds/               → tareas de ejemplo para dev
   ├─ test/                → migraciones, RLS y admin por defecto contra PGlite (Postgres en memoria, sin red)
   ├─ drizzle.config.ts    → lee DATABASE_URL_MIGRATIONS (CI) o DATABASE_URL_UNPOOLED (local)
   └─ neon.ts              → política de Neon como código (Neon Auth encendido)
```

Lo que **no** trae, porque lo copia el arranque desde otro lado: `AGENTS.md` y `CLAUDE.md` de la raíz (paso 3.3), `.husky/` y `.claude/` (paso 10 y guidelines 14.7), `.github/` y `scripts/` (`release.mjs`, `upload-preview.sh`, `verify-deploy.mjs`; paso 7, `cp -R playbook/setup/plantillas/. ./`). Hasta el paso 7, `npm run release` y `npm run upload:preview` no tienen su script; el resto anda.

### Los patrones, dónde están

| Patrón (guidelines)                                                 | Dónde                                                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Un router por recurso, `/v1`, OpenAPI con zod (3.1, 12)             | `apps/api/src/routes/*.ts`, `src/lib/openapi.ts`                                                                    |
| Errores con clases propias y formato único (3.1, 14.5)              | `apps/api/src/lib/errors.ts`                                                                                        |
| `request_id`, logs JSON, Sentry (11)                                | `src/app.ts` (`requestId()`), `src/lib/logger.ts`, `src/index.ts`                                                   |
| Health check con entorno, versión y proyecto de Neon (3.10)         | `apps/api/src/routes/health.ts`, `src/lib/neon.ts`, `database/src/health.ts`                                        |
| Protección por defecto: sesión y rutas públicas (5.6)               | `packages/auth-guard/src/session.ts`, `apps/api/src/public-routes.ts`, `test/rutas-protegidas.test.ts`              |
| Login con Neon Auth a través de la API, JWT corto (5.2, 5.3)        | `src/routes/auth.ts`, `src/lib/neon-auth.ts`, `packages/auth-guard/src/jwt.ts`                                      |
| Roles y permisos en la base (5.5)                                   | `src/routes/access-control.ts`, `src/lib/permissions.ts` (catálogo), `packages/auth-guard/src/permissions.ts`       |
| Admin por defecto como migración, con contraseña por proyecto (5.7) | `database/scripts/admin-inicial.ts` (`npm run db:admin-inicial`, lo corre la persona), `test/admin-inicial.test.ts` |
| Cambio de contraseña obligatorio en el primer ingreso (5.7)         | `packages/auth-guard/src/password-change.ts`, `PASSWORD_CHANGE_ROUTES`, `user_profiles`, `ChangePasswordPage.vue`   |
| Conexión por request vía Hyperdrive, después de la sesión (14.8)    | `database/src/hono.ts` (`withDb`), `database/src/client.ts`, montaje en `apps/api/src/app.ts`                       |
| RLS con contexto de usuario por transacción (7.1)                   | `database/src/with-user.ts`, `migrations/0001_datos_y_rls.sql`                                                      |
| Front por feature, cliente único, JWT en memoria (4)                | `apps/backoffice/src/`                                                                                              |
| Guard global del router y vuelta al login ante un 401 (5.6)         | `apps/backoffice/src/app/router.ts`, `src/lib/api.ts` (`onSessionExpired`), `src/lib/auth.ts` (`safeRedirect`)      |
| Prod en la raíz del `wrangler.jsonc`, dev en `previews` (8.3)       | `apps/*/wrangler.jsonc`                                                                                             |

## Cómo se copia

Desde la raíz del proyecto nuevo (la que tiene `playbook/`), en el paso 3.4:

```bash
cp -R playbook/starter/. .
rm -f STARTER.md renombrar.mjs           # quedan en playbook/starter; en la raíz sobran
node playbook/starter/renombrar.mjs <scope> <producto>
npm install
```

- `<scope>` es el de los paquetes (`@<scope>/api`) y `<producto>` el prefijo de los Workers y de los proyectos de Neon (`<producto>-api`, `<producto>-prod`). Casi siempre son el mismo: `node playbook/starter/renombrar.mjs acme acme`.
- El script es Node puro (igual en macOS y Linux). Cambia `@starter/` → `@<scope>/`, `starter-<algo>` → `<producto>-<algo>` y el `name` del `package.json` y del `package-lock.json` de la raíz. Con `--dry-run` muestra qué tocaría sin escribir. No toca `playbook/`, `node_modules/` ni `.git/`.
- Si el proyecto ya tenía un `package.json` o un `.gitignore` en la raíz, `cp -R` los pisa: revisá el diff con `git diff` y recuperá lo propio.

## Qué completar después

Los placeholders están entre `<…>` (o dicen `completar`). Ninguno es secreto: los secretos nunca van en estos archivos (guidelines, sección 9). El starter no trae admin por defecto ni contraseña fija: cada proyecto genera la suya (fila de abajo; guidelines, sección 5.7).

| Qué                                                                                         | Dónde                                                                                                                                             | Paso del arranque                        |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `account_id` de Cloudflare (descomentar)                                                    | `apps/*/wrangler.jsonc`                                                                                                                           | 6.0 y 6.2                                |
| `<SUBDOMINIO>` de workers.dev (o el dominio propio)                                         | `apps/api/wrangler.jsonc` (`CORS_ORIGINS`), `apps/backoffice/vite.config.ts` (`API_URLS`), `apps/site/vite.config.js` (`BACKOFFICE_URLS`)         | 6.7                                      |
| `NEON_AUTH_URL` de prod y dev                                                               | `apps/api/wrangler.jsonc` (raíz y `previews`)                                                                                                     | 6.8                                      |
| Proyectos de Neon: `projectId`, `branchId`, `endpointId`                                    | `apps/api/src/lib/neon.ts`                                                                                                                        | 6.8 (los lee `/health` en 6.10)          |
| Ids de Hyperdrive `<ID_HYPERDRIVE_PROD>` y `<ID_HYPERDRIVE_DEV>`                            | `apps/api/wrangler.jsonc`                                                                                                                         | 6.9 (`scripts/neon-hyperdrive.sh`)       |
| DSN de Sentry de la api                                                                     | `apps/api/wrangler.jsonc` (`SENTRY_DSN`, raíz y `previews`)                                                                                       | 5.5                                      |
| DSN de Sentry del backoffice                                                                | `apps/backoffice/src/lib/sentry.ts` (`DSN`)                                                                                                       | 5.5                                      |
| Admin por defecto: migración `*_admin_por_defecto.sql` con el hash de la contraseña inicial | `database/migrations/`, con `npm run db:admin-inicial`. **Lo corre la persona en su terminal**, nunca el agente: la contraseña se ve una sola vez | 3.4.2, antes del primer push a `develop` |

Mientras `lib/neon.ts` diga `completar`, `/health` en prod y dev marca la base y Auth como caídas: no sabe de qué proyecto son. Es a propósito, para que no quede sin completar.

## Cómo verificar

```bash
npm install && npm run build && npm run typecheck && npm run lint && npm test
```

Todo tiene que dar verde sin red ni base: los tests de la api que necesitan base se saltean sin `TEST_DATABASE_URL`, los de `database/` corren contra PGlite (Postgres en memoria) y los del backoffice en jsdom. Con Neon ya configurado (6.8), `npm run test:db -w @<scope>/api` corre también los de base contra una rama efímera.

## El recurso de ejemplo: tareas

`tareas` existe para mostrar el patrón completo de un recurso, de la tabla a la pantalla. Para el primer recurso real del producto, copiá sus piezas y cambiá el nombre:

1. Esquema: `database/src/schema/tareas.ts` (y reexportarlo en `schema/index.ts`). `npm run db:generate`.
2. RLS y datos base: `npm run db:custom -w @<scope>/db -- --name rls_<recurso>`, como `0001_datos_y_rls.sql`.
3. Repository: `database/src/repositories/tareas.ts`, exportado en `src/index.ts`.
4. Permisos `<recurso>:read` y `<recurso>:write`: `apps/api/src/lib/permissions.ts` (y en la migración de datos).
5. Controller: `apps/api/src/routes/tareas.ts`, montado en `src/app.ts`. No declara auth: nace protegido por `sessionGuard` y solo suma `requirePermission` por acción. Si alguna ruta tiene que ser pública, va en `src/public-routes.ts` con su por qué (la revisa Seguridad). Tests: `apps/api/test/tareas.test.ts`; `test/rutas-protegidas.test.ts` ya cubre las rutas nuevas, sin tocarlo.
6. Pantalla: `apps/backoffice/src/features/tareas/`, con sus rutas en `src/app/router.ts`.

Cuando ya no sirva de ejemplo, se borra con una migración nueva (`DROP TABLE tareas`), nunca editando las que ya se aplicaron.
