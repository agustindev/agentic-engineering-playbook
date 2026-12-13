import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callJson, grantPermissions, hasTestDb, mockNeonAuth, resetAccessControl, signToken } from './helpers.ts'

const BASE = '/v1/tareas'
const RANDOM_UUID = '01900000-0000-7000-8000-000000000000'

afterEach(() => vi.restoreAllMocks())

describe('tareas sin auth', () => {
  beforeEach(() => {
    mockNeonAuth()
  })

  it.each([
    ['GET', ''],
    ['POST', ''],
    ['GET', `/${RANDOM_UUID}`],
    ['PATCH', `/${RANDOM_UUID}`],
    ['DELETE', `/${RANDOM_UUID}`],
  ])('%s /v1/tareas%s sin token: 401', async (method, path) => {
    const res = await callJson(`${BASE}${path}`, { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('token de otro emisor: 401', async () => {
    const token = await signToken('u1', { issuer: 'https://otro.test.local' })
    expect((await callJson(BASE, { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('tareas (con base)', () => {
  // Un usuario nuevo por test: las tareas tienen RLS forzado y no se borran entre tests.
  let user: string
  let token: string

  beforeEach(async () => {
    mockNeonAuth()
    await resetAccessControl()
    user = `u-${crypto.randomUUID()}`
    await grantPermissions(user, ['tareas:read', 'tareas:write'])
    token = await signToken(user)
  })

  const crear = (body: unknown, as = token) => callJson(BASE, { method: 'POST', token: as, body })

  it('crea, lee, edita y borra una tarea', async () => {
    const created = await crear({ titulo: '  Primera tarea  ' })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ titulo: 'Primera tarea', estado: 'pendiente', ownerId: user })

    const id = created.body.id
    expect((await callJson(`${BASE}/${id}`, { token })).body.titulo).toBe('Primera tarea')

    const patched = await callJson(`${BASE}/${id}`, { method: 'PATCH', token, body: { estado: 'hecha' } })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({ titulo: 'Primera tarea', estado: 'hecha' })

    expect((await callJson(`${BASE}/${id}`, { method: 'DELETE', token })).status).toBe(204)
    expect((await callJson(`${BASE}/${id}`, { token })).status).toBe(404)
  })

  it('lista con paginación por cursor y filtro por estado', async () => {
    await crear({ titulo: 'a' })
    await crear({ titulo: 'b', estado: 'en_curso' })
    await crear({ titulo: 'c' })

    const first = await callJson(`${BASE}?limit=2`, { token })
    expect(first.body.data.map((t: { titulo: string }) => t.titulo)).toEqual(['a', 'b'])
    const second = await callJson(`${BASE}?limit=2&cursor=${first.body.nextCursor}`, { token })
    expect(second.body.data.map((t: { titulo: string }) => t.titulo)).toEqual(['c'])
    expect(second.body.nextCursor).toBeNull()

    const enCurso = await callJson(`${BASE}?estado=en_curso`, { token })
    expect(enCurso.body.data.map((t: { titulo: string }) => t.titulo)).toEqual(['b'])
  })

  it('las tareas de otro usuario no se ven ni se tocan: 404', async () => {
    const otro = `u-${crypto.randomUUID()}`
    await grantPermissions(otro, ['tareas:read', 'tareas:write'])
    const ajena = await crear({ titulo: 'de otro' }, await signToken(otro))

    expect((await callJson(BASE, { token })).body.data).toEqual([])
    expect((await callJson(`${BASE}/${ajena.body.id}`, { token })).status).toBe(404)
    expect((await callJson(`${BASE}/${ajena.body.id}`, { method: 'PATCH', token, body: { titulo: 'x' } })).status).toBe(404)
    expect((await callJson(`${BASE}/${ajena.body.id}`, { method: 'DELETE', token })).status).toBe(404)
  })

  it.each([[{}], [{ titulo: '' }], [{ titulo: 'x', estado: 'otro' }], [{ titulo: 'x', extra: 1 }], [{ titulo: 'x'.repeat(201) }]])(
    'body inválido %j: 400',
    async (body) => {
      const res = await crear(body)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('validation_error')
    },
  )

  it('PATCH vacío o id que no es UUID: 400', async () => {
    const { body } = await crear({ titulo: 'x' })
    expect((await callJson(`${BASE}/${body.id}`, { method: 'PATCH', token, body: {} })).status).toBe(400)
    expect((await callJson(`${BASE}/123`, { token })).status).toBe(400)
  })

  it('sin permiso tareas:write puede leer pero no crear: 403', async () => {
    const lector = `u-${crypto.randomUUID()}`
    await grantPermissions(lector, ['tareas:read'])
    const lectorToken = await signToken(lector)
    expect((await callJson(BASE, { token: lectorToken })).status).toBe(200)
    expect((await crear({ titulo: 'x' }, lectorToken)).status).toBe(403)
  })

  it('usuario sin roles: 403', async () => {
    expect((await callJson(BASE, { token: await signToken('u-sin-roles') })).status).toBe(403)
  })
})
