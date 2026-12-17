import { afterEach, describe, expect, it, vi } from 'vitest'
import { NEON_PROJECTS } from '../src/lib/neon.ts'
import { call, callJson, hasTestDb, mockNeonAuth, signToken } from './helpers.ts'

afterEach(() => vi.restoreAllMocks())

describe('app', () => {
  it("unknown route without a session: 401, like any /v1 route (doesn't reveal what exists)", async () => {
    const res = await callJson('/v1/does-not-exist')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('unknown route outside /v1: 404 in the standard error format', async () => {
    const res = await callJson('/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'not_found', message: 'Ruta no encontrada' } })
  })

  it.runIf(hasTestDb)('unknown route with a session: 404 in the standard error format', async () => {
    mockNeonAuth()
    const res = await callJson('/v1/does-not-exist', { token: await signToken('u1') })
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'not_found', message: 'Ruta no encontrada' } })
  })

  it('body too large: 413', async () => {
    const res = await callJson('/v1/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'a@b.com', password: 'x'.repeat(200 * 1024) },
    })
    expect(res.status).toBe(413)
    expect(res.body.error.code).toBe('payload_too_large')
  })

  it('adds security headers and a request id', async () => {
    const res = await call('/v1/does-not-exist')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-request-id')).toBeTruthy()
  })

  describe('CORS', () => {
    const preflight = (origin: string) =>
      call('/v1/auth/sign-in/email', {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST' },
      })

    it('accepts an allowlisted origin, with credentials', async () => {
      const res = await preflight('http://localhost:5173')
      expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
      expect(res.headers.get('access-control-allow-credentials')).toBe('true')
    })

    it("doesn't accept an origin outside the allowlist", async () => {
      const res = await preflight('https://other.example.com')
      expect(res.headers.get('access-control-allow-origin')).toBeNull()
    })
  })

  describe.runIf(hasTestDb)('health (with database)', () => {
    it('responds 200 with database, auth, site and backoffice up, and reports the environment', async () => {
      mockNeonAuth()
      const res = await callJson('/health')
      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({
        ok: true,
        env: 'test',
        checks: {
          db: { ok: true, database: expect.any(String) },
          auth: { ok: true, status: 200 },
          site: { ok: true, status: 200 },
          backoffice: { ok: true, status: 200 },
        },
      })
    })

    it("in prod it fails if the database isn't the prod project's", async () => {
      mockNeonAuth()
      const res = await callJson('/health', { env: { APP_ENV: 'prod' } })
      expect(res.status).toBe(503)
      expect(res.body.checks.db).toMatchObject({ ok: false, error: expect.stringContaining('no de prod') })
    })

    it("responds 503 with the status if site isn't working", async () => {
      mockNeonAuth()
      const down = { fetch: async () => new Response('error', { status: 502 }) } as unknown as Fetcher
      const res = await callJson('/health', { env: { SITE: down } })
      expect(res.status).toBe(503)
      expect(res.body).toMatchObject({
        ok: false,
        checks: { db: { ok: true }, site: { ok: false, status: 502 }, backoffice: { ok: true, status: 200 } },
      })
    })
  })

  describe.skipIf(hasTestDb)('health (without database)', () => {
    it("responds 503 with details if the database doesn't respond", async () => {
      mockNeonAuth()
      const res = await callJson('/health')
      expect(res.status).toBe(503)
      expect(res.body).toMatchObject({ ok: false, env: 'test', checks: { db: { ok: false } } })
    })

    it('probes site and backoffice and returns the status of each', async () => {
      mockNeonAuth()
      const res = await callJson('/health')
      expect(res.body.checks).toMatchObject({
        site: { ok: true, status: 200 },
        backoffice: { ok: true, status: 200 },
      })
    })

    it('flags backoffice as down with its status', async () => {
      mockNeonAuth()
      const down = { fetch: async () => new Response('error', { status: 500 }) } as unknown as Fetcher
      const res = await callJson('/health', { env: { BACKOFFICE: down } })
      expect(res.status).toBe(503)
      expect(res.body.checks.backoffice).toMatchObject({ ok: false, status: 500 })
    })

    it('locally it probes database and auth, not site or backoffice', async () => {
      mockNeonAuth()
      const res = await callJson('/health', { env: { APP_ENV: 'local' } })
      expect(Object.keys(res.body.checks)).toEqual(['db', 'auth'])
    })

    it('flags Neon Auth as down with its status', async () => {
      mockNeonAuth(() => new Response('error', { status: 502 }))
      const res = await callJson('/health')
      expect(res.status).toBe(503)
      expect(res.body.checks.auth).toMatchObject({ ok: false, status: 502 })
    })

    it("reports auth's Neon project and fails if it isn't the environment's", async () => {
      const prod = NEON_PROJECTS.find((p) => p.env === 'prod')!
      const prodAuth = `https://${prod.endpointId}.neonauth.region.neon.tech/neondb/auth`
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ ok: true }))
      const res = await callJson('/health', { env: { APP_ENV: 'dev', NEON_AUTH_URL: prodAuth } })
      expect(res.body.checks.auth).toMatchObject({
        ok: false,
        project: prod.name,
        env: 'prod',
        error: `es de ${prod.name}, no de dev`,
      })
    })

    it('shows the Worker version', async () => {
      mockNeonAuth()
      const meta = { id: 'version-123', tag: 'abc1234', timestamp: '2026-12-13T01:00:00Z' }
      const res = await callJson('/health', { env: { CF_VERSION_METADATA: meta } })
      expect(res.body.version).toMatchObject({ id: 'version-123', created: '2026-12-13T01:00:00Z' })
      expect(res.body.version).not.toHaveProperty('tag')
      expect(res.body.version).toHaveProperty('app')
    })

    it("isn't under /v1: there it's just another route, which requires a session", async () => {
      expect((await callJson('/v1/health')).status).toBe(401)
    })
  })
})
