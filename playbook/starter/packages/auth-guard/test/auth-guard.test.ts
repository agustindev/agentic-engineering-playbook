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

// Tests sin red: el JWKS de Neon Auth se mockea con una clave Ed25519 propia.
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

const PUBLICAS = ['POST /v1/auth/sign-in/email', 'GET /v1/auth/session'] as const satisfies readonly PublicRoute[]

/** App mínima con el guard montado como en un Worker real. `controller` cuenta las veces que se llegó a uno. */
function appConGuard() {
  const controller = vi.fn()
  const app = new Hono<AuthEnv>()
  app.use('/v1/*', sessionGuard(PUBLICAS))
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
    throw new Error(`fetch inesperado en un test: ${url}`)
  })
})
afterEach(() => vi.restoreAllMocks())

describe('sessionGuard', () => {
  it('sin token: 401 con el formato estándar, sin llegar al controller', async () => {
    const { app, controller } = appConGuard()
    const res = await app.request('/v1/tareas', {}, env)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Hace falta iniciar sesión' } })
    expect(controller).not.toHaveBeenCalled()
  })

  it('con un JWT válido pasa y deja el usuario en el contexto', async () => {
    const { app } = appConGuard()
    const res = await app.request('/v1/tareas', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ user: { id: 'u1', email: 'u1@test.local', name: 'u1' } })
  })

  it.each([
    ['vencido', { expiresIn: Math.floor(Date.now() / 1000) - 60 }],
    ['de otro emisor', { issuer: 'https://otro.test.local' }],
  ])('JWT %s: 401', async (_, overrides) => {
    const { app } = appConGuard()
    const res = await app.request('/v1/tareas', { headers: { authorization: `Bearer ${await signToken('u1', overrides)}` } }, env)
    expect(res.status).toBe(401)
  })

  it('una ruta pública pasa sin token, solo con su método', async () => {
    const { app } = appConGuard()
    expect((await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)).status).toBe(200)
    expect((await app.request('/v1/auth/sign-in/email', { method: 'GET' }, env)).status).toBe(401)
  })

  it('el path es exacto: lo que cuelga de una ruta pública no es público', async () => {
    const { app } = appConGuard()
    expect((await app.request('/v1/auth/session/otra', {}, env)).status).toBe(401)
    expect((await app.request('/v1/auth/me', {}, env)).status).toBe(401)
  })

  it('barra final y HEAD: se tratan como la ruta y el GET', async () => {
    const { app } = appConGuard()
    expect((await app.request('/v1/auth/session/', {}, env)).status).toBe(200)
    expect((await app.request('/v1/auth/session', { method: 'HEAD' }, env)).status).toBe(200)
  })

  it('OPTIONS (preflight de CORS) pasa sin token', async () => {
    const { app } = appConGuard()
    expect((await app.request('/v1/tareas', { method: 'OPTIONS' }, env)).status).toBe(200)
  })

  it('sin NEON_AUTH_URL: 500 auth_not_configured', async () => {
    const { app } = appConGuard()
    const res = await app.request('/v1/tareas', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, {})
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('auth_not_configured')
  })

  it.each(['GET /v1/auth/*', 'GET /v1/tareas/:id', 'GET /v1/tareas/{id}', 'get /v1/tareas', 'GET v1/tareas'])(
    'rechaza una ruta pública con comodín, parámetro o mal escrita: %s',
    (route) => {
      expect(() => sessionGuard([route as PublicRoute])).toThrow()
    },
  )
})

describe('onlyWithSession', () => {
  it('corre el middleware solo si hay sesión', async () => {
    const middleware = vi.fn(async (_c: unknown, next: () => Promise<void>) => next())
    const app = new Hono<AuthEnv>()
    app.use('/v1/*', sessionGuard(PUBLICAS))
    app.use('/v1/*', onlyWithSession(middleware))
    app.all('/v1/*', (c) => c.text('ok'))

    await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)
    expect(middleware).not.toHaveBeenCalled()
    await app.request('/v1/tareas', { headers: { authorization: `Bearer ${await signToken('u1')}` } }, env)
    expect(middleware).toHaveBeenCalledOnce()
  })
})

