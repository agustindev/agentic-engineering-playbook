import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { AccessControlRepository } from '@starter/db'
import { getUserAccess, hasPermission, WILDCARD_PERMISSION } from '@starter/auth-guard'
import type { AppEnv } from '../lib/env.ts'
import { ConflictError, ForbiddenError, isUniqueViolation, NotFoundError, ValidationError } from '../lib/errors.ts'
import { bearerSecurity, createRouter, errors, json, listSchema, pageSchema, paginationQuery, uuidSchema } from '../lib/openapi.ts'
import { PERMISSION_CATALOG, PERMISSIONS, requirePermission } from '../lib/permissions.ts'

// Access control controller (RBAC): roles, permissions, which permissions each role has and which roles
// each Neon Auth user has. Everything requires a JWT (enforced by `sessionGuard`, in app.ts); reading needs
// `access-control:read` and changing, `access-control:write`.
//
// Rules:
// - Nobody grants what they don't have: to put a permission on a role, or a role on a user, whoever does it
//   must have those permissions. That way `access-control:write` isn't enough to become admin.
// - Nobody changes their own roles.
// - System roles (`is_system`, e.g. `admin`) can't be deleted and their permissions don't change.
// - The code's catalog permissions can't be deleted.

const TAG = 'Access control'

// ── Input schemas ──────────────────────────────────────────────────────────

const roleKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]{1,49}$/, 'Minúsculas, números y guiones; empieza con letra (2 a 50 caracteres)')
  .openapi({ example: 'soporte' })
const permissionKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/, 'Formato `<recurso>:<acción>`, ej. `tareas:read`')
  .max(100)
  .openapi({ example: 'tareas:read' })
const description = z.string().trim().max(500).nullable().optional()
/** Neon Auth user id (the JWT `sub`). */
const userId = z.string().trim().min(1).max(255).openapi({ example: 'b3f1c2d4-…' })

const RoleIdParam = z.strictObject({ roleId: uuidSchema })
const PermissionIdParam = z.strictObject({ permissionId: uuidSchema })
const RolePermissionParam = z.strictObject({ roleId: uuidSchema, permissionId: uuidSchema })
const UserIdParam = z.strictObject({ userId })
const UserRoleParam = z.strictObject({ userId, roleId: uuidSchema })

const CreateRoleBody = z
  .strictObject({ key: roleKey, name: z.string().trim().min(1).max(100).openapi({ example: 'Soporte' }), description })
  .openapi('CreateRoleBody')
const UpdateRoleBody = z
  .strictObject({ name: z.string().trim().min(1).max(100).optional(), description })
  .refine((body) => Object.keys(body).length > 0, 'Mandá al menos un campo')
  .openapi('UpdateRoleBody')
const SetRolePermissionsBody = z.strictObject({ permissionIds: z.array(uuidSchema).max(500) }).openapi('SetRolePermissionsBody')
const AddRolePermissionBody = z.strictObject({ permissionId: uuidSchema }).openapi('AddRolePermissionBody')
const CreatePermissionBody = z.strictObject({ key: permissionKey, description }).openapi('CreatePermissionBody')
const UpdatePermissionBody = z.strictObject({ description: z.string().trim().max(500).nullable() }).openapi('UpdatePermissionBody')
const SetUserRolesBody = z.strictObject({ roleIds: z.array(uuidSchema).max(50) }).openapi('SetUserRolesBody')
const AddUserRoleBody = z.strictObject({ roleId: uuidSchema }).openapi('AddUserRoleBody')

// ── Output schemas ─────────────────────────────────────────────────────────

const timestamp = z.string().openapi({ format: 'date-time' })
const PermissionRef = z.object({ id: z.uuid(), key: z.string() }).openapi('PermissionRef')
const roleFields = {
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
}
const Role = z.object({ ...roleFields, permissions: z.array(PermissionRef) }).openapi('Role')
const UserRole = z.object({ ...roleFields, assignedBy: z.string().nullable(), assignedAt: timestamp }).openapi('UserRole')
const Permission = z
  .object({ id: z.uuid(), key: z.string(), description: z.string().nullable(), createdAt: timestamp })
  .openapi('Permission')
const RoleUser = z.object({ userId: z.string(), assignedBy: z.string().nullable(), createdAt: timestamp }).openapi('RoleUser')
const UserAccess = z.object({ userId: z.string(), roles: z.array(z.string()), permissions: z.array(z.string()) }).openapi('UserAccess')
const CatalogItem = z.object({ key: z.string(), description: z.string() }).openapi('PermissionCatalogItem')

