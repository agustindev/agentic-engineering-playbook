import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, clearAccessToken, onPasswordChangeRequired, onSessionExpired, request } from './api'

const API = import.meta.env.VITE_API_URL

/** Mocks fetch with a response per URL and method; returns the spy. */
function mockFetch(handler: (url: string, init: RequestInit) => Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => handler(String(input), init ?? {}))
}

beforeEach(() => clearAccessToken())
afterEach(() => vi.restoreAllMocks())

describe('API client', () => {
  it('requests the JWT with the cookie and sends it as Bearer', async () => {
    const spy = mockFetch((url) => (url.endsWith('/v1/auth/token') ? Response.json({ token: 'jwt-1' }) : Response.json({ data: [] })))
    await expect(api.get('/v1/tasks')).resolves.toEqual({ data: [] })
    const [tokenCall, apiCall] = spy.mock.calls
    expect(tokenCall![0]).toBe(`${API}/v1/auth/token`)
    expect(tokenCall![1]).toMatchObject({ credentials: 'include' })
    expect(apiCall![1]!.headers).toMatchObject({ authorization: 'Bearer jwt-1' })
  })

  it('if the JWT expired (401), requests another and retries once', async () => {
    let tokens = 0
    const spy = mockFetch((url, init) => {
      if (url.endsWith('/v1/auth/token')) return Response.json({ token: `jwt-${++tokens}` })
      const auth = (init.headers as Record<string, string>).authorization
      return auth === 'Bearer jwt-2'
        ? Response.json({ ok: true })
        : Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 })
    })
    await expect(api.get('/v1/tasks')).resolves.toEqual({ ok: true })
    expect(spy).toHaveBeenCalledTimes(4)
  })

  it("if it can't renew the JWT, reports once that the session ended and throws the 401", async () => {
    const expired = vi.fn()
    onSessionExpired(expired)
    let tokens = 0
    const spy = mockFetch((url) => {
      if (url.endsWith('/v1/auth/token')) return ++tokens === 1 ? Response.json({ token: 'jwt-1' }) : new Response(null, { status: 401 })
      return Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 })
    })
    const error = await api.get('/v1/tasks').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' })
    expect(expired).toHaveBeenCalledOnce()
    // token → API (401) → token (no session): doesn't retry without a JWT.
    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('with no session from the start it also reports; with notifyExpired: false, it does not', async () => {
    const expired = vi.fn()
    onSessionExpired(expired)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? new Response(null, { status: 401 })
        : Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 }),
    )
    await api.get('/v1/tasks').catch(() => undefined)
    expect(expired).toHaveBeenCalledOnce()
    await request('/v1/auth/me', { notifyExpired: false }).catch(() => undefined)
    expect(expired).toHaveBeenCalledOnce()
  })

  it('translates the standard error format into ApiError', async () => {
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json(
            { error: { code: 'validation_error', message: 'Datos inválidos', details: [{ path: 'title' }] } },
            { status: 400 },
          ),
    )
    const error = await api.post('/v1/tasks', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'validation_error', details: [{ path: 'title' }] })
  })

  it('403 password_change_required: reports that the password must be changed and throws the error', async () => {
    const required = vi.fn()
    onPasswordChangeRequired(required)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'password_change_required', message: 'x' } }, { status: 403 }),
    )
    const error = await api.get('/v1/tasks').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 403, code: 'password_change_required' })
    expect(required).toHaveBeenCalledOnce()
  })

  it("another 403 (missing permission) doesn't lead to the password change", async () => {
    const required = vi.fn()
    onPasswordChangeRequired(required)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'forbidden', message: 'x' } }, { status: 403 }),
    )
    await expect(api.get('/v1/tasks')).rejects.toMatchObject({ status: 403, code: 'forbidden' })
    expect(required).not.toHaveBeenCalled()
  })

  it('204 has no body', async () => {
    mockFetch((url) => (url.endsWith('/v1/auth/token') ? Response.json({ token: 'jwt' }) : new Response(null, { status: 204 })))
    await expect(api.delete('/v1/tasks/1')).resolves.toBeUndefined()
  })
})
