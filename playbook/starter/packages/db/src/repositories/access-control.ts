import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import type { Db } from '../client.ts'
import { permissions, rolePermissions, roles, userRoles, type Permission, type Role } from '../schema/access-control.ts'

/** Página de resultados con paginación por cursor (el id, que es UUID v7 y ordena por creación). */
export type Page<T> = { data: T[]; nextCursor: string | null }

/** Rol con las claves de sus permisos. */
export type RoleWithPermissions = Role & { permissions: Pick<Permission, 'id' | 'key'>[] }

export type CreateRoleInput = { key: string; name: string; description?: string | null; isSystem?: boolean }
export type UpdateRoleInput = Partial<Pick<Role, 'name' | 'description'>>
export type CreatePermissionInput = { key: string; description?: string | null }

/**
 * Acceso a datos de roles y permisos (RBAC). No tiene reglas de negocio: devuelve `null` o `false`
 * cuando algo no existe y deja que quien lo llama decida qué responder.
 */
export class AccessControlRepository {
  constructor(private readonly db: Db) {}

  // ── Roles ──────────────────────────────────────────────────────────────

  /** Lista roles por orden de creación, con sus permisos. */
  async listRoles(opts: { limit: number; cursor?: string }): Promise<Page<RoleWithPermissions>> {
    const rows = await this.db
      .select()
      .from(roles)
      .where(opts.cursor ? gt(roles.id, opts.cursor) : undefined)
      .orderBy(asc(roles.id))
      .limit(opts.limit + 1)
    const page = toPage(rows, opts.limit)
    const perms = await this.permissionsByRole(page.data.map((r) => r.id))
    return { ...page, data: page.data.map((r) => ({ ...r, permissions: perms.get(r.id) ?? [] })) }
  }

  /** Un rol con sus permisos, o `null` si no existe. */
  async getRole(roleId: string): Promise<RoleWithPermissions | null> {
    const [role] = await this.db.select().from(roles).where(eq(roles.id, roleId))
    if (!role) return null
    const perms = await this.permissionsByRole([role.id])
    return { ...role, permissions: perms.get(role.id) ?? [] }
  }

  /** Crea un rol. Falla con violación de unicidad si la clave ya existe. */
  async createRole(input: CreateRoleInput): Promise<Role> {
    const [role] = await this.db.insert(roles).values(input).returning()
    return role!
  }

  /** Edita nombre o descripción. La clave no cambia: la usa el código. */
  async updateRole(roleId: string, input: UpdateRoleInput): Promise<Role | null> {
    const [role] = await this.db
      .update(roles)
      .set({ ...input, updatedAt: sql`now()` })
      .where(eq(roles.id, roleId))
      .returning()
    return role ?? null
  }

  /** Borra un rol (y en cascada sus permisos y asignaciones). */
  async deleteRole(roleId: string): Promise<boolean> {
    const deleted = await this.db.delete(roles).where(eq(roles.id, roleId)).returning({ id: roles.id })
    return deleted.length > 0
  }

