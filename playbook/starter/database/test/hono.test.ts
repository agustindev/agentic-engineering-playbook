// withDb (guidelines, sección 14.8): sin el binding de Hyperdrive falla con un error claro, sin probar otra URL.
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { hyperdriveConnectionString, withDb, type DbEnv } from '../src/hono.ts'

describe('withDb', () => {
  it('sin el binding HYPERDRIVE: error claro y no llega al controller', async () => {
    const controller = vi.fn()
    const errores: Error[] = []
    const app = new Hono<DbEnv>()
    app.onError((error, c) => {
      errores.push(error)
      return c.text('error', 500)
    })
    app.use('*', withDb)
    app.get('/', (c) => {
      controller()
      return c.text('ok')
    })

    const res = await app.request('/', {}, {})
    expect(res.status).toBe(500)
    expect(errores[0]?.message).toMatch(/Falta el binding HYPERDRIVE/)
    expect(controller).not.toHaveBeenCalled()
  })

  it('toma la URL solo del binding', () => {
    expect(hyperdriveConnectionString({ HYPERDRIVE: { connectionString: 'postgres://h/db' } })).toBe('postgres://h/db')
    expect(() => hyperdriveConnectionString({})).toThrow(/HYPERDRIVE/)
    expect(() => hyperdriveConnectionString({ HYPERDRIVE: { connectionString: '' } })).toThrow(/HYPERDRIVE/)
  })
})
