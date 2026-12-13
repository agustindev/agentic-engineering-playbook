// La conexión a la base para los Workers con Hono (guidelines, sección 14.8, "La conexión a la base").
// Subpath aparte (`@starter/db/hono`) para que scripts y seeds no carguen Hono.
import { createMiddleware } from 'hono/factory'
import { connectDb, type Db } from './client.ts'

/** Nombre del binding de Hyperdrive en el wrangler.jsonc de cada Worker. El mismo en todos los Workers. */
export const DB_BINDING = 'HYPERDRIVE'

/** Lo que se usa del binding de Hyperdrive (el tipo completo es `Hyperdrive`, de @cloudflare/workers-types). */
type HyperdriveBinding = { connectionString: string }

export type DbEnv = { Bindings: { [DB_BINDING]?: HyperdriveBinding }; Variables: { db: Db } }

/**
 * La URL de conexión del binding de Hyperdrive. Si falta, error claro: nunca cae a otra URL.
 * La credencial vive en la configuración de Hyperdrive de cada entorno, no en el código ni en `vars`.
 */
export function hyperdriveConnectionString(env: DbEnv['Bindings']): string {
  const connectionString = env[DB_BINDING]?.connectionString
  if (!connectionString) {
    throw new Error(`Falta el binding ${DB_BINDING}: la base no está configurada en este Worker (wrangler.jsonc, "hyperdrive")`)
  }
  return connectionString
}

/**
 * Una conexión por request en `c.var.db`, cerrada con `waitUntil` sin demorar la respuesta (Hyperdrive hace el pool).
 * Se monta después del control de sesión (5.6): sin sesión no se abre conexión.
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
