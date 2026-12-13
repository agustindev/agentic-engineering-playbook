import { createMiddleware } from 'hono/factory'
import { connectDb } from '@starter/db'
import type { AppEnv } from './env.ts'

/**
 * Abre una conexión a la base para el request y la deja en `c.var.db`; la cierra con `waitUntil`
 * al terminar (Hyperdrive hace el pool). Se usa solo en los routers que leen o escriben datos.
 */
export const withDb = createMiddleware<AppEnv>(async (c, next) => {
  const { db, close } = await connectDb(c.env.HYPERDRIVE.connectionString)
  c.set('db', db)
  try {
    await next()
  } finally {
    c.executionCtx.waitUntil(close())
  }
})
