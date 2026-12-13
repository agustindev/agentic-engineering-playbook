import { cors } from 'hono/cors'
import { createMiddleware } from 'hono/factory'
import type { AppEnv } from './env.ts'

/**
 * CORS con allowlist por entorno (`CORS_ORIGINS`, separados por coma; guidelines, sección 6).
 * Nunca `*`: el login usa cookies (`credentials`). Expone `set-auth-jwt`, el header con el que
 * Neon Auth devuelve el JWT de acceso al pedir la sesión.
 */
export const corsByEnv = createMiddleware<AppEnv>(async (c, next) => {
  const allowed = new Set(
    (c.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  )
  const middleware = cors({
    origin: (origin) => (allowed.has(origin) ? origin : null),
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
    exposeHeaders: ['set-auth-jwt'],
    maxAge: 600,
  })
  return middleware(c, next)
})
