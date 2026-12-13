import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

// Perfil de la app de cada usuario de Neon Auth (guidelines, sección 5.7). Como `user_roles`, guarda solo el id
// (el `sub` del JWT), sin FK: app_user no lee el esquema `neon_auth`.
//
// Sin RLS, con el mismo criterio que las tablas de control de acceso (roles, permisos y asignaciones): no tiene
// datos personales, solo la marca de cambio de contraseña, y la API la lee y la cambia siempre por el usuario del
// JWT, en el control de sesión, sin `withUser`. Si el perfil suma datos personales, va RLS habilitado y forzado
// (sección 7.1) y el acceso pasa por `withUser`.

/**
 * Perfil del usuario. `must_change_password` en `true` obliga a cambiar la contraseña antes de usar la API
 * (403 `password_change_required`): lo prende la migración del admin por defecto (`npm run db:admin-inicial`) y toda
 * alta con contraseña inicial; lo apaga `POST /v1/auth/password/change`. Sin perfil, no hay marca.
 */
export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id').primaryKey(),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type UserProfile = typeof userProfiles.$inferSelect
