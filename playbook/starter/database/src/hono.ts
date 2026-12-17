// Database connection for the Hono Workers (guidelines, section 14.8, "La conexión a la base").
// Separate subpath (`@starter/db/hono`) so scripts and seeds don't load Hono.
import { createMiddleware } from 'hono/factory'
import { connectDb, type Db } from './client.ts'

/** Name of the Hyperdrive binding in each Worker's wrangler.jsonc. The same in every Worker. */
export const DB_BINDING = 'HYPERDRIVE'

/** The part of the Hyperdrive binding we use (the full type is `Hyperdrive`, from @cloudflare/workers-types). */
type HyperdriveBinding = { connectionString: string }

export type DbEnv = { Bindings: { [DB_BINDING]?: HyperdriveBinding }; Variables: { db: Db } }

/**
 * The connection URL from the Hyperdrive binding. If missing, a clear error: it never falls back to another URL.
 * The credential lives in each environment's Hyperdrive config, not in the code or in `vars`.
 */
export function hyperdriveConnectionString(env: DbEnv['Bindings']): string {
  const connectionString = env[DB_BINDING]?.connectionString
  if (!connectionString) {
    throw new Error(`Falta el binding ${DB_BINDING}: la base no está configurada en este Worker (wrangler.jsonc, "hyperdrive")`)
  }
  return connectionString
}

/**
 * One connection per request in `c.var.db`, closed with `waitUntil` without delaying the response (Hyperdrive does the pooling).
 * Mounted after the session guard (5.6): no session, no connection.
 *
 *   app.use('/v1/*', sessionGuard(PUBLIC_ROUTES))
 *   app.use('/v1/*', onlyWithSession(withDb))
 */
export const withDb = createMiddleware<DbEnv>(async (c, next) => {
  const { db, close } = await connectDb(hyperdriveConnectionString(c.env))
  c.set('db', db)
  try {
    await next()
  } finally {
    c.executionCtx.waitUntil(close())
  }
})
