import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { AccessControlRepository } from '@starter/db'
import { errorResponse, type AuthEnv, type UserAccess } from './types.ts'

/** Wildcard permission: whoever has it can do everything. The `admin` system role has it. */
export const WILDCARD_PERMISSION = '*'

/** `true` if the permission list includes `required` (or the wildcard). */
export function hasPermission(granted: readonly string[], required: string): boolean {
  return granted.includes(WILDCARD_PERMISSION) || granted.includes(required)
}

/**
 * Effective roles and permissions of the request's user (guidelines, section 5.5), cached in `c.var.access`:
 * a single query per request. Needs the session (`sessionGuard`) and the database (`withDb`) first.
 * The first admin isn't a special case: it's a user with the `admin` role in the database (the default admin migration, section 5.7).
 */
export async function getUserAccess(context: Context): Promise<UserAccess> {
  const c = context as Context<AuthEnv>
  const cached = c.get('access')
  if (cached) return cached
  const user = c.get('user')
  const access = await new AccessControlRepository(c.get('db')).getUserAccess(user.id)
  c.set('access', access)
  return access
}

/**
 * Requires all the given permissions (`<resource>:<action>`); if any is missing, 403. It's the only auth a
 * controller declares: `sessionGuard` already requires the session (guidelines, section 5.6).
 */
export const requirePermission = (...required: string[]) =>
  createMiddleware<AuthEnv>(async (c, next) => {
    const { permissions } = await getUserAccess(c)
    if (!required.every((p) => hasPermission(permissions, p))) {
      return errorResponse(c, 403, 'forbidden', 'No tenés permiso para esta acción')
    }
    await next()
  })