  /** Reemplaza todos los permisos de un rol, en una transacción. */
  async setRolePermissions(roleId: string, permissionIds: string[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
      if (permissionIds.length > 0) {
        await tx.insert(rolePermissions).values(permissionIds.map((permissionId) => ({ roleId, permissionId })))
      }
      await tx
        .update(roles)
        .set({ updatedAt: sql`now()` })
        .where(eq(roles.id, roleId))
    })
  }

  /** Agrega un permiso a un rol; si ya lo tenía no hace nada. */
  async addRolePermission(roleId: string, permissionId: string): Promise<void> {
    await this.db.insert(rolePermissions).values({ roleId, permissionId }).onConflictDoNothing()
  }

  /** Quita un permiso de un rol. `false` si no lo tenía. */
  async removeRolePermission(roleId: string, permissionId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, permissionId)))
      .returning({ roleId: rolePermissions.roleId })
    return deleted.length > 0
  }

  /** Usuarios que tienen un rol. */
  async listRoleUsers(
    roleId: string,
    opts: { limit: number; cursor?: string },
  ): Promise<Page<{ userId: string; assignedBy: string | null; createdAt: Date }>> {
    const rows = await this.db
      .select({ userId: userRoles.userId, assignedBy: userRoles.assignedBy, createdAt: userRoles.createdAt })
      .from(userRoles)
      .where(and(eq(userRoles.roleId, roleId), opts.cursor ? gt(userRoles.userId, opts.cursor) : undefined))
      .orderBy(asc(userRoles.userId))
      .limit(opts.limit + 1)
    return toPage(rows, opts.limit, (r) => r.userId)
  }

  // ── Permisos ───────────────────────────────────────────────────────────

  /** Lista permisos por orden de creación. */
  async listPermissions(opts: { limit: number; cursor?: string }): Promise<Page<Permission>> {
    const rows = await this.db
      .select()
      .from(permissions)
      .where(opts.cursor ? gt(permissions.id, opts.cursor) : undefined)
      .orderBy(asc(permissions.id))
      .limit(opts.limit + 1)
    return toPage(rows, opts.limit)
  }

  /** Un permiso, o `null` si no existe. */
  async getPermission(permissionId: string): Promise<Permission | null> {
    const [permission] = await this.db.select().from(permissions).where(eq(permissions.id, permissionId))
    return permission ?? null
  }

  /** Los permisos que existen de una lista de ids. */
  async getPermissionsByIds(permissionIds: string[]): Promise<Permission[]> {
    if (permissionIds.length === 0) return []
    return this.db.select().from(permissions).where(inArray(permissions.id, permissionIds))
  }

  /** Crea un permiso. Falla con violación de unicidad si la clave ya existe. */
  async createPermission(input: CreatePermissionInput): Promise<Permission> {
    const [permission] = await this.db.insert(permissions).values(input).returning()
    return permission!
  }

  /** Edita la descripción. La clave no cambia: la usa el código. */
  async updatePermission(permissionId: string, input: { description?: string | null }): Promise<Permission | null> {
    const [permission] = await this.db.update(permissions).set(input).where(eq(permissions.id, permissionId)).returning()
    return permission ?? null
  }

  /** Borra un permiso (y en cascada de los roles que lo tenían). */
  async deletePermission(permissionId: string): Promise<boolean> {
    const deleted = await this.db.delete(permissions).where(eq(permissions.id, permissionId)).returning({ id: permissions.id })
    return deleted.length > 0
  }

  /** Crea los permisos del catálogo que falten y actualiza sus descripciones. Devuelve el catálogo guardado. */
  async upsertPermissions(catalog: CreatePermissionInput[]): Promise<Permission[]> {
    if (catalog.length === 0) return []
    return this.db
      .insert(permissions)
      .values(catalog)
      .onConflictDoUpdate({ target: permissions.key, set: { description: sql`excluded.description` } })
      .returning()
  }

  // ── Usuarios ───────────────────────────────────────────────────────────

  /** Roles de un usuario. */
  async listUserRoles(userId: string): Promise<(Role & { assignedBy: string | null; assignedAt: Date })[]> {
    const rows = await this.db
      .select({ role: roles, assignedBy: userRoles.assignedBy, assignedAt: userRoles.createdAt })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId))
      .orderBy(asc(roles.key))
    return rows.map((r) => ({ ...r.role, assignedBy: r.assignedBy, assignedAt: r.assignedAt }))
  }

  /** Los roles que existen de una lista de ids. */
  async getRolesByIds(roleIds: string[]): Promise<Role[]> {
    if (roleIds.length === 0) return []
    return this.db.select().from(roles).where(inArray(roles.id, roleIds))
  }

  /** Reemplaza todos los roles de un usuario, en una transacción. */
  async setUserRoles(userId: string, roleIds: string[], assignedBy: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, userId))
      if (roleIds.length > 0) {
        await tx.insert(userRoles).values(roleIds.map((roleId) => ({ userId, roleId, assignedBy })))
      }
    })
  }

  /** Asigna un rol a un usuario; si ya lo tenía no hace nada. */
  async addUserRole(userId: string, roleId: string, assignedBy: string): Promise<void> {
    await this.db.insert(userRoles).values({ userId, roleId, assignedBy }).onConflictDoNothing()
  }

  /** Quita un rol a un usuario. `false` si no lo tenía. */
  async removeUserRole(userId: string, roleId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)))
      .returning({ roleId: userRoles.roleId })
    return deleted.length > 0
  }

  /** Claves de los roles y permisos efectivos de un usuario (unión de los de todos sus roles). */
  async getUserAccess(userId: string): Promise<{ roles: string[]; permissions: string[] }> {
    const rows = await this.db
      .select({ role: roles.key, permission: permissions.key })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
      .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(eq(userRoles.userId, userId))
    const roleKeys = new Set<string>()
    const permissionKeys = new Set<string>()
    for (const row of rows) {
      roleKeys.add(row.role)
      if (row.permission) permissionKeys.add(row.permission)
    }
    return { roles: [...roleKeys].sort(), permissions: [...permissionKeys].sort() }
  }

  // ── Internos ───────────────────────────────────────────────────────────

  private async permissionsByRole(roleIds: string[]) {
    const map = new Map<string, Pick<Permission, 'id' | 'key'>[]>()
    if (roleIds.length === 0) return map
    const rows = await this.db
      .select({ roleId: rolePermissions.roleId, id: permissions.id, key: permissions.key })
      .from(rolePermissions)
      .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
      .where(inArray(rolePermissions.roleId, roleIds))
      .orderBy(asc(permissions.key))
    for (const { roleId, ...perm } of rows) {
      map.set(roleId, [...(map.get(roleId) ?? []), perm])
    }
    return map
  }
}

/** Corta la fila extra que se pidió para saber si hay otra página. */
function toPage<T>(rows: T[], limit: number, cursorOf: (row: T) => string = (row) => (row as { id: string }).id): Page<T> {
  const hasMore = rows.length > limit
  const data = hasMore ? rows.slice(0, limit) : rows
  return { data, nextCursor: hasMore ? cursorOf(data[data.length - 1]!) : null }
}
