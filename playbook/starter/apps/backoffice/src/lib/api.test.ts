import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, clearAccessToken, onPasswordChangeRequired, onSessionExpired, request } from './api'

const API = import.meta.env.VITE_API_URL

/** Mockea fetch con una respuesta por URL y método; devuelve el spy. */
function mockFetch(handler: (url: string, init: RequestInit) => Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => handler(String(input), init ?? {}))
}

beforeEach(() => clearAccessToken())
afterEach(() => vi.restoreAllMocks())

describe('cliente de la API', () => {
  it('pide el JWT con la cookie y lo manda como Bearer', async () => {
    const spy = mockFetch((url) => (url.endsWith('/v1/auth/token') ? Response.json({ token: 'jwt-1' }) : Response.json({ data: [] })))
    await expect(api.get('/v1/tareas')).resolves.toEqual({ data: [] })
    const [tokenCall, apiCall] = spy.mock.calls
    expect(tokenCall![0]).toBe(`${API}/v1/auth/token`)
    expect(tokenCall![1]).toMatchObject({ credentials: 'include' })
    expect(apiCall![1]!.headers).toMatchObject({ authorization: 'Bearer jwt-1' })
  })

  it('si el JWT venció (401), pide otro y reintenta una vez', async () => {
    let tokens = 0
    const spy = mockFetch((url, init) => {
      if (url.endsWith('/v1/auth/token')) return Response.json({ token: `jwt-${++tokens}` })
      const auth = (init.headers as Record<string, string>).authorization
      return auth === 'Bearer jwt-2'
        ? Response.json({ ok: true })
        : Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 })
    })
    await expect(api.get('/v1/tareas')).resolves.toEqual({ ok: true })
    expect(spy).toHaveBeenCalledTimes(4)
  })

  it('si no puede renovar el JWT, avisa una vez que la sesión se terminó y tira el 401', async () => {
    const expired = vi.fn()
    onSessionExpired(expired)
    let tokens = 0
    const spy = mockFetch((url) => {
      if (url.endsWith('/v1/auth/token')) return ++tokens === 1 ? Response.json({ token: 'jwt-1' }) : new Response(null, { status: 401 })
      return Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 })
    })
    const error = await api.get('/v1/tareas').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' })
    expect(expired).toHaveBeenCalledOnce()
    // token → API (401) → token (sin sesión): no reintenta sin JWT.
    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('sin sesión desde el principio también avisa; con notifyExpired: false, no', async () => {
    const expired = vi.fn()
    onSessionExpired(expired)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? new Response(null, { status: 401 })
        : Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 }),
    )
    await api.get('/v1/tareas').catch(() => undefined)
    expect(expired).toHaveBeenCalledOnce()
    await request('/v1/auth/me', { notifyExpired: false }).catch(() => undefined)
    expect(expired).toHaveBeenCalledOnce()
  })

  it('traduce el formato de error estándar a ApiError', async () => {
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json(
            { error: { code: 'validation_error', message: 'Datos inválidos', details: [{ path: 'titulo' }] } },
            { status: 400 },
          ),
    )
    const error = await api.post('/v1/tareas', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'validation_error', details: [{ path: 'titulo' }] })
  })

  it('403 password_change_required: avisa que hay que cambiar la contraseña y tira el error', async () => {
    const required = vi.fn()
    onPasswordChangeRequired(required)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'password_change_required', message: 'x' } }, { status: 403 }),
    )
    const error = await api.get('/v1/tareas').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 403, code: 'password_change_required' })
    expect(required).toHaveBeenCalledOnce()
  })

  it('otro 403 (falta un permiso) no lleva al cambio de contraseña', async () => {
    const required = vi.fn()
    onPasswordChangeRequired(required)
    mockFetch((url) =>
      url.endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'forbidden', message: 'x' } }, { status: 403 }),
    )
    await expect(api.get('/v1/tareas')).rejects.toMatchObject({ status: 403, code: 'forbidden' })
    expect(required).not.toHaveBeenCalled()
  })

  it('204 no tiene cuerpo', async () => {
    mockFetch((url) => (url.endsWith('/v1/auth/token') ? Response.json({ token: 'jwt' }) : new Response(null, { status: 204 })))
    await expect(api.delete('/v1/tareas/1')).resolves.toBeUndefined()
  })
})
