import { Scalar } from '@scalar/hono-api-reference'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { requestId } from 'hono/request-id'
import { secureHeaders } from 'hono/secure-headers'
import { corsByEnv } from './lib/cors.ts'
import type { AppEnv } from './lib/env.ts'
import { AppError, handleError, handleNotFound } from './lib/errors.ts'
import { BEARER, createRouter } from './lib/openapi.ts'
import { accessControlRoutes } from './routes/access-control.ts'
import { authRoutes } from './routes/auth.ts'
import { healthRoutes } from './routes/health.ts'
import { tareasRoutes } from './routes/tareas.ts'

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

// Un router (controller) por recurso o dominio, bajo /v1. Cada router declara su auth:
// `auth` tiene rutas públicas (login) y el resto exige JWT con `requireAuth`.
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
  info: { title: 'API', version: '1.0.0', description: 'API general. Errores: `{ error: { code, message, details? } }`.' },
  servers: [{ url: `${new URL(c.req.url).origin}/v1` }],
}))

// Página de referencia de la API solo fuera de prod (en dev, detrás de Cloudflare Access).
v1.get('/docs', async (c, next) => {
  if (c.env.APP_ENV === 'prod') return handleNotFound(c)
  return Scalar<AppEnv>({ url: '/v1/openapi.json', pageTitle: 'API · referencia' })(c, next)
})

app.route('/v1', v1)

export { app }
