import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callJson, grantPermissions, hasTestDb, mockNeonAuth, resetAccessControl, signToken } from './helpers.ts'

const BASE = '/v1/tasks'
const RANDOM_UUID = '01900000-0000-7000-8000-000000000000'

afterEach(() => vi.restoreAllMocks())

describe('tasks without auth', () => {
  beforeEach(() => {
    mockNeonAuth()
  })

  it.each([
    ['GET', ''],
    ['POST', ''],
    ['GET', `/${RANDOM_UUID}`],
    ['PATCH', `/${RANDOM_UUID}`],
    ['DELETE', `/${RANDOM_UUID}`],
  ])('%s /v1/tasks%s without a token: 401', async (method, path) => {
    const res = await callJson(`${BASE}${path}`, { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('token from another issuer: 401', async () => {
    const token = await signToken('u1', { issuer: 'https://other.test.local' })
    expect((await callJson(BASE, { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('tasks (with database)', () => {
  // A new user per test: tasks have forced RLS and aren't deleted between tests.
  let user: string
  let token: string

  beforeEach(async () => {
    mockNeonAuth()
    await resetAccessControl()
    user = `u-${crypto.randomUUID()}`
    await grantPermissions(user, ['tareas:read', 'tareas:write'])
    token = await signToken(user)
  })

  const create = (body: unknown, as = token) => callJson(BASE, { method: 'POST', token: as, body })

  it('creates, reads, updates and deletes a task', async () => {
    const created = await create({ title: '  Primera tarea  ' })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ title: 'Primera tarea', status: 'pendiente', ownerId: user })

    const id = created.body.id
    expect((await callJson(`${BASE}/${id}`, { token })).body.title).toBe('Primera tarea')

    const patched = await callJson(`${BASE}/${id}`, { method: 'PATCH', token, body: { status: 'hecha' } })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({ title: 'Primera tarea', status: 'hecha' })

    expect((await callJson(`${BASE}/${id}`, { method: 'DELETE', token })).status).toBe(204)
    expect((await callJson(`${BASE}/${id}`, { token })).status).toBe(404)
  })

  it('lists with cursor pagination and a status filter', async () => {
    await create({ title: 'a' })
    await create({ title: 'b', status: 'en_curso' })
    await create({ title: 'c' })

    const first = await callJson(`${BASE}?limit=2`, { token })
    expect(first.body.data.map((t: { title: string }) => t.title)).toEqual(['a', 'b'])
    const second = await callJson(`${BASE}?limit=2&cursor=${first.body.nextCursor}`, { token })
    expect(second.body.data.map((t: { title: string }) => t.title)).toEqual(['c'])
    expect(second.body.nextCursor).toBeNull()

    const inProgress = await callJson(`${BASE}?status=en_curso`, { token })
    expect(inProgress.body.data.map((t: { title: string }) => t.title)).toEqual(['b'])
  })

  it("another user's tasks can't be seen or touched: 404", async () => {
    const other = `u-${crypto.randomUUID()}`
    await grantPermissions(other, ['tareas:read', 'tareas:write'])
    const othersTask = await create({ title: 'de otro' }, await signToken(other))

    expect((await callJson(BASE, { token })).body.data).toEqual([])
    expect((await callJson(`${BASE}/${othersTask.body.id}`, { token })).status).toBe(404)
    expect((await callJson(`${BASE}/${othersTask.body.id}`, { method: 'PATCH', token, body: { title: 'x' } })).status).toBe(404)
    expect((await callJson(`${BASE}/${othersTask.body.id}`, { method: 'DELETE', token })).status).toBe(404)
  })

  it.each([[{}], [{ title: '' }], [{ title: 'x', status: 'otro' }], [{ title: 'x', extra: 1 }], [{ title: 'x'.repeat(201) }]])(
    'invalid body %j: 400',
    async (body) => {
      const res = await create(body)
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('validation_error')
    },
  )

  it('empty PATCH or an id that is not a UUID: 400', async () => {
    const { body } = await create({ title: 'x' })
    expect((await callJson(`${BASE}/${body.id}`, { method: 'PATCH', token, body: {} })).status).toBe(400)
    expect((await callJson(`${BASE}/123`, { token })).status).toBe(400)
  })

  it('without the tareas:write permission it can read but not create: 403', async () => {
    const reader = `u-${crypto.randomUUID()}`
    await grantPermissions(reader, ['tareas:read'])
    const readerToken = await signToken(reader)
    expect((await callJson(BASE, { token: readerToken })).status).toBe(200)
    expect((await create({ title: 'x' }, readerToken)).status).toBe(403)
  })

  it('user without roles: 403', async () => {
    expect((await callJson(BASE, { token: await signToken('u-no-roles') })).status).toBe(403)
  })
})