// ── Routes ─────────────────────────────────────────────────────────────────

const canRead = requirePermission(PERMISSIONS.ACCESS_CONTROL_READ)
const canWrite = requirePermission(PERMISSIONS.ACCESS_CONTROL_WRITE)

const jsonBody = <T extends z.ZodType>(schema: T) => ({ body: { content: { 'application/json': { schema } }, required: true } })
const noContent = (description: string) => ({ description })

/** Base for every route in the controller: tag, JWT and permission. */
const route = <R extends Parameters<typeof createRoute>[0]>(config: R) => createRoute({ tags: [TAG], security: bearerSecurity, ...config })

const listRoles = route({
  method: 'get',
  path: '/roles',
  summary: 'Lista roles con sus permisos',
  middleware: [canRead],
  request: { query: paginationQuery },
  responses: { 200: json(pageSchema(Role), 'Página de roles'), ...errors(400, 401, 403) },
})
const getRole = route({
  method: 'get',
  path: '/roles/{roleId}',
  summary: 'Un rol con sus permisos',
  middleware: [canRead],
  request: { params: RoleIdParam },
  responses: { 200: json(Role, 'Rol'), ...errors(400, 401, 403, 404) },
})
const createRole = route({
  method: 'post',
  path: '/roles',
  summary: 'Crea un rol (sin permisos)',
  middleware: [canWrite],
  request: jsonBody(CreateRoleBody),
  responses: { 201: json(Role, 'Rol creado'), ...errors(400, 401, 403, 409) },
})
const updateRole = route({
  method: 'patch',
  path: '/roles/{roleId}',
  summary: 'Edita nombre o descripción de un rol',
  middleware: [canWrite],
  request: { params: RoleIdParam, ...jsonBody(UpdateRoleBody) },
  responses: { 200: json(Role, 'Rol editado'), ...errors(400, 401, 403, 404) },
})
const deleteRole = route({
  method: 'delete',
  path: '/roles/{roleId}',
  summary: 'Borra un rol y sus asignaciones',
  description: 'Los roles de sistema no se borran (409).',
  middleware: [canWrite],
  request: { params: RoleIdParam },
  responses: { 204: noContent('Rol borrado'), ...errors(400, 401, 403, 404, 409) },
})
const listRolePermissions = route({
  method: 'get',
  path: '/roles/{roleId}/permissions',
  summary: 'Permisos de un rol',
  middleware: [canRead],
  request: { params: RoleIdParam },
  responses: { 200: json(listSchema(PermissionRef), 'Permisos del rol'), ...errors(400, 401, 403, 404) },
})
const setRolePermissions = route({
  method: 'put',
  path: '/roles/{roleId}/permissions',
  summary: 'Reemplaza todos los permisos de un rol',
  description: 'Hay que tener los permisos que se agregan y los que se sacan. Los roles de sistema no cambian (409).',
  middleware: [canWrite],
  request: { params: RoleIdParam, ...jsonBody(SetRolePermissionsBody) },
  responses: { 200: json(Role, 'Rol con sus permisos nuevos'), ...errors(400, 401, 403, 404, 409) },
})
const addRolePermission = route({
  method: 'post',
  path: '/roles/{roleId}/permissions',
  summary: 'Agrega un permiso a un rol',
  middleware: [canWrite],
  request: { params: RoleIdParam, ...jsonBody(AddRolePermissionBody) },
  responses: { 201: json(Role, 'Rol con el permiso agregado'), ...errors(400, 401, 403, 404, 409) },
})
const removeRolePermission = route({
  method: 'delete',
  path: '/roles/{roleId}/permissions/{permissionId}',
  summary: 'Saca un permiso de un rol',
  middleware: [canWrite],
  request: { params: RolePermissionParam },
  responses: { 204: noContent('Permiso sacado'), ...errors(400, 401, 403, 404, 409) },
})
const listRoleUsers = route({
  method: 'get',
  path: '/roles/{roleId}/users',
  summary: 'Usuarios que tienen un rol',
  middleware: [canRead],
  request: { params: RoleIdParam, query: paginationQuery },
  responses: { 200: json(pageSchema(RoleUser), 'Página de usuarios'), ...errors(400, 401, 403, 404) },
})
const listPermissions = route({
  method: 'get',
  path: '/permissions',
  summary: 'Lista los permisos guardados',
  middleware: [canRead],
  request: { query: paginationQuery },
  responses: { 200: json(pageSchema(Permission), 'Página de permisos'), ...errors(400, 401, 403) },
})
const permissionCatalog = route({
  method: 'get',
  path: '/permissions/catalog',
  summary: 'Catálogo de permisos que define el código',
  middleware: [canRead],
  responses: { 200: json(listSchema(CatalogItem), 'Catálogo'), ...errors(401, 403) },
})
const syncPermissions = route({
  method: 'post',
  path: '/permissions/sync',
  summary: 'Copia el catálogo del código a la base',
  description: 'Crea los permisos que faltan y actualiza descripciones. Idempotente. Exige el permiso comodín `*`.',
  middleware: [canWrite],
  responses: { 200: json(listSchema(Permission), 'Permisos del catálogo guardados'), ...errors(401, 403) },
})
const getPermission = route({
  method: 'get',
  path: '/permissions/{permissionId}',
  summary: 'Un permiso',
  middleware: [canRead],
  request: { params: PermissionIdParam },
  responses: { 200: json(Permission, 'Permiso'), ...errors(400, 401, 403, 404) },
})
const createPermission = route({
  method: 'post',
  path: '/permissions',
  summary: 'Crea un permiso fuera del catálogo',
  middleware: [canWrite],
  request: jsonBody(CreatePermissionBody),
  responses: { 201: json(Permission, 'Permiso creado'), ...errors(400, 401, 403, 409) },
})
const updatePermission = route({
  method: 'patch',
  path: '/permissions/{permissionId}',
  summary: 'Edita la descripción de un permiso',
  middleware: [canWrite],
  request: { params: PermissionIdParam, ...jsonBody(UpdatePermissionBody) },
  responses: { 200: json(Permission, 'Permiso editado'), ...errors(400, 401, 403, 404) },
})
const deletePermission = route({
  method: 'delete',
  path: '/permissions/{permissionId}',
  summary: 'Borra un permiso (y de los roles que lo tenían)',
  description: 'Los permisos del catálogo del código no se borran (409).',
  middleware: [canWrite],
  request: { params: PermissionIdParam },
  responses: { 204: noContent('Permiso borrado'), ...errors(400, 401, 403, 404, 409) },
})
const listUserRoles = route({
  method: 'get',
  path: '/users/{userId}/roles',
  summary: 'Roles de un usuario',
  middleware: [canRead],
  request: { params: UserIdParam },
  responses: { 200: json(listSchema(UserRole), 'Roles del usuario'), ...errors(400, 401, 403) },
})
const getUserPermissions = route({
  method: 'get',
  path: '/users/{userId}/permissions',
  summary: 'Roles y permisos efectivos de un usuario',
  middleware: [canRead],
  request: { params: UserIdParam },
  responses: { 200: json(UserAccess, 'Acceso efectivo'), ...errors(400, 401, 403) },
})
const setUserRoles = route({
  method: 'put',
  path: '/users/{userId}/roles',
  summary: 'Reemplaza todos los roles de un usuario',
  description: 'Nadie cambia sus propios roles, y hay que tener los permisos de los roles que se dan y se sacan (403).',
  middleware: [canWrite],
  request: { params: UserIdParam, ...jsonBody(SetUserRolesBody) },
  responses: { 200: json(listSchema(UserRole), 'Roles nuevos del usuario'), ...errors(400, 401, 403) },
})
const addUserRole = route({
  method: 'post',
  path: '/users/{userId}/roles',
  summary: 'Asigna un rol a un usuario',
  middleware: [canWrite],
  request: { params: UserIdParam, ...jsonBody(AddUserRoleBody) },
  responses: { 201: json(listSchema(UserRole), 'Roles del usuario'), ...errors(400, 401, 403, 404) },
})
const removeUserRole = route({
  method: 'delete',
  path: '/users/{userId}/roles/{roleId}',
  summary: 'Saca un rol a un usuario',
  middleware: [canWrite],
  request: { params: UserRoleParam },
  responses: { 204: noContent('Rol sacado'), ...errors(400, 401, 403, 404) },
})

