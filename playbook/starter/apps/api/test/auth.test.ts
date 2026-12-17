import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_ADMIN_ID, TEST_AUTH_URL } from './constants.ts'
import {
  callJson,
  grantAdmin,
  hasTestDb,
  mockNeonAuth,
  mustChangePasswordOf,
  resetAccessControl,
  setMustChangePassword,
  signToken,
} from './helpers.ts'

afterEach(() => vi.restoreAllMocks())

describe('POST /v1/auth/sign-in/email', () => {
  it('forwards to Neon Auth with body, origin and cookie, and returns its response', async () => {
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
      headers: { origin: 'http://localhost:5173', cookie: 'previous=1' },
    })

    expect(res.status).toBe(200)
    expect(res.body.user.id).toBe('u1')
    const sent = new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit]))
    expect(sent.url).toBe(`${TEST_AUTH_URL}/sign-in/email`)
    expect(sent.method).toBe('POST')
    expect(sent.headers.get('origin')).toBe('http://localhost:5173')
    expect(sent.headers.get('cookie')).toBe('previous=1')
    expect(await sent.json()).toEqual({ email: 'persona@test.local', password: 'secreta123' })
    // The cookie comes back without Domain, so it stays on the API's domain.
    const cookie = res.headers.get('set-cookie')!
    expect(cookie).toContain('session_token=abc')
    expect(cookie.toLowerCase()).not.toContain('domain=')
  })

  it('translates the Neon Auth error into the standard format', async () => {
    mockNeonAuth(() => Response.json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, { status: 401 }))
    const res = await callJson('/v1/auth/sign-in/email', { method: 'POST', body: { email: 'persona@test.local', password: 'mala' } })
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: { code: 'invalid_email_or_password', message: 'Invalid email or password' } })
  })

  it('invalid input or unknown fields: 400 without calling Neon Auth', async () => {
    const fetchSpy = mockNeonAuth()
    const res = await callJson('/v1/auth/sign-in/email', { method: 'POST', body: { email: 'not-an-email', extra: 1 } })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_error')
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(['email', 'password']))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('without NEON_AUTH_URL: 500 auth_not_configured', async () => {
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

  it('closed by default: 404', async () => {
    const fetchSpy = mockNeonAuth()
    const res = await callJson('/v1/auth/sign-up/email', { method: 'POST', body })
    expect(res.status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('with AUTH_ALLOW_SIGN_UP=true it forwards to Neon Auth', async () => {
    const fetchSpy = mockNeonAuth(() => Response.json({ user: { id: 'u2' } }))
    const res = await callJson('/v1/auth/sign-up/email', { method: 'POST', body, env: { AUTH_ALLOW_SIGN_UP: 'true' } })
    expect(res.status).toBe(200)
    expect(new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit])).url).toBe(`${TEST_AUTH_URL}/sign-up/email`)
  })

  it('short password: 400', async () => {
    const res = await callJson('/v1/auth/sign-up/email', {
      method: 'POST',
      body: { ...body, password: '123' },
      env: { AUTH_ALLOW_SIGN_UP: 'true' },
    })
    expect(res.status).toBe(400)
  })
})

describe('session, token and passwords', () => {
  it.each([
    ['GET', '/v1/auth/session', '/get-session', undefined],
    ['GET', '/v1/auth/token', '/token', undefined],
    ['POST', '/v1/auth/sign-out', '/sign-out', undefined],
    ['POST', '/v1/auth/password/forgot', '/request-password-reset', { email: 'persona@test.local' }],
    ['POST', '/v1/auth/password/reset', '/reset-password', { token: 't', newPassword: 'nueva12345' }],
  ])('%s %s → %s', async (method, path, upstreamPath, body) => {
    const fetchSpy = mockNeonAuth(() => Response.json({ ok: true }, { headers: { 'set-auth-jwt': 'jwt-from-neon' } }))
    const res = await callJson(path, { method, body })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-auth-jwt')).toBe('jwt-from-neon')
    const sent = new Request(...(fetchSpy.mock.calls[0] as [RequestInfo, RequestInit]))
    expect(sent.url).toBe(`${TEST_AUTH_URL}${upstreamPath}`)
    expect(sent.method).toBe(method)
  })

  it("changing the password isn't public: without a JWT, 401 without calling Neon Auth", async () => {
    const fetchSpy = mockNeonAuth()
    const body = { currentPassword: 'vieja', newPassword: 'nueva12345' }
    const res = await callJson('/v1/auth/password/change', { method: 'POST', body })
    expect(res.status).toBe(401)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  // With a session, withDb opens the connection: without a test database it never gets to forward.
  it.runIf(hasTestDb)('with a JWT, changing the password forwards to /change-password with the cookie and closes the other sessions', async () => {
    const fetchSpy = mockNeonAuth(() => Response.json({ ok: true }))
    const res = await callJson('/v1/auth/password/change', {
      method: 'POST',
      token: await signToken('u1'),
      body: { currentPassword: 'vieja', newPassword: 'nueva12345' },
      headers: { cookie: 'session=1' },
    })
    expect(res.status).toBe(200)
    const sent = fetchSpy.mock.calls
      .map((call) => new Request(...(call as [RequestInfo, RequestInit])))
      .find((r) => r.url.endsWith('/change-password'))
    expect(sent?.headers.get('cookie')).toBe('session=1')
    expect(await sent?.json()).toEqual({ currentPassword: 'vieja', newPassword: 'nueva12345', revokeOtherSessions: true })
  })

  it.runIf(hasTestDb)('new password equal to the current one: 400 without calling Neon Auth', async () => {
    const fetchSpy = mockNeonAuth()
    const res = await callJson('/v1/auth/password/change', {
      method: 'POST',
      token: await signToken('u1'),
      body: { currentPassword: 'misma12345', newPassword: 'misma12345' },
    })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_error')
    expect(res.body.error.details).toEqual([{ path: 'newPassword', message: 'La contraseña nueva tiene que ser distinta de la actual' }])
    expect(fetchSpy.mock.calls.some((call) => new Request(...(call as [RequestInfo, RequestInit])).url.endsWith('/change-password'))).toBe(
      false,
    )
  })

  it.runIf(hasTestDb)("the client doesn't choose whether other sessions close: revokeOtherSessions is 400", async () => {
    const res = await callJson('/v1/auth/password/change', {
      method: 'POST',
      token: await signToken('u1'),
      body: { currentPassword: 'vieja', newPassword: 'nueva12345', revokeOtherSessions: false },
    })
    expect(res.status).toBe(400)
  })

  it('reset with a short new password: 400', async () => {
    const res = await callJson('/v1/auth/password/reset', { method: 'POST', body: { token: 't', newPassword: '123' } })
    expect(res.status).toBe(400)
  })
})

describe('GET /v1/auth/me: JWT verification', () => {
  beforeEach(() => {
    mockNeonAuth()
  })

  it('without a token: 401', async () => {
    const res = await callJson('/v1/auth/me')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('token that is not a JWT: 401', async () => {
    expect((await callJson('/v1/auth/me', { token: 'garbage' })).status).toBe(401)
  })

  it('expired token: 401', async () => {
    const token = await signToken('u1', { expiresIn: Math.floor(Date.now() / 1000) - 60 })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })

  it('different issuer: 401', async () => {
    const token = await signToken('u1', { issuer: 'https://other.test.local' })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })

  it('different audience: 401', async () => {
    const token = await signToken('u1', { audience: 'https://other.test.local' })
    expect((await callJson('/v1/auth/me', { token })).status).toBe(401)
  })
})

describe.runIf(hasTestDb)('GET /v1/auth/me (with database)', () => {
  beforeEach(async () => {
    mockNeonAuth()
    await resetAccessControl()
  })

  it('user without roles: their data and empty lists', async () => {
    const res = await callJson('/v1/auth/me', { token: await signToken('u-no-roles') })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      user: { id: 'u-no-roles', email: 'u-no-roles@test.local', name: 'u-no-roles' },
      roles: [],
      permissions: [],
      mustChangePassword: false,
    })
  })

  it('admin (admin role in the database, as the default admin migration leaves it): wildcard permission', async () => {
    await grantAdmin(TEST_ADMIN_ID)
    const res = await callJson('/v1/auth/me', { token: await signToken(TEST_ADMIN_ID) })
    expect(res.body.roles).toEqual(['admin'])
    expect(res.body.permissions).toEqual(['*'])
  })
})

// Mandatory password change (guidelines, section 5.7, requirements 4, 6 and 7): an account with the flag, like the
// default admin, can only see /me, change the password and sign out; after the change, it uses the API.
describe.runIf(hasTestDb)('mandatory password change (with database)', () => {
  let token: string
  /** Neon Auth's response for /change-password; everything else responds 200. */
  let changePasswordStatus: number

  beforeEach(async () => {
    changePasswordStatus = 200
    mockNeonAuth((request) =>
      request.url.endsWith('/change-password') && changePasswordStatus !== 200
        ? Response.json({ code: 'INVALID_PASSWORD', message: 'Invalid password' }, { status: changePasswordStatus })
        : Response.json({ ok: true }),
    )
    await resetAccessControl()
    await grantAdmin(TEST_ADMIN_ID)
    await setMustChangePassword(TEST_ADMIN_ID, true)
    token = await signToken(TEST_ADMIN_ID)
  })

  const change = () =>
    callJson('/v1/auth/password/change', {
      method: 'POST',
      token,
      body: { currentPassword: 'Inicial-123', newPassword: 'Nueva-12345' },
      headers: { cookie: 'session=1' },
    })

  it('with the flag: 403 password_change_required on a protected route, even with the permission', async () => {
    for (const path of ['/v1/tasks', '/v1/access-control/roles']) {
      const res = await callJson(path, { token })
      expect(res.status, path).toBe(403)
      expect(res.body.error.code, path).toBe('password_change_required')
    }
  })

  it('with the flag: /me responds 200 and says so', async () => {
    const res = await callJson('/v1/auth/me', { token })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ roles: ['admin'], mustChangePassword: true })
  })

  it('with the flag: can sign out', async () => {
    expect((await callJson('/v1/auth/sign-out', { method: 'POST', token })).status).toBe(200)
  })

  it('with the flag: can change the password, and then uses the API normally', async () => {
    const res = await change()
    expect(res.status).toBe(200)
    expect(await mustChangePasswordOf(TEST_ADMIN_ID)).toBe(false)
    expect((await callJson('/v1/auth/me', { token })).body.mustChangePassword).toBe(false)
    expect((await callJson('/v1/tasks', { token })).status).toBe(200)
    expect((await callJson('/v1/access-control/roles', { token })).status).toBe(200)
  })

  it('if Neon Auth rejects the change (wrong current password), the flag stays', async () => {
    changePasswordStatus = 400
    const res = await change()
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('invalid_password')
    expect(await mustChangePasswordOf(TEST_ADMIN_ID)).toBe(true)
    expect((await callJson('/v1/tasks', { token })).status).toBe(403)
  })
})
