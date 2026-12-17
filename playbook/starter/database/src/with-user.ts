import { sql } from 'drizzle-orm'
import type { Db } from './client.ts'

/** Drizzle transaction: what the `db.transaction` callback receives. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Unit of Work with user context for RLS (guidelines, section 7.1). Opens a transaction, sets
 * `app.user_id` for that transaction only (`set_config(…, true)`) and runs `fn` inside it. RLS policies
 * read that value with `current_setting('app.user_id', true)`: without it, they return no rows (deny by default).
 *
 * Every access to tables with user data goes through here. Configuration tables (roles, permissions) don't.
 */
export async function withUser<T>(db: Db, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return fn(tx)
  })
}
