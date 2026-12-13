import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_AUTH_URL, TEST_BOOTSTRAP_ADMIN_ID } from './constants.ts'
import { callJson, hasTestDb, mockNeonAuth, resetAccessControl, signToken } from './helpers.ts'

afterEach(() => vi.restoreAllMocks())

describe('POST /v1/auth/sign-in/email', () => {
  it('reenvía a Neon Auth con body, origen y cookie, y devuelve su respuesta', async () => {
    const fetchSpy = mockNeonAuth(() =>
      Response.json(
        { user: { id: 'u1', email: 'persona@test.local' } },
        {
          headers: {
            'set-cookie': '__Secure-neon-auth.session_token=abc; Domain=auth.test.local; Path=/; HttpOnly; Secure; SameSite=None',
          },
        },
      ),
    )
    const res = await callJson('/v1/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'persona@test.local', password: 'secreta123' },
      headers: { origin: 'http://localhost:5173', cookie: 'previa=1' },
    })

    expect(res.status).toBe(200)
    expect(res.body.user.id).toBe('u1')
    const sent = new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit]))
    expect(sent.url).toBe(`${TEST_AUTH_URL}/sign-in/email`)
    expect(sent.method).toBe('POST')
    expect(sent.headers.get('origin')).toBe('http://localhost:5173')
    expect(sent.headers.get('cookie')).toBe('previa=1')
    expect(await sent.json()).toEqual({ email: 'persona@test.local', password: 'secreta123' })
    // La cookie vuelve sin Domain, para que quede en el dominio de la API.
    const cookie = res.headers.get('set-cookie')!
    expect(cookie).toContain('session_token=abc')
    expect(cookie.toLowerCase()).not.toContain('domain=')
  })

  it('traduce el error de Neon Auth al formato estándar', async () => {
    mockNeonAuth(() => Response.json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, { status: 401 }))
    const res = await callJson('/v1/auth/sign-in/email', { method: 'POST', body: { email: 'persona@test.local', password: 'mala' } })
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: { code: 'invalid_email_or_password', message: 'Invalid email or password' } })
  })

  it('input inválido o campos desconocidos: 400 sin llamar a Neon Auth', async () => {
    const fetchSpy = mockNeonAuth()
    const res = await callJson('/v1/auth/sign-in/email', { method: 'POST', body: { email: 'no-es-mail', extra: 1 } })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_error')
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(['email', 'password']))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sin NEON_AUTH_URL: 500 auth_not_configured', async () => {
    const res = await callJson('/v1/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'persona@test.local', password: 'x' },
      env: { NEON_AUTH_URL: '' },
    })
    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('auth_not_configured')
  })
})

describe('POST /v1/auth/sign-up/email', () => {
  const body = { email: 'nuevo@test.local', password: 'secreta123', name: 'Nuevo' }

  it('cerrado por defecto: 404', async () => {
    const fetchSpy = mockNeonAuth()
    const res = await callJson('/v1/auth/sign-up/email', { method: 'POST', body })
    expect(res.status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('con AUTH_ALLOW_SIGN_UP=true reenvía a Neon Auth', async () => {
    const fetchSpy = mockNeonAuth(() => Response.json({ user: { id: 'u2' } }))
    const res = await callJson('/v1/auth/sign-up/email', { method: 'POST', body, env: { AUTH_ALLOW_SIGN_UP: 'true' } })
    expect(res.status).toBe(200)
    expect(new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit])).url).toBe(`${TEST_AUTH_URL}/sign-up/email`)
  })

  it('contraseña corta: 400', async () => {
    const res = await callJson('/v1/auth/sign-up/email', {
      method: 'POST',
      body: { ...body, password: '123' },
      env: { AUTH_ALLOW_SIGN_UP: 'true' },
    })
    expect(res.status).toBe(400)
  })
})

describe('sesión, token y contraseñas', () => {
  it.each([
    ['GET', '/v1/auth/session', '/get-session', undefined],
    ['GET', '/v1/auth/token', '/token', undefined],
    ['POST', '/v1/auth/sign-out', '/sign-out', undefined],
    ['POST', '/v1/auth/password/forgot', '/request-password-reset', { email: 'persona@test.local' }],
    ['POST', '/v1/auth/password/reset', '/reset-password', { token: 't', newPassword: 'nueva12345' }],
  ])('%s %s → %s', async (method, path, upstreamPath, body) => {
    const fetchSpy = mockNeonAuth(() => Response.json({ ok: true }, { headers: { 'set-auth-jwt': 'jwt-de-neon' } }))
    const res = await callJson(path, { method, body })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-auth-jwt')).toBe('jwt-de-neon')
    const sent = new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit]))
    expect(sent.url).toBe(`${TEST_AUTH_URL}${upstreamPath}`)
    expect(sent.method).toBe(method)
  })

  it('cambiar la contraseña no es público: sin JWT, 401 sin llamar a Neon Auth', async () => {
    const fetchSpy = mockNeonAuth()
    const body = { currentPassword: 'vieja', newPassword: 'nueva12345' }
    const res = await callJson('/v1/auth/password/change', { method: 'POST', body })
    expect(res.status).toBe(401)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  // Con sesión, withDb abre la conexión: sin base de test no llega a reenviar.
  it.runIf(hasTestDb)('con JWT, cambiar la contraseña reenvía a /change-password con la cookie', async () => {
    const fetchSpy = mockNeonAuth(() => Response.json({ ok: true }))
    const res = await callJson('/v1/auth/password/change', {
      method: 'POST',
      token: await signToken('u1'),
      body: { currentPassword: 'vieja', newPassword: 'nueva12345' },
      headers: { cookie: 'sesion=1' },
    })
    expect(res.status).toBe(200)
    const sent = fetchSpy.mock.calls
      .map((call) => new Request(...(call as [RequestInfo, RequestInit])))
      .find((r) => r.url.endsWith('/change-password'))
    expect(sent?.headers.get('cookie')).toBe('sesion=1')
  })

  it('reset con contraseña nueva corta: 400', async () => {
    const res = await callJson('/v1/auth/password/reset', { method: 'POST', body: { token: 't', newPassword: '123' } })
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/auth/me: verificación del JWT', () => {
  beforeEach(() => {
    mockNeonAuth()
  })

  it('sin token: 401', async () => {
    const res = await callJson('/v1/auth/me')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('token que no es JWT: 401', async () => {
    expect((await callJson('/v1/auth/me', { token: 'basura' })).status).toBe(401)
  })

  it('token vencido: 401', async () => {
    const token = await signToken('u1', { expiresIn: Math.floor(Date.now() / 1000) - 60 })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })

  it('issuer distinto: 401', async () => {
    const token = await signToken('u1', { issuer: 'https://otro.test.local' })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })

  it('audience distinta: 401', async () => {
    const token = await signToken('u1', { audience: 'https://otro.test.local' })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('GET /v1/auth/me (con base)', () => {
  beforeEach(async () => {
    mockNeonAuth()
    await resetAccessControl()
  })

  it('usuario sin roles: sus datos y listas vacías', async () => {
    const res = await callJson('/v1/auth/me', { token: await signToken('u-sin-roles') })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      user: { id: 'u-sin-roles', email: 'u-sin-roles@test.local', name: 'u-sin-roles' },
      roles: [],
      permissions: [],
    })
  })

  it('admin de arranque: permiso comodín', async () => {
    const res = await callJson('/v1/auth/me', { token: await signToken(TEST_BOOTSTRAP_ADMIN_ID) })
    expect(res.body.permissions).toEqual(['*'])
  })
})
