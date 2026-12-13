import type { Context, Env, MiddlewareHandler } from 'hono'
import { createMiddleware } from 'hono/factory'
import { requireAuth } from './jwt.ts'
import type { AuthEnv } from './types.ts'

/** `"MÉTODO /path"` exacto, sin comodines ni parámetros. Ej.: `"POST /v1/auth/sign-in/email"`. */
export type ExactRoute = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /${string}`

/** Ruta pública de `sessionGuard`: método + path exactos. */
export type PublicRoute = ExactRoute

/**
 * Valida una lista de rutas exactas y la devuelve como conjunto. Una ruta mal escrita, con comodín o con parámetro
 * hace fallar el arranque: `/v1/auth/*` dejaría pasar `/v1/auth/me`.
 */
export function exactRouteSet(routes: readonly ExactRoute[]): ReadonlySet<string> {
  for (const route of routes) {
    if (!/^(GET|POST|PUT|PATCH|DELETE) \/\S*$/.test(route)) throw new Error(`Ruta mal escrita: "${route}"`)
    if (/[*:{}]/.test(route)) throw new Error(`Ruta con comodín o parámetro: "${route}". Va método y path exactos.`)
  }
  return new Set<string>(routes)
}

/** `"MÉTODO /path"` del request, para comparar con una lista exacta: `HEAD` es `GET` y `/x/` es lo mismo que `/x`. */
export function routeOf(c: Context): string {
  const path = c.req.path.length > 1 ? c.req.path.replace(/\/+$/, '') : c.req.path
  const method = c.req.method === 'HEAD' ? 'GET' : c.req.method
  return `${method} ${path}`
}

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
  const publicas = exactRouteSet(publicRoutes)
  return createMiddleware<AuthEnv>((c, next) => {
    if (c.req.method === 'OPTIONS') return next()
    return publicas.has(routeOf(c)) ? next() : requireAuth(c, next)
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
