// withDb (guidelines, section 14.8): without the Hyperdrive binding it fails with a clear error, without trying another URL.
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { hyperdriveConnectionString, withDb, type DbEnv } from '../src/hono.ts'

describe('withDb', () => {
  it('without the HYPERDRIVE binding: clear error and never reaches the controller', async () => {
    const controller = vi.fn()
    const errors: Error[] = []
    const app = new Hono<DbEnv>()
    app.onError((error, c) => {
      errors.push(error)
      return c.text('error', 500)
    })
    app.use('*', withDb)
    app.get('/', (c) => {
      controller()
      return c.text('ok')
    })

    const res = await app.request('/', {}, {})
    expect(res.status).toBe(500)
    expect(errors[0]?.message).toMatch(/Falta el binding HYPERDRIVE/)
    expect(controller).not.toHaveBeenCalled()
  })

  it('takes the URL only from the binding', () => {
    expect(hyperdriveConnectionString({ HYPERDRIVE: { connectionString: 'postgres://h/db' } })).toBe('postgres://h/db')
    expect(() => hyperdriveConnectionString({})).toThrow(/HYPERDRIVE/)
    expect(() => hyperdriveConnectionString({ HYPERDRIVE: { connectionString: '' } })).toThrow(/HYPERDRIVE/)
  })
})