// ── Controller ─────────────────────────────────────────────────────────────

// No auth of its own: `sessionGuard` requires the session and `withDb` opens the connection, in app.ts.
export const accessControlRoutes = createRouter()

accessControlRoutes
  // Roles
  .openapi(listRoles, async (c) => c.json(serialize(await repo(c).listRoles(c.req.valid('query'))), 200))
  .openapi(getRole, async (c) => c.json(serialize(await findRole(c, c.req.valid('param').roleId)), 200))
  .openapi(createRole, async (c) => {
    try {
      const role = await repo(c).createRole(c.req.valid('json'))
      return c.json(serialize({ ...role, permissions: [] }), 201)
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError('Ya existe un rol con esa clave')
      throw error
    }
  })
  .openapi(updateRole, async (c) => {
    const { roleId } = c.req.valid('param')
    const updated = await repo(c).updateRole(roleId, c.req.valid('json'))
    if (!updated) throw new NotFoundError('Rol')
    return c.json(serialize(await findRole(c, roleId)), 200)
  })
  .openapi(deleteRole, async (c) => {
    const role = await findRole(c, c.req.valid('param').roleId)
    if (role.isSystem) throw new ConflictError('Los roles de sistema no se pueden borrar')
    await assertCanGrant(c, permissionKeysOf(role))
    await repo(c).deleteRole(role.id)
    return c.body(null, 204)
  })
  .openapi(listRolePermissions, async (c) => {
    const role = await findRole(c, c.req.valid('param').roleId)
    return c.json({ data: role.permissions }, 200)
  })
  .openapi(setRolePermissions, async (c) => {
    const role = await findEditableRole(c, c.req.valid('param').roleId)
    const permissionIds = unique(c.req.valid('json').permissionIds)
    const found = await findPermissions(c, permissionIds)
    // You must have both what's added and what's removed.
    await assertCanGrant(c, [...found.map((p) => p.key), ...permissionKeysOf(role)])
    await repo(c).setRolePermissions(role.id, permissionIds)
    return c.json(serialize(await findRole(c, role.id)), 200)
  })
  .openapi(addRolePermission, async (c) => {
    const role = await findEditableRole(c, c.req.valid('param').roleId)
    const [permission] = await findPermissions(c, [c.req.valid('json').permissionId])
    await assertCanGrant(c, [permission!.key])
    await repo(c).addRolePermission(role.id, permission!.id)
    return c.json(serialize(await findRole(c, role.id)), 201)
  })
  .openapi(removeRolePermission, async (c) => {
    const { roleId, permissionId } = c.req.valid('param')
    const role = await findEditableRole(c, roleId)
    const permission = role.permissions.find((p) => p.id === permissionId)
    if (!permission) throw new NotFoundError('Permiso del rol')
    await assertCanGrant(c, [permission.key])
    await repo(c).removeRolePermission(roleId, permissionId)
    return c.body(null, 204)
  })
  .openapi(listRoleUsers, async (c) => {
    const role = await findRole(c, c.req.valid('param').roleId)
    return c.json(serialize(await repo(c).listRoleUsers(role.id, c.req.valid('query'))), 200)
  })

  // Permissions (fixed routes go before `/permissions/{permissionId}`)
  .openapi(listPermissions, async (c) => c.json(serialize(await repo(c).listPermissions(c.req.valid('query'))), 200))
  .openapi(permissionCatalog, (c) => c.json({ data: PERMISSION_CATALOG }, 200))
  .openapi(syncPermissions, async (c) => {
    await assertCanGrant(c, [WILDCARD_PERMISSION])
    return c.json(serialize({ data: await repo(c).upsertPermissions(PERMISSION_CATALOG) }), 200)
  })
  .openapi(getPermission, async (c) => {
    const [permission] = await findPermissions(c, [c.req.valid('param').permissionId])
    return c.json(serialize(permission!), 200)
  })
  .openapi(createPermission, async (c) => {
    try {
      return c.json(serialize(await repo(c).createPermission(c.req.valid('json'))), 201)
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError('Ya existe un permiso con esa clave')
      throw error
    }
  })
  .openapi(updatePermission, async (c) => {
    const updated = await repo(c).updatePermission(c.req.valid('param').permissionId, c.req.valid('json'))
    if (!updated) throw new NotFoundError('Permiso')
    return c.json(serialize(updated), 200)
  })
  .openapi(deletePermission, async (c) => {
    const [permission] = await findPermissions(c, [c.req.valid('param').permissionId])
    if (PERMISSION_CATALOG.some((p) => p.key === permission!.key)) {
      throw new ConflictError('Los permisos del catálogo del código no se pueden borrar')
    }
    await assertCanGrant(c, [permission!.key])
    await repo(c).deletePermission(permission!.id)
    return c.body(null, 204)
  })

  // Users
  .openapi(listUserRoles, async (c) => {
    return c.json(serialize({ data: await repo(c).listUserRoles(c.req.valid('param').userId) }), 200)
  })
  .openapi(getUserPermissions, async (c) => {
    const { userId } = c.req.valid('param')
    return c.json({ userId, ...(await repo(c).getUserAccess(userId)) }, 200)
  })
  .openapi(setUserRoles, async (c) => {
    const { userId } = c.req.valid('param')
    assertNotSelf(c, userId)
    const roleIds = unique(c.req.valid('json').roleIds)
    const [newRoles, currentRoles] = await Promise.all([findRoles(c, roleIds), repo(c).listUserRoles(userId)])
    // You must have the permissions of both the roles granted and the roles removed.
    await assertCanGrant(
      c,
      await permissionKeysOfRoles(
        c,
        [...newRoles, ...currentRoles].map((r) => r.id),
      ),
    )
    await repo(c).setUserRoles(userId, roleIds, c.get('user').id)
    return c.json(serialize({ data: await repo(c).listUserRoles(userId) }), 200)
  })
  .openapi(addUserRole, async (c) => {
    const { userId } = c.req.valid('param')
    assertNotSelf(c, userId)
    const role = await findRole(c, c.req.valid('json').roleId)
    await assertCanGrant(c, permissionKeysOf(role))
    await repo(c).addUserRole(userId, role.id, c.get('user').id)
    return c.json(serialize({ data: await repo(c).listUserRoles(userId) }), 201)
  })
  .openapi(removeUserRole, async (c) => {
    const { userId, roleId } = c.req.valid('param')
    assertNotSelf(c, userId)
    const role = await findRole(c, roleId)
    await assertCanGrant(c, permissionKeysOf(role))
    const removed = await repo(c).removeUserRole(userId, roleId)
    if (!removed) throw new NotFoundError('Rol del usuario')
    return c.body(null, 204)
  })

