import { afterEach, describe, expect, it, vi } from 'vitest'
import { NEON_PROJECTS } from '../src/lib/neon.ts'
import { call, callJson, hasTestDb, mockNeonAuth, signToken } from './helpers.ts'

afterEach(() => vi.restoreAllMocks())

describe('app', () => {
  it('ruta inexistente sin sesión: 401, como cualquier ruta de /v1 (no dice qué existe)', async () => {
    const res = await callJson('/v1/no-existe')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('ruta inexistente fuera de /v1: 404 con el formato de error estándar', async () => {
    const res = await callJson('/no-existe')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'not_found', message: 'Ruta no encontrada' } })
  })

  it.runIf(hasTestDb)('ruta inexistente con sesión: 404 con el formato de error estándar', async () => {
    mockNeonAuth()
    const res = await callJson('/v1/no-existe', { token: await signToken('u1') })
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'not_found', message: 'Ruta no encontrada' } })
  })

  it('body demasiado grande: 413', async () => {
    const res = await callJson('/v1/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'a@b.com', password: 'x'.repeat(200 * 1024) },
    })
    expect(res.status).toBe(413)
    expect(res.body.error.code).toBe('payload_too_large')
  })

  it('agrega headers de seguridad y request id', async () => {
    const res = await call('/v1/no-existe')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-request-id')).toBeTruthy()
  })

  describe('CORS', () => {
    const preflight = (origin: string) =>
      call('/v1/auth/sign-in/email', {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST' },
      })

    it('acepta un origen de la allowlist, con credenciales', async () => {
      const res = await preflight('http://localhost:5173')
      expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
      expect(res.headers.get('access-control-allow-credentials')).toBe('true')
    })

    it('no acepta un origen fuera de la allowlist', async () => {
      const res = await preflight('https://otro.example.com')
      expect(res.headers.get('access-control-allow-origin')).toBeNull()
    })
  })

  describe.runIf(hasTestDb)('health (con base)', () => {
    it('responde 200 con la base, auth, site y backoffice arriba, y dice el entorno', async () => {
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

    it('en prod falla si la base no es la del proyecto de prod', async () => {
      mockNeonAuth()
      const res = await callJson('/health', { env: { APP_ENV: 'prod' } })
      expect(res.status).toBe(503)
      expect(res.body.checks.db).toMatchObject({ ok: false, error: expect.stringContaining('no de prod') })
    })

    it('responde 503 con el status si site no anda', async () => {
      mockNeonAuth()
      const caido = { fetch: async () => new Response('error', { status: 502 }) } as unknown as Fetcher
      const res = await callJson('/health', { env: { SITE: caido } })
      expect(res.status).toBe(503)
      expect(res.body).toMatchObject({
        ok: false,
        checks: { db: { ok: true }, site: { ok: false, status: 502 }, backoffice: { ok: true, status: 200 } },
      })
    })
  })

  describe.skipIf(hasTestDb)('health (sin base)', () => {
    it('responde 503 con el detalle si la base no responde', async () => {
      mockNeonAuth()
      const res = await callJson('/health')
      expect(res.status).toBe(503)
      expect(res.body).toMatchObject({ ok: false, env: 'test', checks: { db: { ok: false } } })
    })

    it('prueba site y backoffice y devuelve el status de cada uno', async () => {
      mockNeonAuth()
      const res = await callJson('/health')
      expect(res.body.checks).toMatchObject({
        site: { ok: true, status: 200 },
        backoffice: { ok: true, status: 200 },
      })
    })

    it('marca la caída de backoffice con su status', async () => {
      mockNeonAuth()
      const caido = { fetch: async () => new Response('error', { status: 500 }) } as unknown as Fetcher
      const res = await callJson('/health', { env: { BACKOFFICE: caido } })
      expect(res.status).toBe(503)
      expect(res.body.checks.backoffice).toMatchObject({ ok: false, status: 500 })
    })

    it('en local prueba la base y auth, no site ni backoffice', async () => {
      mockNeonAuth()
      const res = await callJson('/health', { env: { APP_ENV: 'local' } })
      expect(Object.keys(res.body.checks)).toEqual(['db', 'auth'])
    })

    it('marca la caída de Neon Auth con su status', async () => {
      mockNeonAuth(() => new Response('error', { status: 502 }))
      const res = await callJson('/health')
      expect(res.status).toBe(503)
      expect(res.body.checks.auth).toMatchObject({ ok: false, status: 502 })
    })

    it('dice el proyecto de Neon de auth y falla si no es el del entorno', async () => {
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

    it('muestra la versión del Worker', async () => {
      mockNeonAuth()
      const meta = { id: 'version-123', tag: 'abc1234', timestamp: '2026-12-13T01:00:00Z' }
      const res = await callJson('/health', { env: { CF_VERSION_METADATA: meta } })
      expect(res.body.version).toMatchObject({ id: 'version-123', created: '2026-12-13T01:00:00Z' })
      expect(res.body.version).not.toHaveProperty('tag')
      expect(res.body.version).toHaveProperty('app')
    })

    it('no está bajo /v1: ahí es una ruta más, que pide sesión', async () => {
      expect((await callJson('/v1/health')).status).toBe(401)
    })
  })
})
