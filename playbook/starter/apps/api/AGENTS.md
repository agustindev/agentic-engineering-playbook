# apps/api: AGENTS.md

API general del producto: un Worker con Hono (`starter-api`), un router por recurso (guidelines, secciones 3.1 y 14.2).

- `src/app.ts` arma la app en este orden (guidelines, 5.6 y 14.8): `requestId`, `secureHeaders`, CORS por entorno y límite de body → `GET /health` → `sessionGuard(PUBLIC_ROUTES)` en `/v1/*` → `withDb` en `/v1/*` (solo con sesión) → un router por recurso bajo `/v1`. `src/index.ts` la envuelve con Sentry.
- **Protección por defecto:** toda ruta de `/v1` exige JWT, también una nueva. Lo público es la lista de `src/public-routes.ts` (método + path exactos, con por qué); sumar una entrada la revisa Seguridad. `test/rutas-protegidas.test.ts` recorre todas las rutas registradas y falla si alguna no pública responde sin token.
- `src/routes/<recurso>.ts` es el controller: rutas con `createRoute` y esquemas zod (validan y generan el OpenAPI de `GET /v1/openapi.json`). **No declara auth ni abre la base**: solo suma `requirePermission` por acción y `security: bearerSecurity` en el OpenAPI. `tareas.ts` es el ejemplo completo de un recurso con permisos y RLS.
- La auth es de `@starter/auth-guard` (`sessionGuard`, `requireAuth`, `requirePermission`, `getUserAccess`) y la conexión, de `@starter/db/hono` (`withDb`): una sola implementación para todos los Workers.
- `src/lib/`: `env.ts` (bindings tipados), `errors.ts` (clases de error y `handleError`), `logger.ts` (logs JSON), `permissions.ts` (catálogo de permisos de esta API), `neon-auth.ts` (reenvío a Neon Auth), `neon.ts` (proyectos de Neon que lee `/health`).
- `GET /health` va en la raíz, sin auth: entorno, versión y el estado de base, Neon Auth, site y backoffice.
- La base se usa solo a través de `@starter/db` (repositories y `withUser`): acá no se escribe SQL.
- Todo error sale como `{ error: { code, message, details? } }`. Lo ajeno al usuario da 404, nunca 403.
- Un binding o variable nuevo va en la raíz del `wrangler.jsonc` (prod) **y** en `previews` (dev), y en `src/lib/env.ts`.

Comandos: `npm run dev:api` (raíz), `npm test -w @starter/api` (sin base: los tests de base se saltean), `npm run test:db -w @starter/api` (rama efímera de Neon), `npm run build -w @starter/api` (`wrangler deploy --dry-run`).
