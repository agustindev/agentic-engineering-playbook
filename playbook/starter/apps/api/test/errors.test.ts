import { Hono } from 'hono'
import { requestId } from 'hono/request-id'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { captureException } from '@sentry/cloudflare'
import type { AppEnv } from '../src/lib/env.ts'
import { handleError, NotFoundError } from '../src/lib/errors.ts'

vi.mock('@sentry/cloudflare', () => ({ captureException: vi.fn() }))

const app = new Hono<AppEnv>()
app.use('*', requestId())
app.onError(handleError)
app.get('/boom/:id', () => {
  throw new Error('se rompió')
})
app.get('/missing', () => {
  throw new NotFoundError('Tarea')
})

describe('handleError y Sentry', () => {
  beforeEach(() => vi.mocked(captureException).mockClear())

  it('manda a Sentry el error no manejado, con la ruta y el request_id, y responde 500 sin detalles', async () => {
    const res = await app.request('/boom/123', { headers: { 'x-request-id': 'req-1' } })

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: { code: 'internal_error', message: 'Error interno' } })
    expect(captureException).toHaveBeenCalledOnce()
    const [error, hint] = vi.mocked(captureException).mock.calls[0]!
    expect((error as Error).message).toBe('se rompió')
    expect(hint).toEqual({ tags: { route: '/boom/:id', request_id: 'req-1' } })
  })

  it('no manda a Sentry los errores propios de la app (4xx)', async () => {
    const res = await app.request('/missing')

    expect(res.status).toBe(404)
    expect(captureException).not.toHaveBeenCalled()
  })
})
