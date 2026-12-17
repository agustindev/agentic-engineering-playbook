import { cors } from 'hono/cors'
import { createMiddleware } from 'hono/factory'
import type { AppEnv } from './env.ts'

/**
 * CORS with a per-environment allowlist (`CORS_ORIGINS`, comma-separated; guidelines, section 6).
 * Never `*`: login uses cookies (`credentials`). Exposes `set-auth-jwt`, the header in which
 * Neon Auth returns the access JWT when the session is requested.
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
