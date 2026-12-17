import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_ADMIN_ID } from './constants.ts'
import { callJson, grantAdmin, hasTestDb, mockNeonAuth, resetAccessControl, signToken } from './helpers.ts'

const BASE = '/v1/access-control'
const RANDOM_UUID = '01900000-0000-7000-8000-000000000000'

afterEach(() => vi.restoreAllMocks())

describe('access-control without auth', () => {
  beforeEach(() => {
    mockNeonAuth()
  })

  it.each([
    ['GET', '/roles'],
    ['POST', '/roles'],
    ['GET', '/permissions'],
    ['POST', '/permissions/sync'],
    ['PUT', '/users/u1/roles'],
    ['DELETE', `/users/u1/roles/${RANDOM_UUID}`],
  ])('%s %s without a token: 401', async (method, path) => {
    const res = await callJson(`${BASE}${path}`, { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('expired token: 401', async () => {
    const token = await signToken(TEST_ADMIN_ID, { expiresIn: Math.floor(Date.now() / 1000) - 60 })
    expect((await callJson(`${BASE}/roles`, { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('access-control (with database)', () => {
  let admin: string

  /** Ids of the stored permissions, by key. */
  async function permissionIds() {
    const res = await callJson(`${BASE}/permissions?limit=100`, { token: admin })
    return Object.fromEntries(res.body.data.map((p: { key: string; id: string }) => [p.key, p.id])) as Record<string, string>
  }

  /** Creates a role with permissions (as admin) and returns its id. */
  async function createRole(key: string, permissionKeys: string[] = []) {
    const created = await callJson(`${BASE}/roles`, { method: 'POST', token: admin, body: { key, name: key } })
    expect(created.status).toBe(201)
    if (permissionKeys.length > 0) {
      const ids = await permissionIds()
      const res = await callJson(`${BASE}/roles/${created.body.id}/permissions`, {
        method: 'PUT',
        token: admin,
        body: { permissionIds: permissionKeys.map((k) => ids[k]) },
      })
      expect(res.status).toBe(200)
    }
    return created.body.id as string
  }

  /** Gives a role to a user (as admin). */
  async function grant(userId: string, roleId: string) {
    const res = await callJson(`${BASE}/users/${userId}/roles`, { method: 'POST', token: admin, body: { roleId } })
    expect(res.status).toBe(201)
  }

  async function adminRoleId() {
    const res = await callJson(`${BASE}/roles`, { token: admin })
    return res.body.data.find((r: { key: string }) => r.key === 'admin').id as string
  }

  beforeEach(async () => {
    mockNeonAuth()
    await resetAccessControl()
    await grantAdmin(TEST_ADMIN_ID)
    admin = await signToken(TEST_ADMIN_ID)
  })

  describe('permissions to use the controller', () => {
    it('user without permissions: 403 on read', async () => {
      const res = await callJson(`${BASE}/roles`, { token: await signToken('u-nobody') })
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('forbidden')
    })

    it('with access-control:read it reads but does not write', async () => {
      await grant('u-reader', await createRole('reader', ['access-control:read']))
      const token = await signToken('u-reader')
      expect((await callJson(`${BASE}/roles`, { token })).status).toBe(200)
      expect((await callJson(`${BASE}/roles`, { method: 'POST', token, body: { key: 'other', name: 'Otro' } })).status).toBe(403)
    })
  })

  describe('roles', () => {
    it('lists the admin system role with the wildcard permission', async () => {
      const res = await callJson(`${BASE}/roles`, { token: admin })
      expect(res.status).toBe(200)
      const role = res.body.data.find((r: { key: string }) => r.key === 'admin')
      expect(role).toMatchObject({ isSystem: true, permissions: [{ key: '*' }] })
      expect(res.body.nextCursor).toBeNull()
    })

    it('creates, reads, updates and deletes a role', async () => {
      const created = await callJson(`${BASE}/roles`, {
        method: 'POST',
        token: admin,
        body: { key: 'support', name: 'Soporte', description: 'Atención a clientes' },
      })
      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({ key: 'support', name: 'Soporte', isSystem: false, permissions: [] })

      const id = created.body.id
      expect((await callJson(`${BASE}/roles/${id}`, { token: admin })).body.name).toBe('Soporte')

      const patched = await callJson(`${BASE}/roles/${id}`, { method: 'PATCH', token: admin, body: { name: 'Soporte y ventas' } })
      expect(patched.status).toBe(200)
      expect(patched.body).toMatchObject({ name: 'Soporte y ventas', description: 'Atención a clientes' })

      expect((await callJson(`${BASE}/roles/${id}`, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(`${BASE}/roles/${id}`, { token: admin })).status).toBe(404)
    })

    it('duplicate key: 409', async () => {
      await createRole('operator')
      const res = await callJson(`${BASE}/roles`, { method: 'POST', token: admin, body: { key: 'operator', name: 'Otro' } })
      expect(res.status).toBe(409)
    })

    it.each([[{ key: 'With Capitals', name: 'x' }], [{ key: 'ok', name: '' }], [{ key: 'ok', name: 'x', extra: true }]])(
      'invalid body %j: 400',
      async (body) => {
        expect((await callJson(`${BASE}/roles`, { method: 'POST', token: admin, body })).status).toBe(400)
      },
    )

    it('empty PATCH: 400', async () => {
      const id = await createRole('empty')
      expect((await callJson(`${BASE}/roles/${id}`, { method: 'PATCH', token: admin, body: {} })).status).toBe(400)
    })

    it("id that is not a UUID: 400; UUID that doesn't exist: 404", async () => {
      expect((await callJson(`${BASE}/roles/123`, { token: admin })).status).toBe(400)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { token: admin })).status).toBe(404)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { method: 'PATCH', token: admin, body: { name: 'x' } })).status).toBe(404)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { method: 'DELETE', token: admin })).status).toBe(404)
    })

    it("the system role can't be deleted and its permissions don't change: 409", async () => {
      const id = await adminRoleId()
      expect((await callJson(`${BASE}/roles/${id}`, { method: 'DELETE', token: admin })).status).toBe(409)
      expect((await callJson(`${BASE}/roles/${id}/permissions`, { method: 'PUT', token: admin, body: { permissionIds: [] } })).status).toBe(
        409,
      )
    })

    it('paginates by cursor', async () => {
      await createRole('role-a')
      await createRole('role-b')
      const first = await callJson(`${BASE}/roles?limit=2`, { token: admin })
      expect(first.body.data).toHaveLength(2)
      expect(first.body.nextCursor).toBeTruthy()
      const second = await callJson(`${BASE}/roles?limit=2&cursor=${first.body.nextCursor}`, { token: admin })
      expect(second.body.data).toHaveLength(1)
      expect(second.body.nextCursor).toBeNull()
      const keys = [...first.body.data, ...second.body.data].map((r: { key: string }) => r.key)
      expect(new Set(keys)).toEqual(new Set(['admin', 'role-a', 'role-b']))
    })

    it('limit out of range: 400', async () => {
      expect((await callJson(`${BASE}/roles?limit=1000`, { token: admin })).status).toBe(400)
    })
  })

  describe("a role's permissions", () => {
    it('adds, lists, replaces and removes permissions', async () => {
      const ids = await permissionIds()
      const roleId = await createRole('auditor')

      const added = await callJson(`${BASE}/roles/${roleId}/permissions`, {
        method: 'POST',
        token: admin,
        body: { permissionId: ids['access-control:read'] },
      })
      expect(added.status).toBe(201)
      expect(added.body.permissions.map((p: { key: string }) => p.key)).toEqual(['access-control:read'])

      const replaced = await callJson(`${BASE}/roles/${roleId}/permissions`, {
        method: 'PUT',
        token: admin,
        body: { permissionIds: [ids['access-control:read'], ids['access-control:write']] },
      })
      expect(replaced.body.permissions.map((p: { key: string }) => p.key)).toEqual(['access-control:read', 'access-control:write'])

      const listed = await callJson(`${BASE}/roles/${roleId}/permissions`, { token: admin })
      expect(listed.body.data).toHaveLength(2)

      const path = `${BASE}/roles/${roleId}/permissions/${ids['access-control:write']}`
      expect((await callJson(path, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(path, { method: 'DELETE', token: admin })).status).toBe(404)
    })

    it("permission that doesn't exist: 404", async () => {
      const roleId = await createRole('x-role')
      const res = await callJson(`${BASE}/roles/${roleId}/permissions`, {
        method: 'PUT',
        token: admin,
        body: { permissionIds: [RANDOM_UUID] },
      })
      expect(res.status).toBe(404)
    })
  })

  describe('catalog and permissions', () => {
    it("returns the code's catalog", async () => {
      const res = await callJson(`${BASE}/permissions/catalog`, { token: admin })
      expect(res.body.data.map((p: { key: string }) => p.key)).toEqual([
        '*',
        'access-control:read',
        'access-control:write',
        'tareas:read',
        'tareas:write',
      ])
    })

    it('sync is idempotent', async () => {
      const first = await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: admin })
      const second = await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: admin })
      expect(first.status).toBe(200)
      expect(second.body.data.map((p: { id: string }) => p.id).sort()).toEqual(first.body.data.map((p: { id: string }) => p.id).sort())
    })

    it('creates, updates and deletes a permission outside the catalog', async () => {
      const created = await callJson(`${BASE}/permissions`, {
        method: 'POST',
        token: admin,
        body: { key: 'reports:read', description: 'Ver reportes' },
      })
      expect(created.status).toBe(201)
      const id = created.body.id

      const patched = await callJson(`${BASE}/permissions/${id}`, {
        method: 'PATCH',
        token: admin,
        body: { description: 'Ver reportes del mes' },
      })
      expect(patched.body.description).toBe('Ver reportes del mes')

      expect((await callJson(`${BASE}/permissions/${id}`, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(`${BASE}/permissions/${id}`, { token: admin })).status).toBe(404)
    })

    it('key with an invalid format: 400; duplicate: 409', async () => {
      expect((await callJson(`${BASE}/permissions`, { method: 'POST', token: admin, body: { key: 'no-action' } })).status).toBe(400)
      expect((await callJson(`${BASE}/permissions`, { method: 'POST', token: admin, body: { key: 'access-control:read' } })).status).toBe(
        409,
      )
    })

    it("catalog permissions can't be deleted: 409", async () => {
      const ids = await permissionIds()
      const res = await callJson(`${BASE}/permissions/${ids['access-control:read']}`, { method: 'DELETE', token: admin })
      expect(res.status).toBe(409)
    })
  })

  describe("users' roles", () => {
    it('assigns roles and the user gets their permissions', async () => {
      const roleId = await createRole('reader', ['access-control:read'])
      await grant('u-person', roleId)

      const roles = await callJson(`${BASE}/users/u-person/roles`, { token: admin })
      expect(roles.body.data).toHaveLength(1)
      expect(roles.body.data[0]).toMatchObject({ key: 'reader', assignedBy: TEST_ADMIN_ID })

      const access = await callJson(`${BASE}/users/u-person/permissions`, { token: admin })
      expect(access.body).toEqual({ userId: 'u-person', roles: ['reader'], permissions: ['access-control:read'] })

      const me = await callJson('/v1/auth/me', { token: await signToken('u-person') })
      expect(me.body.permissions).toEqual(['access-control:read'])
    })

    it("replaces, removes and lists a role's users", async () => {
      const a = await createRole('role-a')
      const b = await createRole('role-b')
      await grant('u-1', a)

      const replaced = await callJson(`${BASE}/users/u-1/roles`, { method: 'PUT', token: admin, body: { roleIds: [b] } })
      expect(replaced.status).toBe(200)
      expect(replaced.body.data.map((r: { key: string }) => r.key)).toEqual(['role-b'])

      await grant('u-2', b)
      await grant('u-3', b)
      const page = await callJson(`${BASE}/roles/${b}/users?limit=2`, { token: admin })
      expect(page.body.data.map((u: { userId: string }) => u.userId)).toEqual(['u-1', 'u-2'])
      const next = await callJson(`${BASE}/roles/${b}/users?limit=2&cursor=${page.body.nextCursor}`, { token: admin })
      expect(next.body.data.map((u: { userId: string }) => u.userId)).toEqual(['u-3'])

      expect((await callJson(`${BASE}/users/u-1/roles/${b}`, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(`${BASE}/users/u-1/roles/${b}`, { method: 'DELETE', token: admin })).status).toBe(404)
    })

    it("role that doesn't exist: 400 when replacing, 404 when assigning", async () => {
      expect((await callJson(`${BASE}/users/u-1/roles`, { method: 'PUT', token: admin, body: { roleIds: [RANDOM_UUID] } })).status).toBe(
        400,
      )
      expect((await callJson(`${BASE}/users/u-1/roles`, { method: 'POST', token: admin, body: { roleId: RANDOM_UUID } })).status).toBe(404)
    })

    it('deleting a role removes it from its users', async () => {
      const roleId = await createRole('temporary')
      await grant('u-1', roleId)
      await callJson(`${BASE}/roles/${roleId}`, { method: 'DELETE', token: admin })
      expect((await callJson(`${BASE}/users/u-1/roles`, { token: admin })).body.data).toEqual([])
    })
  })

  describe('rules against privilege escalation', () => {
    let writer: string

    beforeEach(async () => {
      await grant('u-editor', await createRole('editor', ['access-control:read', 'access-control:write']))
      writer = await signToken('u-editor')
    })

    it('nobody changes their own roles: 403', async () => {
      const own = await callJson(`${BASE}/users/${TEST_ADMIN_ID}/roles`, { method: 'PUT', token: admin, body: { roleIds: [] } })
      expect(own.status).toBe(403)
      const res = await callJson(`${BASE}/users/u-editor/roles`, { method: 'PUT', token: writer, body: { roleIds: [] } })
      expect(res.status).toBe(403)
    })

    it("can't grant the admin role without having the wildcard: 403", async () => {
      const res = await callJson(`${BASE}/users/u-other/roles`, { method: 'POST', token: writer, body: { roleId: await adminRoleId() } })
      expect(res.status).toBe(403)
    })

    it("can't put a permission it doesn't have on a role: 403", async () => {
      const ids = await permissionIds()
      const roleId = await createRole('new')
      const res = await callJson(`${BASE}/roles/${roleId}/permissions`, { method: 'POST', token: writer, body: { permissionId: ids['*'] } })
      expect(res.status).toBe(403)
    })

    it("can't sync the catalog without the wildcard: 403", async () => {
      expect((await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: writer })).status).toBe(403)
    })

    it('can grant roles with permissions it has', async () => {
      const reader = await createRole('reader', ['access-control:read'])
      const res = await callJson(`${BASE}/users/u-other/roles`, { method: 'POST', token: writer, body: { roleId: reader } })
      expect(res.status).toBe(201)
    })
  })
})
