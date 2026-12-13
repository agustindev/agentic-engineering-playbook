import { createMiddleware } from 'hono/factory'
import type { AppEnv } from './env.ts'
import { log } from './logger.ts'

/**
 * Rate limit de las rutas públicas de auth (guidelines, sección 6: más estricto en login), con el binding
 * de Rate Limiting de Workers (`AUTH_RATE_LIMITER`, 10 intentos por minuto). La clave es la ruta más la IP,
 * así un intento de fuerza bruta contra el login no bloquea el pedido de reseteo de contraseña.
 * Sin binding (no debería pasar fuera de tests), deja pasar y lo loguea.
 */
export const authRateLimit = createMiddleware<AppEnv>(async (c, next) => {
  const limiter = c.env.AUTH_RATE_LIMITER
  if (!limiter) {
    log.warn('rate_limit_sin_binding', { path: c.req.path, request_id: c.get('requestId') })
    return next()
  }
  const ip = c.req.header('cf-connecting-ip') ?? 'sin-ip'
  const { success } = await limiter.limit({ key: `${c.req.path}:${ip}` })
  if (!success) {
    return c.json({ error: { code: 'rate_limited' as const, message: 'Demasiados intentos. Probá de nuevo en un minuto.' } }, 429)
  }
  await next()
})
