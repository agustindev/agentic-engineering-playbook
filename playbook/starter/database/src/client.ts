import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import * as schema from './schema/index.ts'

export type Db = NodePgDatabase<typeof schema>

/**
 * Opens a database connection (guidelines, section 14.8).
 *
 * In a Worker: `connectDb(env.HYPERDRIVE.connectionString)` once per request (Hyperdrive does the pooling)
 * and `ctx.waitUntil(close())` when done. Outside Cloudflare (scripts, seeds): Neon's direct URL.
 */
export async function connectDb(connectionString: string) {
  const client = new Client({ connectionString })
  // In Workers, pg-cloudflare emits `error` when the socket closes with a pending read. Without a
  // listener, EventEmitter turns it into an unhandled error: after `close()` it's ignored; before, it's logged
  // (the running query still fails with its own error).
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
