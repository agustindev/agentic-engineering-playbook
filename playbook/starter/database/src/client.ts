import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import * as schema from './schema/index.ts'

export type Db = NodePgDatabase<typeof schema>

/**
 * Abre una conexión a la base (guidelines, sección 14.8).
 *
 * En un Worker: `connectDb(env.HYPERDRIVE.connectionString)` una vez por request (Hyperdrive hace el pool)
 * y `ctx.waitUntil(close())` al terminar. Fuera de Cloudflare (scripts, seeds): la URL directa de Neon.
 */
export async function connectDb(connectionString: string) {
  const client = new Client({ connectionString })
  // En Workers, pg-cloudflare emite `error` cuando el socket se cierra con una lectura pendiente. Sin
  // listener, EventEmitter lo convierte en un error no manejado: después de `close()` se ignora; antes, se loguea
  // (la query en curso igual falla con su propio error).
  let closing = false
  client.on('error', (error) => {
    if (!closing) console.error(JSON.stringify({ level: 'error', msg: 'db_connection_error', error: error.message }))
  })
  await client.connect()
  const db: Db = drizzle({ client, schema })
  return {
    db,
    close: () => {
      closing = true
      return client.end()
    },
  }
}
