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
import { tareasRoutes } from './routes/tareas.ts'

// Orden de montaje (guidelines, secciones 5.6 y 14.8). No cambiarlo sin revisar esas secciones:
// 1. requestId, headers de seguridad y CORS (responde el preflight OPTIONS antes del control de sesión), límite de body.
// 2. GET /health, fuera de /v1 y sin sesión.
// 3. sessionGuard en /v1/*: desde acá todo exige sesión salvo PUBLIC_ROUTES (src/public-routes.ts).
// 4. withDb en /v1/*, después del guard: sin sesión no se abre conexión.
// 5. passwordChangeGuard en /v1/*: con la contraseña inicial sin cambiar, 403 salvo PASSWORD_CHANGE_ROUTES (5.7).
// 6. Los routers. No declaran auth: solo suman permisos por acción (`requirePermission`).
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

// Health check en la raíz, fuera de /v1 (guidelines, sección 3.10): sin auth y sin datos sensibles.
app.route('/health', healthRoutes)

// Protección por defecto (guidelines, sección 5.6): un solo control de sesión para toda la API. Sin JWT válido,
// 401 sin llegar al controller. Lo público es la lista corta de src/public-routes.ts.
app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))

// Conexión a la base por request (guidelines, sección 14.8), solo con sesión: las rutas públicas (login, contrato)
// no la usan y no abren conexión. Si una ruta pública llegara a necesitar la base, monta `withDb` en su ruta.
app.use('/v1/*', onlyWithSession(withDb))

// Cambio de contraseña obligatorio (guidelines, sección 5.7), en el mismo punto que la sesión: una cuenta con
// `must_change_password` solo puede usar PASSWORD_CHANGE_ROUTES (ver /me, cambiar la contraseña y salir).
app.use('/v1/*', onlyWithSession(passwordChangeGuard(PASSWORD_CHANGE_ROUTES)))

// Un router (controller) por recurso o dominio, bajo /v1.
const v1 = createRouter()
v1.route('/auth', authRoutes)
v1.route('/access-control', accessControlRoutes)
v1.route('/tareas', tareasRoutes)

// Contrato de la API (guidelines, sección 12): OpenAPI 3.1 generado desde los esquemas zod de cada ruta.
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

// Página de referencia de la API solo fuera de prod (en dev y en local).
v1.get('/docs', async (c, next) => {
  if (c.env.APP_ENV === 'prod') return handleNotFound(c)
  return Scalar<AppEnv>({ url: '/v1/openapi.json', pageTitle: 'API · referencia' })(c, next)
})

app.route('/v1', v1)

export { app }
