import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { AccessControlRepository } from '@starter/db'
import { errorResponse, type AuthEnv, type UserAccess } from './types.ts'

/** Permiso comodín: quien lo tiene puede todo. Lo tiene el rol de sistema `admin`. */
export const WILDCARD_PERMISSION = '*'

/** `true` si la lista de permisos incluye `required` (o el comodín). */
export function hasPermission(granted: readonly string[], required: string): boolean {
  return granted.includes(WILDCARD_PERMISSION) || granted.includes(required)
}

/**
 * Roles y permisos efectivos del usuario del request (guidelines, sección 5.5), cacheados en `c.var.access`:
 * una sola consulta por request. Necesita sesión (`sessionGuard`) y la base (`withDb`) antes.
 * Los ids de `BOOTSTRAP_ADMIN_USER_IDS` reciben el comodín (primer admin).
 */
export async function getUserAccess(context: Context): Promise<UserAccess> {
  const c = context as Context<AuthEnv>
  const cached = c.get('access')
  if (cached) return cached
  const user = c.get('user')
  const access = await new AccessControlRepository(c.get('db')).getUserAccess(user.id)
  if (bootstrapAdminIds(c.env.BOOTSTRAP_ADMIN_USER_IDS).has(user.id) && !access.permissions.includes(WILDCARD_PERMISSION)) {
    access.permissions = [WILDCARD_PERMISSION, ...access.permissions]
  }
  c.set('access', access)
  return access
}

/**
 * Exige todos los permisos indicados (`<recurso>:<acción>`); si falta alguno, 403. Es lo único de auth que
 * declara un controller: la sesión ya la exige `sessionGuard` (guidelines, sección 5.6).
 */
export const requirePermission = (...required: string[]) =>
  createMiddleware<AuthEnv>(async (c, next) => {
    const { permissions } = await getUserAccess(c)
    if (!required.every((p) => hasPermission(permissions, p))) {
      return errorResponse(c, 403, 'forbidden', 'No tenés permiso para esta acción')
    }
    await next()
  })

function bootstrapAdminIds(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  )
}
