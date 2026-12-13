import type { Context, Env, MiddlewareHandler } from 'hono'
import { createMiddleware } from 'hono/factory'
import { requireAuth } from './jwt.ts'
import type { AuthEnv } from './types.ts'

/** `"MÉTODO /path"` exacto, sin comodines ni parámetros. Ej.: `"POST /v1/auth/sign-in/email"`. */
export type PublicRoute = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /${string}`

/**
 * Protección por defecto (guidelines, sección 5.6): exige sesión (JWT válido) en todo lo que cubre, salvo las
 * rutas de `publicRoutes`. Se monta una sola vez por Worker, antes de los routers y de la conexión a la base:
 *
 *   app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
 *
 * - Sin sesión responde 401 con el formato de error estándar, sin llegar al controller.
 * - Una ruta pública es método + path exactos: `/v1/auth/*` público dejaría abierto `/v1/auth/me`.
 * - `OPTIONS` (preflight de CORS) pasa siempre; `HEAD` se trata como `GET`; `/x/` es lo mismo que `/x`.
 */
export function sessionGuard(publicRoutes: readonly PublicRoute[]) {
  for (const route of publicRoutes) {
    if (!/^(GET|POST|PUT|PATCH|DELETE) \/\S*$/.test(route)) throw new Error(`Ruta pública mal escrita: "${route}"`)
    if (/[*:{}]/.test(route)) throw new Error(`Ruta pública con comodín o parámetro: "${route}". Va método y path exactos.`)
  }
  const publicas = new Set<string>(publicRoutes)
  return createMiddleware<AuthEnv>((c, next) => {
    if (c.req.method === 'OPTIONS') return next()
    const path = c.req.path.length > 1 ? c.req.path.replace(/\/+$/, '') : c.req.path
    const method = c.req.method === 'HEAD' ? 'GET' : c.req.method
    return publicas.has(`${method} ${path}`) ? next() : requireAuth(c, next)
  })
}

/**
 * Corre `middleware` solo si el request tiene sesión (pasó por `requireAuth`); si no, sigue de largo.
 * Para lo que no tiene sentido en una ruta pública, como abrir la conexión a la base (guidelines, sección 14.8):
 *
 *   app.use('/v1/*', onlyWithSession(withDb))
 */
export function onlyWithSession<E extends Env>(middleware: MiddlewareHandler<E>): MiddlewareHandler<E> {
  return (c, next) => ((c as Context).get('user') ? middleware(c, next) : next())
}