describe('requirePermission', () => {
  /** App con el acceso ya cargado en el contexto (sin base): así se prueba solo la regla. */
  function appConPermisos(permissions: string[]) {
    const app = new Hono<AuthEnv>()
    app.use('*', async (c, next) => {
      c.set('user', { id: 'u1', email: null, name: null })
      c.set('access', { roles: [], permissions })
      await next()
    })
    app.get('/tareas', requirePermission('tareas:read'), (c) => c.text('ok'))
    return app
  }

  it('con el permiso pasa; sin él, 403 con el formato estándar', async () => {
    expect((await appConPermisos(['tareas:read']).request('/tareas')).status).toBe(200)
    const res = await appConPermisos(['tareas:write']).request('/tareas')
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('forbidden')
  })

  it('el comodín da todos los permisos', async () => {
    expect((await appConPermisos(['*']).request('/tareas')).status).toBe(200)
  })
})

describe('passwordChangeGuard', () => {
  const PERMITIDAS = ['GET /v1/auth/me', 'POST /v1/auth/password/change', 'POST /v1/auth/sign-out'] as const satisfies readonly ExactRoute[]

  /**
   * App con el guard montado como en un Worker real. La marca del perfil se carga en el contexto (sin base), como
   * haría `mustChangePassword` con `withDb`: así se prueba solo la regla.
   */
  function appConMarca(marca: boolean) {
    const controller = vi.fn()
    const app = new Hono<AuthEnv>()
    app.use('/v1/*', sessionGuard(PUBLICAS))
    app.use(
      '/v1/*',
      onlyWithSession<AuthEnv>(async (c, next) => {
        c.set('mustChangePassword', marca)
        await next()
      }),
    )
    app.use('/v1/*', onlyWithSession(passwordChangeGuard(PERMITIDAS)))
    app.all('/v1/*', (c) => {
      controller()
      return c.text('ok')
    })
    return { app, controller }
  }

  const conToken = async (method = 'GET') => ({ method, headers: { authorization: `Bearer ${await signToken('u1')}` } })

  it('con la marca: 403 password_change_required en una ruta protegida, sin llegar al controller', async () => {
    const { app, controller } = appConMarca(true)
    const res = await app.request('/v1/tareas', await conToken(), env)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({
      error: { code: 'password_change_required', message: 'Tenés que cambiar la contraseña antes de seguir' },
    })
    expect(controller).not.toHaveBeenCalled()
  })

  it.each(PERMITIDAS)('con la marca, %s pasa', async (ruta) => {
    const [method, path] = ruta.split(' ') as [string, string]
    const { app } = appConMarca(true)
    expect((await app.request(path, await conToken(method), env)).status).toBe(200)
  })

  it('la lista es exacta: otro método o lo que cuelga de una ruta permitida no pasa', async () => {
    const { app } = appConMarca(true)
    expect((await app.request('/v1/auth/me', await conToken('POST'), env)).status).toBe(403)
    expect((await app.request('/v1/auth/me/otra', await conToken(), env)).status).toBe(403)
    expect((await app.request('/v1/auth/me/', await conToken(), env)).status).toBe(200)
  })

  it('sin la marca, todo pasa', async () => {
    const { app } = appConMarca(false)
    expect((await app.request('/v1/tareas', await conToken(), env)).status).toBe(200)
  })

  it('sin sesión no mira el perfil: las rutas públicas siguen públicas', async () => {
    const { app } = appConMarca(true)
    expect((await app.request('/v1/auth/sign-in/email', { method: 'POST' }, env)).status).toBe(200)
  })

  it.each(['GET /v1/auth/*', 'GET /v1/tareas/:id', 'get /v1/auth/me'])(
    'rechaza una ruta con comodín, parámetro o mal escrita: %s',
    (route) => {
      expect(() => passwordChangeGuard([route as ExactRoute])).toThrow()
    },
  )
})
