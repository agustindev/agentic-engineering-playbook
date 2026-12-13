import { sql } from 'drizzle-orm'
import type { Db } from './client.ts'

/** Transacción de Drizzle: lo que recibe el callback de `db.transaction`. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Unit of Work con contexto de usuario para RLS (guidelines, sección 7.1). Abre una transacción, fija
 * `app.user_id` solo para esa transacción (`set_config(…, true)`) y corre `fn` adentro. Las políticas RLS
 * leen ese valor con `current_setting('app.user_id', true)`: sin él, no devuelven filas (deny by default).
 *
 * Todo acceso a tablas con datos de usuarios pasa por acá. Las de configuración (roles, permisos) no.
 */
export async function withUser<T>(db: Db, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return fn(tx)
  })
}
