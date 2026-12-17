import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { UserProfilesRepository } from '@starter/db'
import { exactRouteSet, routeOf, type ExactRoute } from './session.ts'
import { errorResponse, type AuthEnv } from './types.ts'

/**
 * `true` if the request's user must change their password (`user_profiles.must_change_password`,
 * guidelines, section 5.7), cached in `c.var.mustChangePassword`: a single query per request.
 * Needs the session (`sessionGuard`) and the database (`withDb`) first.
 */
export async function mustChangePassword(context: Context): Promise<boolean> {
  const c = context as Context<AuthEnv>
  const cached = c.get('mustChangePassword')
  if (cached !== undefined) return cached
  const value = await new UserProfilesRepository(c.get('db')).mustChangePassword(c.get('user').id)
  c.set('mustChangePassword', value)
  return value
}

/**
 * Mandatory password change (guidelines, section 5.7, requirement 4): while the user's profile has
 * `must_change_password = true`, every route with a session responds 403 `password_change_required`, except those in
 * `allowedRoutes` (exact method + path, like the public routes). Mounted once per Worker, at the same
 * point as the session guard, after `sessionGuard` and the database connection:
 *
 *   app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
 *   app.use('/v1/*', onlyWithSession(withDb))
 *   app.use('/v1/*', onlyWithSession(passwordChangeGuard(PASSWORD_CHANGE_ROUTES)))
 *
 * Without a session (public routes) it does nothing: there's no profile to check.
 */
export function passwordChangeGuard(allowedRoutes: readonly ExactRoute[]) {
  const allowed = exactRouteSet(allowedRoutes)
  return createMiddleware<AuthEnv>(async (c, next) => {
    if (c.req.method === 'OPTIONS' || !c.get('user') || allowed.has(routeOf(c))) return next()
    if (await mustChangePassword(c)) {
      return errorResponse(c, 403, 'password_change_required', 'Tenés que cambiar la contraseña antes de seguir')
    }
    await next()
  })
}
