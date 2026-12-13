import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { UserProfilesRepository } from '@starter/db'
import { exactRouteSet, routeOf, type ExactRoute } from './session.ts'
import { errorResponse, type AuthEnv } from './types.ts'

/**
 * `true` si el usuario del request tiene que cambiar la contraseña (`user_profiles.must_change_password`,
 * guidelines, sección 5.7), cacheado en `c.var.mustChangePassword`: una sola consulta por request.
 * Necesita sesión (`sessionGuard`) y la base (`withDb`) antes.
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
 * Cambio de contraseña obligatorio (guidelines, sección 5.7, requisito 4): mientras el perfil del usuario tenga
 * `must_change_password = true`, toda ruta con sesión responde 403 `password_change_required`, salvo las de
 * `allowedRoutes` (método + path exactos, como las rutas públicas). Se monta una sola vez por Worker, en el mismo
 * punto que el control de sesión, después de `sessionGuard` y de la conexión a la base:
 *
 *   app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
 *   app.use('/v1/*', onlyWithSession(withDb))
 *   app.use('/v1/*', onlyWithSession(passwordChangeGuard(PASSWORD_CHANGE_ROUTES)))
 *
 * Sin sesión (rutas públicas) no hace nada: no hay perfil que mirar.
 */
export function passwordChangeGuard(allowedRoutes: readonly ExactRoute[]) {
  const permitidas = exactRouteSet(allowedRoutes)
  return createMiddleware<AuthEnv>(async (c, next) => {
    if (c.req.method === 'OPTIONS' || !c.get('user') || permitidas.has(routeOf(c))) return next()
    if (await mustChangePassword(c)) {
      return errorResponse(c, 403, 'password_change_required', 'Tenés que cambiar la contraseña antes de seguir')
    }
    await next()
  })
}
