import { sql } from 'drizzle-orm'
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

// Recurso de ejemplo del starter: una tarea por fila, de un usuario de Neon Auth. Muestra el patrón completo
// (esquema, migración, RLS, repository, controller, tests y pantalla). Se borra o se reemplaza por el primer
// recurso real del producto.

/** Estados posibles de una tarea. */
export const ESTADOS_TAREA = ['pendiente', 'en_curso', 'hecha'] as const
export type EstadoTarea = (typeof ESTADOS_TAREA)[number]

/**
 * Tareas. `owner_id` es el `sub` del JWT de Neon Auth, sin FK (app_user no lee `neon_auth`).
 * Con RLS habilitado y forzado: cada usuario ve y cambia solo las suyas (migración 0001).
 */
export const tareas = pgTable(
  'tareas',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    titulo: text('titulo').notNull(),
    estado: text('estado', { enum: ESTADOS_TAREA }).notNull().default('pendiente'),
    ownerId: text('owner_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tareas_owner_id_idx').on(t.ownerId, t.id),
    check('tareas_estado_check', sql`${t.estado} in ('pendiente', 'en_curso', 'hecha')`),
    check('tareas_titulo_check', sql`length(${t.titulo}) between 1 and 200`),
  ],
)

export type Tarea = typeof tareas.$inferSelect
