import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { AccessControlRepository } from '@starter/db'
import { ForbiddenError } from './errors.ts'
import type { AppEnv, UserAccess } from './env.ts'

/** Permiso comodín: quien lo tiene puede todo. Lo tiene el rol de sistema `admin`. */
export const WILDCARD_PERMISSION = '*'

/**
 * Catálogo de permisos que el código chequea, con clave `<recurso>:<acción>`. Es la fuente de verdad:
 * `POST /v1/access-control/permissions/sync` lo copia a la base para poder asignarlos a roles.
 * Cada recurso nuevo agrega acá los suyos (ej. `tareas:read`, `tareas:write`).
 */
export const PERMISSIONS = {
  ACCESS_CONTROL_READ: 'access-control:read',
  ACCESS_CONTROL_WRITE: 'access-control:write',
  TAREAS_READ: 'tareas:read',
  TAREAS_WRITE: 'tareas:write',
} as const

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/** Descripción de cada permiso del catálogo (se guarda en la base al sincronizar). */
export const PERMISSION_CATALOG: { key: PermissionKey | typeof WILDCARD_PERMISSION; description: string }[] = [
  { key: WILDCARD_PERMISSION, description: 'Todos los permisos (administrador)' },
  { key: PERMISSIONS.ACCESS_CONTROL_READ, description: 'Ver roles, permisos y asignaciones' },
  { key: PERMISSIONS.ACCESS_CONTROL_WRITE, description: 'Crear, editar y asignar roles y permisos' },
  { key: PERMISSIONS.TAREAS_READ, description: 'Ver sus tareas' },
  { key: PERMISSIONS.TAREAS_WRITE, description: 'Crear, editar y borrar sus tareas' },
]

/** `true` si la lista de permisos incluye `required` (o el comodín). */
export function hasPermission(granted: readonly string[], required: string): boolean {
  return granted.includes(WILDCARD_PERMISSION) || granted.includes(required)
}

/**
 * Roles y permisos efectivos del usuario del request, cacheados en `c.var.access`.
 * Necesita `requireAuth` y `withDb` antes. Los ids de `BOOTSTRAP_ADMIN_USER_IDS` reciben el comodín.
 */
export async function getUserAccess(c: Context<AppEnv>): Promise<UserAccess> {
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

/** Middleware: exige todos los permisos indicados; si falta alguno, 403. */
export const requirePermission = (...required: PermissionKey[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const { permissions } = await getUserAccess(c)
    if (!required.every((p) => hasPermission(permissions, p))) throw new ForbiddenError()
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
