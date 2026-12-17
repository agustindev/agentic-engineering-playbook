import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import type { Db } from '../client.ts'
import { permissions, rolePermissions, roles, userRoles, type Permission, type Role } from '../schema/access-control.ts'

/** Page of results with cursor pagination (the id, a UUID v7 that sorts by creation). */
export type Page<T> = { data: T[]; nextCursor: string | null }

/** Role with its permission keys. */
export type RoleWithPermissions = Role & { permissions: Pick<Permission, 'id' | 'key'>[] }

export type CreateRoleInput = { key: string; name: string; description?: string | null; isSystem?: boolean }
export type UpdateRoleInput = Partial<Pick<Role, 'name' | 'description'>>
export type CreatePermissionInput = { key: string; description?: string | null }

/**
 * Role and permission data access (RBAC). No business rules: returns `null` or `false`
 * when something doesn't exist and lets the caller decide what to respond.
 */
export class AccessControlRepository {
  constructor(private readonly db: Db) {}

  // ── Roles ──────────────────────────────────────────────────────────────

  /** Lists roles in creation order, with their permissions. */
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

  /** A role with its permissions, or `null` if it doesn't exist. */
  async getRole(roleId: string): Promise<RoleWithPermissions | null> {
    const [role] = await this.db.select().from(roles).where(eq(roles.id, roleId))
    if (!role) return null
    const perms = await this.permissionsByRole([role.id])
    return { ...role, permissions: perms.get(role.id) ?? [] }
  }

  /** Creates a role. Fails with a unique violation if the key already exists. */
  async createRole(input: CreateRoleInput): Promise<Role> {
    const [role] = await this.db.insert(roles).values(input).returning()
    return role!
  }

  /** Updates name or description. The key doesn't change: the code uses it. */
  async updateRole(roleId: string, input: UpdateRoleInput): Promise<Role | null> {
    const [role] = await this.db
      .update(roles)
      .set({ ...input, updatedAt: sql`now()` })
      .where(eq(roles.id, roleId))
      .returning()
    return role ?? null
  }

  /** Deletes a role (cascading to its permissions and assignments). */
  async deleteRole(roleId: string): Promise<boolean> {
    const deleted = await this.db.delete(roles).where(eq(roles.id, roleId)).returning({ id: roles.id })
    return deleted.length > 0
  }

  /** Replaces all of a role's permissions, in one transaction. */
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

  /** Adds a permission to a role; does nothing if it already had it. */
  async addRolePermission(roleId: string, permissionId: string): Promise<void> {
    await this.db.insert(rolePermissions).values({ roleId, permissionId }).onConflictDoNothing()
  }

  /** Removes a permission from a role. `false` if it didn't have it. */
  async removeRolePermission(roleId: string, permissionId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, permissionId)))
      .returning({ roleId: rolePermissions.roleId })
    return deleted.length > 0
  }

  /** Users that have a role. */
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

  // ── Permissions ────────────────────────────────────────────────────────

  /** Lists permissions in creation order. */
  async listPermissions(opts: { limit: number; cursor?: string }): Promise<Page<Permission>> {
    const rows = await this.db
      .select()
      .from(permissions)
      .where(opts.cursor ? gt(permissions.id, opts.cursor) : undefined)
      .orderBy(asc(permissions.id))
      .limit(opts.limit + 1)
    return toPage(rows, opts.limit)
  }

  /** A permission, or `null` if it doesn't exist. */
  async getPermission(permissionId: string): Promise<Permission | null> {
    const [permission] = await this.db.select().from(permissions).where(eq(permissions.id, permissionId))
    return permission ?? null
  }

  /** The permissions that exist from a list of ids. */
  async getPermissionsByIds(permissionIds: string[]): Promise<Permission[]> {
    if (permissionIds.length === 0) return []
    return this.db.select().from(permissions).where(inArray(permissions.id, permissionIds))
  }

  /** Creates a permission. Fails with a unique violation if the key already exists. */
  async createPermission(input: CreatePermissionInput): Promise<Permission> {
    const [permission] = await this.db.insert(permissions).values(input).returning()
    return permission!
  }

  /** Updates the description. The key doesn't change: the code uses it. */
  async updatePermission(permissionId: string, input: { description?: string | null }): Promise<Permission | null> {
    const [permission] = await this.db.update(permissions).set(input).where(eq(permissions.id, permissionId)).returning()
    return permission ?? null
  }

  /** Deletes a permission (cascading to the roles that had it). */
  async deletePermission(permissionId: string): Promise<boolean> {
    const deleted = await this.db.delete(permissions).where(eq(permissions.id, permissionId)).returning({ id: permissions.id })
    return deleted.length > 0
  }

  /** Creates the missing catalog permissions and updates their descriptions. Returns the stored catalog. */
  async upsertPermissions(catalog: CreatePermissionInput[]): Promise<Permission[]> {
    if (catalog.length === 0) return []
    return this.db
      .insert(permissions)
      .values(catalog)
      .onConflictDoUpdate({ target: permissions.key, set: { description: sql`excluded.description` } })
      .returning()
  }

  // ── Users ──────────────────────────────────────────────────────────────

  /** A user's roles. */
  async listUserRoles(userId: string): Promise<(Role & { assignedBy: string | null; assignedAt: Date })[]> {
    const rows = await this.db
      .select({ role: roles, assignedBy: userRoles.assignedBy, assignedAt: userRoles.createdAt })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId))
      .orderBy(asc(roles.key))
    return rows.map((r) => ({ ...r.role, assignedBy: r.assignedBy, assignedAt: r.assignedAt }))
  }

  /** The roles that exist from a list of ids. */
  async getRolesByIds(roleIds: string[]): Promise<Role[]> {
    if (roleIds.length === 0) return []
    return this.db.select().from(roles).where(inArray(roles.id, roleIds))
  }

  /** Replaces all of a user's roles, in one transaction. */
  async setUserRoles(userId: string, roleIds: string[], assignedBy: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, userId))
      if (roleIds.length > 0) {
        await tx.insert(userRoles).values(roleIds.map((roleId) => ({ userId, roleId, assignedBy })))
      }
    })
  }

  /** Assigns a role to a user; does nothing if they already had it. */
  async addUserRole(userId: string, roleId: string, assignedBy: string): Promise<void> {
    await this.db.insert(userRoles).values({ userId, roleId, assignedBy }).onConflictDoNothing()
  }

  /** Removes a role from a user. `false` if they didn't have it. */
  async removeUserRole(userId: string, roleId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)))
      .returning({ roleId: userRoles.roleId })
    return deleted.length > 0
  }

  /** Keys of a user's effective roles and permissions (the union across all their roles). */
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

  // ── Internals ──────────────────────────────────────────────────────────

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

/** Drops the extra row fetched to know whether there's another page. */
function toPage<T>(rows: T[], limit: number, cursorOf: (row: T) => string = (row) => (row as { id: string }).id): Page<T> {
  const hasMore = rows.length > limit
  const data = hasMore ? rows.slice(0, limit) : rows
  return { data, nextCursor: hasMore ? cursorOf(data[data.length - 1]!) : null }
}
