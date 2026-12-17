import { createMiddleware } from 'hono/factory'
import type { AppEnv } from './env.ts'
import { log } from './logger.ts'

/**
 * Rate limit for the public auth routes (guidelines, section 6: stricter on login), with the Workers Rate
 * Limiting binding (`AUTH_RATE_LIMITER`, 10 attempts per minute). The key is the route plus the IP,
 * so a brute-force attempt against login doesn't block password reset requests.
 * Without the binding (shouldn't happen outside tests), it lets the request through and logs it.
 */
export const authRateLimit = createMiddleware<AppEnv>(async (c, next) => {
  const limiter = c.env.AUTH_RATE_LIMITER
  if (!limiter) {
    log.warn('rate_limit_no_binding', { path: c.req.path, request_id: c.get('requestId') })
    return next()
  }
  const ip = c.req.header('cf-connecting-ip') ?? 'no-ip'
  const { success } = await limiter.limit({ key: `${c.req.path}:${ip}` })
  if (!success) {
    return c.json({ error: { code: 'rate_limited' as const, message: 'Demasiados intentos. Probá de nuevo en un minuto.' } }, 429)
  }
  await next()
})
