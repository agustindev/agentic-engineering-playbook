import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_BOOTSTRAP_ADMIN_ID } from './constants.ts'
import { callJson, hasTestDb, mockNeonAuth, resetAccessControl, signToken } from './helpers.ts'

const BASE = '/v1/access-control'
const RANDOM_UUID = '01900000-0000-7000-8000-000000000000'

afterEach(() => vi.restoreAllMocks())

describe('access-control sin auth', () => {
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
  ])('%s %s sin token: 401', async (method, path) => {
    const res = await callJson(`${BASE}${path}`, { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('token vencido: 401', async () => {
    const token = await signToken(TEST_BOOTSTRAP_ADMIN_ID, { expiresIn: Math.floor(Date.now() / 1000) - 60 })
    expect((await callJson(`${BASE}/roles`, { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('access-control (con base)', () => {
  let admin: string

  /** Ids de los permisos guardados, por clave. */
  async function permissionIds() {
    const res = await callJson(`${BASE}/permissions?limit=100`, { token: admin })
    return Object.fromEntries(res.body.data.map((p: { key: string; id: string }) => [p.key, p.id])) as Record<string, string>
  }

  /** Crea un rol con permisos (como admin) y devuelve su id. */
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

  /** Da un rol a un usuario (como admin). */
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
    admin = await signToken(TEST_BOOTSTRAP_ADMIN_ID)
  })

  describe('permisos para usar el controller', () => {
    it('usuario sin permisos: 403 al leer', async () => {
      const res = await callJson(`${BASE}/roles`, { token: await signToken('u-nadie') })
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('forbidden')
    })

    it('con access-control:read lee pero no escribe', async () => {
      await grant('u-lector', await createRole('lector', ['access-control:read']))
      const token = await signToken('u-lector')
      expect((await callJson(`${BASE}/roles`, { token })).status).toBe(200)
      expect((await callJson(`${BASE}/roles`, { method: 'POST', token, body: { key: 'otro', name: 'Otro' } })).status).toBe(403)
    })
  })

  describe('roles', () => {
    it('lista el rol de sistema admin con el permiso comodín', async () => {
      const res = await callJson(`${BASE}/roles`, { token: admin })
      expect(res.status).toBe(200)
      const role = res.body.data.find((r: { key: string }) => r.key === 'admin')
      expect(role).toMatchObject({ isSystem: true, permissions: [{ key: '*' }] })
      expect(res.body.nextCursor).toBeNull()
    })

    it('crea, lee, edita y borra un rol', async () => {
      const created = await callJson(`${BASE}/roles`, {
        method: 'POST',
        token: admin,
        body: { key: 'soporte', name: 'Soporte', description: 'Atención a clientes' },
      })
      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({ key: 'soporte', name: 'Soporte', isSystem: false, permissions: [] })

      const id = created.body.id
      expect((await callJson(`${BASE}/roles/${id}`, { token: admin })).body.name).toBe('Soporte')

      const patched = await callJson(`${BASE}/roles/${id}`, { method: 'PATCH', token: admin, body: { name: 'Soporte y ventas' } })
      expect(patched.status).toBe(200)
      expect(patched.body).toMatchObject({ name: 'Soporte y ventas', description: 'Atención a clientes' })

      expect((await callJson(`${BASE}/roles/${id}`, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(`${BASE}/roles/${id}`, { token: admin })).status).toBe(404)
    })

    it('clave repetida: 409', async () => {
      await createRole('operador')
      const res = await callJson(`${BASE}/roles`, { method: 'POST', token: admin, body: { key: 'operador', name: 'Otro' } })
      expect(res.status).toBe(409)
    })

    it.each([[{ key: 'Con Mayúsculas', name: 'x' }], [{ key: 'ok', name: '' }], [{ key: 'ok', name: 'x', extra: true }]])(
      'body inválido %j: 400',
      async (body) => {
        expect((await callJson(`${BASE}/roles`, { method: 'POST', token: admin, body })).status).toBe(400)
      },
    )

    it('PATCH vacío: 400', async () => {
      const id = await createRole('vacio')
      expect((await callJson(`${BASE}/roles/${id}`, { method: 'PATCH', token: admin, body: {} })).status).toBe(400)
    })

    it('id que no es UUID: 400; UUID que no existe: 404', async () => {
      expect((await callJson(`${BASE}/roles/123`, { token: admin })).status).toBe(400)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { token: admin })).status).toBe(404)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { method: 'PATCH', token: admin, body: { name: 'x' } })).status).toBe(404)
      expect((await callJson(`${BASE}/roles/${RANDOM_UUID}`, { method: 'DELETE', token: admin })).status).toBe(404)
    })

    it('el rol de sistema no se borra ni cambia sus permisos: 409', async () => {
      const id = await adminRoleId()
      expect((await callJson(`${BASE}/roles/${id}`, { method: 'DELETE', token: admin })).status).toBe(409)
      expect((await callJson(`${BASE}/roles/${id}/permissions`, { method: 'PUT', token: admin, body: { permissionIds: [] } })).status).toBe(
        409,
      )
    })

    it('pagina por cursor', async () => {
      await createRole('rol-a')
      await createRole('rol-b')
      const first = await callJson(`${BASE}/roles?limit=2`, { token: admin })
      expect(first.body.data).toHaveLength(2)
      expect(first.body.nextCursor).toBeTruthy()
      const second = await callJson(`${BASE}/roles?limit=2&cursor=${first.body.nextCursor}`, { token: admin })
      expect(second.body.data).toHaveLength(1)
      expect(second.body.nextCursor).toBeNull()
      const keys = [...first.body.data, ...second.body.data].map((r: { key: string }) => r.key)
      expect(new Set(keys)).toEqual(new Set(['admin', 'rol-a', 'rol-b']))
    })

    it('limit fuera de rango: 400', async () => {
      expect((await callJson(`${BASE}/roles?limit=1000`, { token: admin })).status).toBe(400)
    })
  })

  describe('permisos de un rol', () => {
    it('agrega, lista, reemplaza y saca permisos', async () => {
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

    it('permiso que no existe: 404', async () => {
      const roleId = await createRole('x-rol')
      const res = await callJson(`${BASE}/roles/${roleId}/permissions`, {
        method: 'PUT',
        token: admin,
        body: { permissionIds: [RANDOM_UUID] },
      })
      expect(res.status).toBe(404)
    })
  })

  describe('catálogo y permisos', () => {
    it('devuelve el catálogo del código', async () => {
      const res = await callJson(`${BASE}/permissions/catalog`, { token: admin })
      expect(res.body.data.map((p: { key: string }) => p.key)).toEqual([
        '*',
        'access-control:read',
        'access-control:write',
        'tareas:read',
        'tareas:write',
      ])
    })

    it('sync es idempotente', async () => {
      const first = await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: admin })
      const second = await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: admin })
      expect(first.status).toBe(200)
      expect(second.body.data.map((p: { id: string }) => p.id).sort()).toEqual(first.body.data.map((p: { id: string }) => p.id).sort())
    })

    it('crea, edita y borra un permiso fuera del catálogo', async () => {
      const created = await callJson(`${BASE}/permissions`, {
        method: 'POST',
        token: admin,
        body: { key: 'reportes:read', description: 'Ver reportes' },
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

    it('clave con formato inválido: 400; repetida: 409', async () => {
      expect((await callJson(`${BASE}/permissions`, { method: 'POST', token: admin, body: { key: 'sin-accion' } })).status).toBe(400)
      expect((await callJson(`${BASE}/permissions`, { method: 'POST', token: admin, body: { key: 'access-control:read' } })).status).toBe(
        409,
      )
    })

    it('los permisos del catálogo no se borran: 409', async () => {
      const ids = await permissionIds()
      const res = await callJson(`${BASE}/permissions/${ids['access-control:read']}`, { method: 'DELETE', token: admin })
      expect(res.status).toBe(409)
    })
  })

  describe('roles de usuarios', () => {
    it('asigna roles y el usuario obtiene sus permisos', async () => {
      const roleId = await createRole('lector', ['access-control:read'])
      await grant('u-persona', roleId)

      const roles = await callJson(`${BASE}/users/u-persona/roles`, { token: admin })
      expect(roles.body.data).toHaveLength(1)
      expect(roles.body.data[0]).toMatchObject({ key: 'lector', assignedBy: TEST_BOOTSTRAP_ADMIN_ID })

      const access = await callJson(`${BASE}/users/u-persona/permissions`, { token: admin })
      expect(access.body).toEqual({ userId: 'u-persona', roles: ['lector'], permissions: ['access-control:read'] })

      const me = await callJson('/v1/auth/me', { token: await signToken('u-persona') })
      expect(me.body.permissions).toEqual(['access-control:read'])
    })

    it('reemplaza, saca y lista usuarios de un rol', async () => {
      const a = await createRole('rol-a')
      const b = await createRole('rol-b')
      await grant('u-1', a)

      const replaced = await callJson(`${BASE}/users/u-1/roles`, { method: 'PUT', token: admin, body: { roleIds: [b] } })
      expect(replaced.status).toBe(200)
      expect(replaced.body.data.map((r: { key: string }) => r.key)).toEqual(['rol-b'])

      await grant('u-2', b)
      await grant('u-3', b)
      const page = await callJson(`${BASE}/roles/${b}/users?limit=2`, { token: admin })
      expect(page.body.data.map((u: { userId: string }) => u.userId)).toEqual(['u-1', 'u-2'])
      const next = await callJson(`${BASE}/roles/${b}/users?limit=2&cursor=${page.body.nextCursor}`, { token: admin })
      expect(next.body.data.map((u: { userId: string }) => u.userId)).toEqual(['u-3'])

      expect((await callJson(`${BASE}/users/u-1/roles/${b}`, { method: 'DELETE', token: admin })).status).toBe(204)
      expect((await callJson(`${BASE}/users/u-1/roles/${b}`, { method: 'DELETE', token: admin })).status).toBe(404)
    })

    it('rol que no existe: 400 al reemplazar, 404 al asignar', async () => {
      expect((await callJson(`${BASE}/users/u-1/roles`, { method: 'PUT', token: admin, body: { roleIds: [RANDOM_UUID] } })).status).toBe(
        400,
      )
      expect((await callJson(`${BASE}/users/u-1/roles`, { method: 'POST', token: admin, body: { roleId: RANDOM_UUID } })).status).toBe(404)
    })

    it('borrar un rol lo saca de sus usuarios', async () => {
      const roleId = await createRole('temporal')
      await grant('u-1', roleId)
      await callJson(`${BASE}/roles/${roleId}`, { method: 'DELETE', token: admin })
      expect((await callJson(`${BASE}/users/u-1/roles`, { token: admin })).body.data).toEqual([])
    })
  })

  describe('reglas contra escalar privilegios', () => {
    let writer: string

    beforeEach(async () => {
      await grant('u-editor', await createRole('editor', ['access-control:read', 'access-control:write']))
      writer = await signToken('u-editor')
    })

    it('nadie cambia sus propios roles: 403', async () => {
      const own = await callJson(`${BASE}/users/${TEST_BOOTSTRAP_ADMIN_ID}/roles`, { method: 'PUT', token: admin, body: { roleIds: [] } })
      expect(own.status).toBe(403)
      const res = await callJson(`${BASE}/users/u-editor/roles`, { method: 'PUT', token: writer, body: { roleIds: [] } })
      expect(res.status).toBe(403)
    })

    it('no puede dar el rol admin sin tener el comodín: 403', async () => {
      const res = await callJson(`${BASE}/users/u-otro/roles`, { method: 'POST', token: writer, body: { roleId: await adminRoleId() } })
      expect(res.status).toBe(403)
    })

    it('no puede poner en un rol un permiso que no tiene: 403', async () => {
      const ids = await permissionIds()
      const roleId = await createRole('nuevo')
      const res = await callJson(`${BASE}/roles/${roleId}/permissions`, { method: 'POST', token: writer, body: { permissionId: ids['*'] } })
      expect(res.status).toBe(403)
    })

    it('no puede sincronizar el catálogo sin el comodín: 403', async () => {
      expect((await callJson(`${BASE}/permissions/sync`, { method: 'POST', token: writer })).status).toBe(403)
    })

    it('sí puede dar roles con permisos que tiene', async () => {
      const lector = await createRole('lector', ['access-control:read'])
      const res = await callJson(`${BASE}/users/u-otro/roles`, { method: 'POST', token: writer, body: { roleId: lector } })
      expect(res.status).toBe(201)
    })
  })
})
