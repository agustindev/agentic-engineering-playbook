// Protección por defecto (guidelines, sección 5.6, requisito 7): recorre TODAS las rutas registradas en la app y
// comprueba que cada una que no está en PUBLIC_ROUTES responde 401 sin token, y que la lista no nombra rutas que
// ya no existen. Corre sin red ni base: el control de sesión corta antes de abrir la conexión.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../src/app.ts'
import { PASSWORD_CHANGE_ROUTES, PUBLIC_ROUTES } from '../src/public-routes.ts'
import { call, callJson, mockNeonAuth } from './helpers.ts'

/** Lo único que queda fuera del control de sesión, además de PUBLIC_ROUTES (guidelines 5.6, requisito 4). */
const FUERA_DEL_GUARD = ['GET /health']

const UUID = '01900000-0000-7000-8000-000000000000'
const publicas = new Set<string>(PUBLIC_ROUTES)

/** "MÉTODO /path" de cada ruta registrada (sin los middlewares, que Hono registra con método ALL). */
const rutas = [...new Set(app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path}`))]
const protegidas = rutas.filter((r) => !publicas.has(r) && !FUERA_DEL_GUARD.includes(r))

/** Path de una ruta con sus parámetros completados (`/v1/tareas/:id` → `/v1/tareas/<uuid>`). */
const pathDe = (ruta: string) => ruta.split(' ')[1]!.replace(/:\w+(\{[^}]*\})?/g, UUID)

beforeEach(() => {
  mockNeonAuth()
})
afterEach(() => vi.restoreAllMocks())

describe('rutas protegidas por defecto', () => {
  it('encuentra las rutas de la app', () => {
    expect(protegidas.length).toBeGreaterThan(20)
    expect(protegidas).toContain('GET /v1/auth/me')
  })

  it('toda ruta va bajo /v1, salvo el health check', () => {
    expect(rutas.filter((r) => !r.split(' ')[1]!.startsWith('/v1/'))).toEqual(FUERA_DEL_GUARD)
  })

  it.each(protegidas)('%s sin token: 401', async (ruta) => {
    const method = ruta.split(' ')[0]!
    const res = await callJson(pathDe(ruta), { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it.each(protegidas)('%s con un token que no es un JWT válido: 401', async (ruta) => {
    const method = ruta.split(' ')[0]!
    expect((await callJson(pathDe(ruta), { method, token: 'basura' })).status).toBe(401)
  })

  it('el preflight de CORS (OPTIONS) no pide sesión', async () => {
    const res = await call('/v1/tareas', {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'GET' },
    })
    expect(res.status).toBe(204)
  })
})

describe('PUBLIC_ROUTES', () => {
  it('no nombra rutas que no existen', () => {
    for (const ruta of PUBLIC_ROUTES) expect(rutas, ruta).toContain(ruta)
  })

  it.each([...PUBLIC_ROUTES])('%s no pide sesión', async (ruta) => {
    const method = ruta.split(' ')[0]!
    const res = await call(pathDe(ruta), { method })
    expect(res.status).not.toBe(401)
  })

  it('el OpenAPI documenta Bearer en toda ruta protegida y en ninguna pública', async () => {
    const { body } = await callJson('/v1/openapi.json')
    for (const [path, methods] of Object.entries(body.paths as Record<string, Record<string, { security?: unknown }>>)) {
      for (const [method, op] of Object.entries(methods)) {
        const ruta = `${method.toUpperCase()} /v1${path.replace(/\{(\w+)\}/g, ':$1')}`
        expect(op.security, ruta).toEqual(publicas.has(ruta) ? undefined : [{ bearerAuth: [] }])
      }
    }
  })
})

describe('PASSWORD_CHANGE_ROUTES', () => {
  it('nombra solo rutas que existen: /me, cambiar la contraseña y salir', () => {
    expect([...PASSWORD_CHANGE_ROUTES]).toEqual(['GET /v1/auth/me', 'POST /v1/auth/password/change', 'POST /v1/auth/sign-out'])
    for (const ruta of PASSWORD_CHANGE_ROUTES) expect(rutas, ruta).toContain(ruta)
  })
})
