# apps/api: AGENTS.md

API general del producto: un Worker con Hono (`starter-api`), un router por recurso (guidelines, secciones 3.1 y 14.2).

- `src/app.ts` arma la app: middleware (`requestId`, `secureHeaders`, CORS por entorno, límite de body), errores y un router por recurso bajo `/v1`. `src/index.ts` la envuelve con Sentry.
- `src/routes/<recurso>.ts` es el controller: rutas con `createRoute` y esquemas zod (validan y generan el OpenAPI de `GET /v1/openapi.json`). `tareas.ts` es el ejemplo completo de un recurso con JWT, permisos y RLS.
- `src/lib/`: `env.ts` (bindings tipados), `errors.ts` (clases de error y `handleError`), `logger.ts` (logs JSON), `auth.ts` (JWT de Neon Auth), `permissions.ts` (catálogo y `requirePermission`), `db.ts` (`withDb`), `neon.ts` (proyectos de Neon que lee `/health`).
- `GET /health` va en la raíz, sin auth: entorno, versión y el estado de base, Neon Auth, site y backoffice.
- La base se usa solo a través de `@starter/db` (repositories y `withUser`): acá no se escribe SQL.
- Todo error sale como `{ error: { code, message, details? } }`. Lo ajeno al usuario da 404, nunca 403.
- Un binding o variable nuevo va en la raíz del `wrangler.jsonc` (prod) **y** en `previews` (dev), y en `src/lib/env.ts`.

Comandos: `npm run dev:api` (raíz), `npm test -w @starter/api` (sin base: los tests de base se saltean), `npm run test:db -w @starter/api` (rama efímera de Neon), `npm run build -w @starter/api` (`wrangler deploy --dry-run`).
