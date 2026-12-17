import { requirePermission as requireUntypedPermission, WILDCARD_PERMISSION } from '@starter/auth-guard'

// The rule (load the user's permissions and respond 403) lives in @starter/auth-guard, shared by every
// Worker (guidelines, sections 5.5 and 5.6). What's specific to this API stays here: its permission catalog.

/**
 * Catalog of the permissions the code checks, keyed `<resource>:<action>`. It's the source of truth:
 * `POST /v1/access-control/permissions/sync` copies it to the database so they can be assigned to roles.
 * Each new resource adds its own here (e.g. `tareas:read`, `tareas:write`).
 * The `tareas:*` keys are stored values seeded by migration 0001, so they keep their name.
 */
export const PERMISSIONS = {
  ACCESS_CONTROL_READ: 'access-control:read',
  ACCESS_CONTROL_WRITE: 'access-control:write',
  TASKS_READ: 'tareas:read',
  TASKS_WRITE: 'tareas:write',
} as const

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/** Description of each catalog permission (stored in the database on sync). */
export const PERMISSION_CATALOG: { key: PermissionKey | typeof WILDCARD_PERMISSION; description: string }[] = [
  { key: WILDCARD_PERMISSION, description: 'Todos los permisos (administrador)' },
  { key: PERMISSIONS.ACCESS_CONTROL_READ, description: 'Ver roles, permisos y asignaciones' },
  { key: PERMISSIONS.ACCESS_CONTROL_WRITE, description: 'Crear, editar y asignar roles y permisos' },
  { key: PERMISSIONS.TASKS_READ, description: 'Ver sus tareas' },
  { key: PERMISSIONS.TASKS_WRITE, description: 'Crear, editar y borrar sus tareas' },
]

/** `requirePermission` from @starter/auth-guard, typed with the catalog: a misspelled permission doesn't compile. */
export const requirePermission = (...required: PermissionKey[]) => requireUntypedPermission(...required)
