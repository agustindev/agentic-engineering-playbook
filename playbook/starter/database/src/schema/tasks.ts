import { sql } from 'drizzle-orm'
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

// Starter example resource: one task per row, owned by a Neon Auth user. Shows the full pattern
// (schema, migration, RLS, repository, controller, tests and screen). Delete it or replace it with the
// product's first real resource.
//
// The SQL names (table `tareas`, columns `titulo` and `estado`, the stored status values and the constraint
// names) come from the existing migrations and stay as they are; only the TypeScript names are in English.

/** Possible task statuses (stored values). */
export const TASK_STATUSES = ['pendiente', 'en_curso', 'hecha'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

/**
 * Tasks. `owner_id` is the `sub` of the Neon Auth JWT, with no FK (app_user cannot read `neon_auth`).
 * RLS enabled and forced: each user sees and changes only their own (migration 0001).
 */
export const tasks = pgTable(
  'tareas',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    title: text('titulo').notNull(),
    status: text('estado', { enum: TASK_STATUSES }).notNull().default('pendiente'),
    ownerId: text('owner_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tareas_owner_id_idx').on(t.ownerId, t.id),
    check('tareas_estado_check', sql`${t.status} in ('pendiente', 'en_curso', 'hecha')`),
    check('tareas_titulo_check', sql`length(${t.title}) between 1 and 200`),
  ],
)

export type Task = typeof tasks.$inferSelect