// ── Controller helpers ─────────────────────────────────────────────────────

type Ctx = Context<AppEnv>

function repo(c: Ctx) {
  return new AccessControlRepository(c.get('db'))
}

/** Dates to ISO 8601, as the OpenAPI documents them (`format: date-time`). */
type Serialized<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Serialized<U>[]
    : T extends object
      ? { [K in keyof T]: Serialized<T[K]> }
      : T
function serialize<T>(value: T): Serialized<T> {
  return JSON.parse(JSON.stringify(value)) as Serialized<T>
}

async function findRole(c: Ctx, roleId: string) {
  const role = await repo(c).getRole(roleId)
  if (!role) throw new NotFoundError('Rol')
  return role
}

/** Role whose permissions can be changed (not a system role). */
async function findEditableRole(c: Ctx, roleId: string) {
  const role = await findRole(c, roleId)
  if (role.isSystem) throw new ConflictError('Los permisos de un rol de sistema no se pueden cambiar')
  return role
}

/** All the requested roles; if any is missing, 400 with the ids that don't exist. */
async function findRoles(c: Ctx, roleIds: string[]) {
  const found = await repo(c).getRolesByIds(roleIds)
  const missing = roleIds.filter((id) => !found.some((r) => r.id === id))
  if (missing.length > 0) throw new ValidationError('Hay roles que no existen', { roleIds: missing })
  return found
}

