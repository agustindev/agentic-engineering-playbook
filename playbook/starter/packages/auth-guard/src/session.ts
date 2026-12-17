import type { Context, Env, MiddlewareHandler } from 'hono'
import { createMiddleware } from 'hono/factory'
import { requireAuth } from './jwt.ts'
import type { AuthEnv } from './types.ts'

/** Exact `"METHOD /path"`, with no wildcards or parameters. E.g. `"POST /v1/auth/sign-in/email"`. */
export type ExactRoute = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /${string}`

/** A `sessionGuard` public route: exact method + path. */
export type PublicRoute = ExactRoute

/**
 * Validates a list of exact routes and returns it as a set. A malformed route, or one with a wildcard or parameter,
 * fails at startup: `/v1/auth/*` would let `/v1/auth/me` through.
 */
export function exactRouteSet(routes: readonly ExactRoute[]): ReadonlySet<string> {
  for (const route of routes) {
    if (!/^(GET|POST|PUT|PATCH|DELETE) \/\S*$/.test(route)) throw new Error(`Ruta mal escrita: "${route}"`)
    if (/[*:{}]/.test(route)) throw new Error(`Ruta con comodín o parámetro: "${route}". Va método y path exactos.`)
  }
  return new Set<string>(routes)
}

/** The request's `"METHOD /path"`, to compare against an exact list: `HEAD` is `GET` and `/x/` is the same as `/x`. */
export function routeOf(c: Context): string {
  const path = c.req.path.length > 1 ? c.req.path.replace(/\/+$/, '') : c.req.path
  const method = c.req.method === 'HEAD' ? 'GET' : c.req.method
  return `${method} ${path}`
}

/**
 * Protection by default (guidelines, section 5.6): requires a session (valid JWT) on everything it covers, except the
 * routes in `publicRoutes`. Mounted once per Worker, before the routers and the database connection:
 *
 *   app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
 *
 * - Without a session it responds 401 in the standard error format, without reaching the controller.
 * - A public route is exact method + path: a public `/v1/auth/*` would leave `/v1/auth/me` open.
 * - `OPTIONS` (CORS preflight) always passes; `HEAD` is treated as `GET`; `/x/` is the same as `/x`.
 */
export function sessionGuard(publicRoutes: readonly PublicRoute[]) {
  const publicSet = exactRouteSet(publicRoutes)
  return createMiddleware<AuthEnv>((c, next) => {
    if (c.req.method === 'OPTIONS') return next()
    return publicSet.has(routeOf(c)) ? next() : requireAuth(c, next)
  })
}

/**
 * Runs `middleware` only if the request has a session (went through `requireAuth`); otherwise moves on.
 * For things that make no sense on a public route, like opening the database connection (guidelines, section 14.8):
 *
 *   app.use('/v1/*', onlyWithSession(withDb))
 */
export function onlyWithSession<E extends Env>(middleware: MiddlewareHandler<E>): MiddlewareHandler<E> {
  return (c, next) => ((c as Context).get('user') ? middleware(c, next) : next())
}
