# packages/auth-guard: AGENTS.md

Auth compartida en runtime por todos los Workers (guidelines, 5.6 "Dónde vive el código"): nunca una copia por app.

- `src/session.ts`: `sessionGuard(publicRoutes)`, el único punto de control de sesión. Se monta una vez por Worker con `app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))`, antes de `withDb` y de los routers. `OPTIONS` pasa; sin sesión, 401 `{ error: { code: 'unauthorized', message } }`. Una ruta pública con `*`, `:param` o `{param}` hace fallar el arranque.
- `src/jwt.ts`: `requireAuth` y `verifyAccessToken` con `jose`. Todo sale de `NEON_AUTH_URL` (JWKS, `iss`, `aud`); el JWKS se crea una vez por URL a nivel de módulo.
- `src/permissions.ts`: `requirePermission`, `getUserAccess` (cacheado en `c.var.access`) y el comodín `*`. El catálogo de permisos es de cada API (`apps/api/src/lib/permissions.ts`), no de este paquete. No hay admins por variable: el comodín sale del rol `admin` en la base (guidelines 5.5 y 5.7).
- `src/password-change.ts`: `passwordChangeGuard(rutas)` y `mustChangePassword(c)` (cacheado en `c.var.mustChangePassword`), guidelines 5.7. Se monta una vez por Worker después de `withDb`: `app.use('/v1/*', onlyWithSession(passwordChangeGuard(PASSWORD_CHANGE_ROUTES)))`. La lista es método + path exactos, validada como las rutas públicas (`exactRouteSet` en `src/session.ts`).
- Los middlewares responden el error en el formato único directamente (no tiran), así no dependen del `onError` de cada app.
- La lista de rutas públicas, la de rutas permitidas con el cambio de contraseña pendiente y sus tests viven en cada Worker (`apps/api/src/public-routes.ts`, `apps/api/test/rutas-protegidas.test.ts`).

Comandos: `npm test -w @starter/auth-guard`, `npm run typecheck -w @starter/auth-guard`.
