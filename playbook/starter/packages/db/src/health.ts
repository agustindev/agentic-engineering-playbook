import { sql } from 'drizzle-orm'
import type { Db } from './client.ts'

/** A qué base de Neon se conectó la app: lo informa la propia base, no la configuración del Worker. */
export type DbIdentity = {
  /** Nombre de la base (`current_database()`), por ejemplo `neondb`. */
  database: string
  /** Id del proyecto de Neon (`neon.project_id`), o `null` fuera de Neon (base local o de test). */
  projectId: string | null
  /** Id de la rama de Neon (`neon.branch_id`), o `null` fuera de Neon. */
  branchId: string | null
}

/**
 * Prueba mínima de la base para el health check (guidelines, sección 3.10), que además dice cuál es:
 * nombre de la base y proyecto y rama de Neon. Se leen de `pg_settings` y no con `current_setting()`,
 * porque si el rol no puede ver un ajuste `pg_settings` lo omite y `current_setting()` falla.
 * Vive acá y no en el handler porque las apps no escriben SQL (sección 14.8).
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