/** All the requested permissions; if it's a single one and doesn't exist, 404; if several, 400 with the missing ones. */
async function findPermissions(c: Ctx, permissionIds: string[]) {
  const found = await repo(c).getPermissionsByIds(permissionIds)
  const missing = permissionIds.filter((id) => !found.some((p) => p.id === id))
  if (missing.length === 1 && permissionIds.length === 1) throw new NotFoundError('Permiso')
  if (missing.length > 0) throw new ValidationError('Hay permisos que no existen', { permissionIds: missing })
  return found
}

function permissionKeysOf(role: { permissions: { key: string }[] }) {
  return role.permissions.map((p) => p.key)
}

async function permissionKeysOfRoles(c: Ctx, roleIds: string[]) {
  const roles = await Promise.all(unique(roleIds).map((id) => findRole(c, id)))
  return roles.flatMap(permissionKeysOf)
}

/** Nobody grants (or removes) permissions they don't have. */
async function assertCanGrant(c: Ctx, permissionKeys: string[]) {
  const { permissions } = await getUserAccess(c)
  const lacking = unique(permissionKeys).filter((key) => !hasPermission(permissions, key))
  if (lacking.length > 0) throw new ForbiddenError(`No podés asignar permisos que no tenés: ${lacking.join(', ')}`)
}

/** Nobody changes their own roles: prevents privilege escalation and locking yourself out. */
function assertNotSelf(c: Ctx, userId: string) {
  if (c.get('user').id === userId) throw new ForbiddenError('No podés cambiar tus propios roles')
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)]
}
