import { requirePermission as requirePermissionDe, WILDCARD_PERMISSION } from '@starter/auth-guard'

// La regla (cargar los permisos del usuario y responder 403) vive en @starter/auth-guard, compartida por todos los
// Workers (guidelines, secciones 5.5 y 5.6). Acá queda lo propio de esta API: su catálogo de permisos.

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

/** `requirePermission` de @starter/auth-guard, tipado con el catálogo: un permiso mal escrito no compila. */
export const requirePermission = (...required: PermissionKey[]) => requirePermissionDe(...required)
