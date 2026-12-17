import { sql } from 'drizzle-orm'
import type { Db } from './client.ts'

/** Which Neon database the app connected to: reported by the database itself, not by the Worker's config. */
export type DbIdentity = {
  /** Database name (`current_database()`), e.g. `neondb`. */
  database: string
  /** Neon project id (`neon.project_id`), or `null` outside Neon (local or test database). */
  projectId: string | null
  /** Neon branch id (`neon.branch_id`), or `null` outside Neon. */
  branchId: string | null
}

/**
 * Minimal database probe for the health check (guidelines, section 3.10) that also says which database it is:
 * database name plus Neon project and branch. They're read from `pg_settings` rather than `current_setting()`,
 * because if the role can't see a setting `pg_settings` omits it while `current_setting()` fails.
 * Lives here and not in the handler because apps don't write SQL (section 14.8).
 */
export async function ping(db: Db): Promise<DbIdentity> {
  const result = await db.execute<{ database: string; project_id: string | null; branch_id: string | null }>(sql`
    select
      current_database() as database,
      (select setting from pg_settings where name = 'neon.project_id') as project_id,
      (select setting from pg_settings where name = 'neon.branch_id') as branch_id
  `)
  const row = result.rows[0]
  return { database: row.database, projectId: row.project_id ?? null, branchId: row.branch_id ?? null }
}
