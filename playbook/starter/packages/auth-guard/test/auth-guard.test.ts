import { Hono } from 'hono'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  onlyWithSession,
  passwordChangeGuard,
  requirePermission,
  sessionGuard,
  type AuthEnv,
  type ExactRoute,
  type PublicRoute,
} from '../src/index.ts'

// Network-free tests: the Neon Auth JWKS is mocked with our own Ed25519 key.
const AUTH_URL = 'https://auth.test.local/neondb/auth'
const ORIGIN = 'https://auth.test.local'
const env = { NEON_AUTH_URL: AUTH_URL }

const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA' }] }

function signToken(sub: string, overrides: { issuer?: string; expiresIn?: string | number } = {}) {
  return new SignJWT({ email: `${sub}@test.local`, name: sub })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(overrides.issuer ?? ORIGIN)
    .setAudience(ORIGIN)
    .setIssuedAt()
    .setExpirationTime(overrides.expiresIn ?? '15m')
    .sign(privateKey)
}

const PUBLIC_ROUTES = ['POST /v1/auth/sign-in/email', 'GET /v1/auth/session'] as const satisfies readonly PublicRoute[]

/** Minimal app with the guard mounted as in a real Worker. `controller` counts how many times one was reached. */
function appWithGuard() {
  const controller = vi.fn()
  const app = new Hono<AuthEnv>()
  app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
  app.all('/v1/*', (c) => {
    controller()
    return c.json({ user: c.get('user') ?? null })
  })
  return { app, controller }
}

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new Request(input).url
    if (url === `${AUTH_URL}/.well-known/jwks.json`) return Response.json(jwks)
    throw new Error(`unexpected fetch in a test: ${url}`)
  })
})
afterEach(() => vi.restoreAllMocks())

describe('sessionGuard', () => {
  it('without a token: 401 in the standard format, without reaching the controller', async () => {
    const { app, controller } = appWithGuard()
    const res = await app.request('/v1/tasks', {}, env)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Hace falta iniciar sesión' } })
    expect(controller).not.toHaveBeenCalled()
  })

  it('with a valid JWT it passes and leaves the user in the context', async () => {
    const { app } = appWithGuard()
    const res = await app.request('/v1/tasks', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ user: { id: 'u1', email: 'u1@test.local', name: 'u1' } })
  })

  it.each([
    ['expired', { expiresIn: Math.floor(Date.now() / 1000) - 60 }],
    ['from another issuer', { issuer: 'https://other.test.local' }],
  ])('JWT %s: 401', async (_, overrides) => {
    const { app } = appWithGuard()
    const res = await app.request('/v1/tasks', { headers: { authorization: `Bearer ${await signToken('u1', overrides)}` } }, env)
    expect(res.status).toBe(401)
  })

  it('a public route passes without a token, only with its method', async () => {
    const { app } = appWithGuard()
    expect((await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)).status).toBe(200)
    expect((await app.request('/v1/auth/sign-in/email', { method: 'GET' }, env)).status).toBe(401)
  })

  it('the path is exact: what hangs under a public route is not public', async () => {
    const { app } = appWithGuard()
    expect((await app.request('/v1/auth/session/other', {}, env)).status).toBe(401)
    expect((await app.request('/v1/auth/me', {}, env)).status).toBe(401)
  })

  it('trailing slash and HEAD: treated as the route and as GET', async () => {
    const { app } = appWithGuard()
    expect((await app.request('/v1/auth/session/', {}, env)).status).toBe(200)
    expect((await app.request('/v1/auth/session', { method: 'HEAD' }, env)).status).toBe(200)
  })

  it('OPTIONS (CORS preflight) passes without a token', async () => {
    const { app } = appWithGuard()
    expect((await app.request('/v1/tasks', { method: 'OPTIONS' }, env)).status).toBe(200)
  })

  it('without NEON_AUTH_URL: 500 auth_not_configured', async () => {
    const { app } = appWithGuard()
    const res = await app.request('/v1/tasks', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, {})
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('auth_not_configured')
  })

  it.each(['GET /v1/auth/*', 'GET /v1/tasks/:id', 'GET /v1/tasks/{id}', 'get /v1/tasks', 'GET v1/tasks'])(
    'rejects a public route with a wildcard, a parameter or a typo: %s',
    (route) => {
      expect(() => sessionGuard([route as PublicRoute])).toThrow()
    },
  )
})

