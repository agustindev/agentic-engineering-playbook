import { Scalar } from '@scalar/hono-api-reference'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { onlyWithSession, passwordChangeGuard, sessionGuard } from '@starter/auth-guard'
import { withDb } from '@starter/db/hono'
import { corsByEnv } from './lib/cors.ts'
import type { AppEnv } from './lib/env.ts'
import { AppError, handleError, handleNotFound } from './lib/errors.ts'
import { BEARER, createRouter } from './lib/openapi.ts'
import { PASSWORD_CHANGE_ROUTES, PUBLIC_ROUTES } from './public-routes.ts'
import { accessControlRoutes } from './routes/access-control.ts'
import { authRoutes } from './routes/auth.ts'
import { healthRoutes } from './routes/health.ts'
import { tasksRoutes } from './routes/tasks.ts'

// Mount order (guidelines, sections 5.6 and 14.8). Don't change it without reviewing those sections:
// 1. requestId, security headers and CORS (answers the OPTIONS preflight before the session guard), body limit.
// 2. GET /health, outside /v1 and without a session.
// 3. sessionGuard on /v1/*: from here on everything requires a session except PUBLIC_ROUTES (src/public-routes.ts).
// 4. withDb on /v1/*, after the guard: no session, no connection.
// 5. passwordChangeGuard on /v1/*: with the initial password unchanged, 403 except PASSWORD_CHANGE_ROUTES (5.7).
// 6. The routers. They don't declare auth: they only add per-action permissions (`requirePermission`).
const app = new Hono<AppEnv>()

app.use('*', requestId(), secureHeaders(), corsByEnv)
app.use(
  '*',
  bodyLimit({
    maxSize: 100 * 1024,
    onError: () => {
      throw new AppError(413, 'payload_too_large', 'El cuerpo del request es demasiado grande')
    },
  }),
)
app.onError(handleError)
app.notFound(handleNotFound)

// Health check at the root, outside /v1 (guidelines, section 3.10): no auth and no sensitive data.
app.route('/health', healthRoutes)

// Protection by default (guidelines, section 5.6): a single session guard for the whole API. Without a valid JWT,
// 401 without reaching the controller. What's public is the short list in src/public-routes.ts.
app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))

// Database connection per request (guidelines, section 14.8), only with a session: public routes (login, contract)
// don't use it and don't open a connection. If a public route ever needs the database, mount `withDb` on that route.
app.use('/v1/*', onlyWithSession(withDb))

// Mandatory password change (guidelines, section 5.7), at the same point as the session: an account with
// `must_change_password` can only use PASSWORD_CHANGE_ROUTES (see /me, change the password and sign out).
app.use('/v1/*', onlyWithSession(passwordChangeGuard(PASSWORD_CHANGE_ROUTES)))

// One router (controller) per resource or domain, under /v1.
const v1 = createRouter()
v1.route('/auth', authRoutes)
v1.route('/access-control', accessControlRoutes)
v1.route('/tasks', tasksRoutes)

// API contract (guidelines, section 12): OpenAPI 3.1 generated from each route's zod schemas.
v1.openAPIRegistry.registerComponent('securitySchemes', BEARER, {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'JWT de acceso de Neon Auth (15 min), de `GET /v1/auth/token`.',
})
v1.doc31('/openapi.json', (c) => ({
  openapi: '3.1.0',
  info: {
    title: 'API',
    version: '1.0.0',
    description:
      'API general. Errores: `{ error: { code, message, details? } }`. Toda ruta con Bearer responde 403 ' +
      '`password_change_required` mientras la cuenta tenga que cambiar la contraseña (`mustChangePassword` en ' +
      '`GET /auth/me`), salvo `GET /auth/me`, `POST /auth/password/change` y `POST /auth/sign-out`.',
  },
  servers: [{ url: `${new URL(c.req.url).origin}/v1` }],
}))

// API reference page only outside prod (in dev and locally).
v1.get('/docs', async (c, next) => {
  if (c.env.APP_ENV === 'prod') return handleNotFound(c)
  return Scalar<AppEnv>({ url: '/v1/openapi.json', pageTitle: 'API · referencia' })(c, next)
})

app.route('/v1', v1)

export { app }
