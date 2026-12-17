// Protection by default (guidelines, section 5.6, requirement 7): walks ALL the routes registered in the app and
// checks that each one not in PUBLIC_ROUTES responds 401 without a token, and that the list doesn't name routes that
// no longer exist. Runs without network or database: the session guard cuts in before the connection opens.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../src/app.ts'
import { PASSWORD_CHANGE_ROUTES, PUBLIC_ROUTES } from '../src/public-routes.ts'
import { call, callJson, mockNeonAuth } from './helpers.ts'

/** The only thing outside the session guard, besides PUBLIC_ROUTES (guidelines 5.6, requirement 4). */
const OUTSIDE_GUARD = ['GET /health']

const UUID = '01900000-0000-7000-8000-000000000000'
const publicSet = new Set<string>(PUBLIC_ROUTES)

/** "METHOD /path" of each registered route (without the middlewares, which Hono registers with method ALL). */
const routes = [...new Set(app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path}`))]
const protectedRoutes = routes.filter((r) => !publicSet.has(r) && !OUTSIDE_GUARD.includes(r))

/** A route's path with its parameters filled in (`/v1/tasks/:id` → `/v1/tasks/<uuid>`). */
const pathOf = (route: string) => route.split(' ')[1]!.replace(/:\w+(\{[^}]*\})?/g, UUID)

beforeEach(() => {
  mockNeonAuth()
})
afterEach(() => vi.restoreAllMocks())

describe('routes protected by default', () => {
  it("finds the app's routes", () => {
    expect(protectedRoutes.length).toBeGreaterThan(20)
    expect(protectedRoutes).toContain('GET /v1/auth/me')
  })

  it('every route goes under /v1, except the health check', () => {
    expect(routes.filter((r) => !r.split(' ')[1]!.startsWith('/v1/'))).toEqual(OUTSIDE_GUARD)
  })

  it.each(protectedRoutes)('%s without a token: 401', async (route) => {
    const method = route.split(' ')[0]!
    const res = await callJson(pathOf(route), { method })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it.each(protectedRoutes)('%s with a token that is not a valid JWT: 401', async (route) => {
    const method = route.split(' ')[0]!
    expect((await callJson(pathOf(route), { method, token: 'garbage' })).status).toBe(401)
  })

  it("the CORS preflight (OPTIONS) doesn't require a session", async () => {
    const res = await call('/v1/tasks', {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'GET' },
    })
    expect(res.status).toBe(204)
  })
})

describe('PUBLIC_ROUTES', () => {
  it("doesn't name routes that don't exist", () => {
    for (const route of PUBLIC_ROUTES) expect(routes, route).toContain(route)
  })

  it.each([...PUBLIC_ROUTES])("%s doesn't require a session", async (route) => {
    const method = route.split(' ')[0]!
    const res = await call(pathOf(route), { method })
    expect(res.status).not.toBe(401)
  })

  it('the OpenAPI documents Bearer on every protected route and on no public one', async () => {
    const { body } = await callJson('/v1/openapi.json')
    for (const [path, methods] of Object.entries(body.paths as Record<string, Record<string, { security?: unknown }>>)) {
      for (const [method, op] of Object.entries(methods)) {
        const route = `${method.toUpperCase()} /v1${path.replace(/\{(\w+)\}/g, ':$1')}`
        expect(op.security, route).toEqual(publicSet.has(route) ? undefined : [{ bearerAuth: [] }])
      }
    }
  })
})

describe('PASSWORD_CHANGE_ROUTES', () => {
  it('names only routes that exist: /me, change password and sign out', () => {
    expect([...PASSWORD_CHANGE_ROUTES]).toEqual(['GET /v1/auth/me', 'POST /v1/auth/password/change', 'POST /v1/auth/sign-out'])
    for (const route of PASSWORD_CHANGE_ROUTES) expect(routes, route).toContain(route)
  })
})