describe('onlyWithSession', () => {
  it('runs the middleware only when there is a session', async () => {
    const middleware = vi.fn(async (_c: unknown, next: () => Promise<void>) => next())
    const app = new Hono<AuthEnv>()
    app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
    app.use('/v1/*', onlyWithSession(middleware))
    app.all('/v1/*', (c) => c.text('ok'))

    await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)
    expect(middleware).not.toHaveBeenCalled()
    await app.request('/v1/tasks', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, env)
    expect(middleware).toHaveBeenCalledOnce()
  })
})

describe('requirePermission', () => {
  /** App with the access already loaded in the context (no database): tests only the rule. */
  function appWithPermissions(permissions: string[]) {
    const app = new Hono<AuthEnv>()
    app.use('*', async (c, next) => {
      c.set('user', { id: 'u1', email: null, name: null })
      c.set('access', { roles: [], permissions })
      await next()
    })
    app.get('/tasks', requirePermission('tareas:read'), (c) => c.text('ok'))
    return app
  }

  it('passes with the permission; without it, 403 in the standard format', async () => {
    expect((await appWithPermissions(['tareas:read']).request('/tasks')).status).toBe(200)
    const res = await appWithPermissions(['tareas:write']).request('/tasks')
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('forbidden')
  })

  it('the wildcard grants every permission', async () => {
    expect((await appWithPermissions(['*']).request('/tasks')).status).toBe(200)
  })
})

describe('passwordChangeGuard', () => {
  const ALLOWED = ['GET /v1/auth/me', 'POST /v1/auth/password/change', 'POST /v1/auth/sign-out'] as const satisfies readonly ExactRoute[]

  /**
   * App with the guard mounted as in a real Worker. The profile flag is loaded into the context (no database), as
   * `mustChangePassword` would do with `withDb`: tests only the rule.
   */
  function appWithFlag(flag: boolean) {
    const controller = vi.fn()
    const app = new Hono<AuthEnv>()
    app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
    app.use(
      '/v1/*',
      onlyWithSession<AuthEnv>(async (c, next) => {
        c.set('mustChangePassword', flag)
        await next()
      }),
    )
    app.use('/v1/*', onlyWithSession(passwordChangeGuard(ALLOWED)))
    app.all('/v1/*', (c) => {
      controller()
      return c.text('ok')
    })
    return { app, controller }
  }

  const withToken = async (method = 'GET') => ({ method, headers: { authorization: `Bearer ${await signToken('u1')}` } })

  it('with the flag: 403 password_change_required on a protected route, without reaching the controller', async () => {
    const { app, controller } = appWithFlag(true)
    const res = await app.request('/v1/tasks', await withToken(), env)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({
      error: { code: 'password_change_required', message: 'Tenés que cambiar la contraseña antes de seguir' },
    })
    expect(controller).not.toHaveBeenCalled()
  })

  it.each(ALLOWED)('with the flag, %s passes', async (route) => {
    const [method, path] = route.split(' ') as [string, string]
    const { app } = appWithFlag(true)
    expect((await app.request(path, await withToken(method), env)).status).toBe(200)
  })

  it('the list is exact: another method or what hangs under an allowed route does not pass', async () => {
    const { app } = appWithFlag(true)
    expect((await app.request('/v1/auth/me', await withToken('POST'), env)).status).toBe(403)
    expect((await app.request('/v1/auth/me/other', await withToken(), env)).status).toBe(403)
    expect((await app.request('/v1/auth/me/', await withToken(), env)).status).toBe(200)
  })

  it('without the flag, everything passes', async () => {
    const { app } = appWithFlag(false)
    expect((await app.request('/v1/tasks', await withToken(), env)).status).toBe(200)
  })

  it("without a session it doesn't check the profile: public routes stay public", async () => {
    const { app } = appWithFlag(true)
    expect((await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)).status).toBe(200)
  })

  it.each(['GET /v1/auth/*', 'GET /v1/tasks/:id', 'get /v1/auth/me'])(
    'rejects a route with a wildcard, a parameter or a typo: %s',
    (route) => {
      expect(() => passwordChangeGuard([route as ExactRoute])).toThrow()
    },
  )
})
