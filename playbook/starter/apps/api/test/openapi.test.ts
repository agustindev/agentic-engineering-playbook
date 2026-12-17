import { afterEach, describe, expect, it, vi } from 'vitest'
import { call, callJson, mockNeonAuth } from './helpers.ts'

afterEach(() => vi.restoreAllMocks())

describe('GET /v1/openapi.json', () => {
  it("publishes the controllers' OpenAPI 3.1 contract", async () => {
    const res = await callJson('/v1/openapi.json')
    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe('3.1.0')
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining([
        '/auth/sign-in/email',
        '/auth/me',
        '/access-control/roles',
        '/access-control/roles/{roleId}',
        '/access-control/users/{userId}/roles',
        '/tasks',
        '/tasks/{id}',
      ]),
    )
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' })
  })

  it('every access-control route requires Bearer and documents 401 and 403', async () => {
    const { body } = await callJson('/v1/openapi.json')
    const operations = Object.entries(body.paths as Record<string, Record<string, any>>)
      .filter(([path]) => path.startsWith('/access-control'))
      .flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })))
    expect(operations.length).toBe(22)
    for (const { path, method, op } of operations) {
      expect(op.security, `${method} ${path}`).toEqual([{ bearerAuth: [] }])
      expect(Object.keys(op.responses), `${method} ${path}`).toEqual(expect.arrayContaining(['401', '403']))
    }
  })

  it('every tasks route requires Bearer and documents 401 and 403', async () => {
    const { body } = await callJson('/v1/openapi.json')
    const operations = Object.entries(body.paths as Record<string, Record<string, any>>)
      .filter(([path]) => path.startsWith('/tasks'))
      .flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })))
    expect(operations.map(({ method, path }) => `${method} ${path}`).sort()).toEqual([
      'delete /tasks/{id}',
      'get /tasks',
      'get /tasks/{id}',
      'patch /tasks/{id}',
      'post /tasks',
    ])
    for (const { path, method, op } of operations) {
      expect(op.security, `${method} ${path}`).toEqual([{ bearerAuth: [] }])
      expect(Object.keys(op.responses), `${method} ${path}`).toEqual(expect.arrayContaining(['401', '403']))
    }
  })

  it('the login routes are public', async () => {
    const { body } = await callJson('/v1/openapi.json')
    expect(body.paths['/auth/sign-in/email'].post.security).toBeUndefined()
    expect(body.paths['/auth/me'].get.security).toEqual([{ bearerAuth: [] }])
  })
})

describe('GET /v1/docs', () => {
  it('outside prod it serves the API reference', async () => {
    const res = await call('/v1/docs')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
  })

  it("doesn't exist in prod", async () => {
    expect((await call('/v1/docs', { env: { APP_ENV: 'prod' } })).status).toBe(404)
  })
})

describe('auth rate limit', () => {
  const attempt = (ip: string) =>
    callJson('/v1/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'persona@test.local', password: 'mala' },
      headers: { 'cf-connecting-ip': ip },
    })

  it('after 10 attempts per minute from the same IP: 429, without calling Neon Auth', async () => {
    const fetchSpy = mockNeonAuth(() => Response.json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'x' }, { status: 401 }))
    for (let i = 0; i < 10; i++) expect((await attempt('203.0.113.10')).status).toBe(401)
    const blocked = await attempt('203.0.113.10')
    expect(blocked.status).toBe(429)
    expect(blocked.body.error.code).toBe('rate_limited')
    expect(fetchSpy).toHaveBeenCalledTimes(10)
    // Another IP isn't blocked.
    expect((await attempt('203.0.113.20')).status).toBe(401)
  })
})
