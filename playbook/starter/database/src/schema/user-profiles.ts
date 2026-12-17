import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

// App profile of each Neon Auth user (guidelines, section 5.7). Like `user_roles`, it stores only the id
// (the JWT `sub`), with no FK: app_user can't read the `neon_auth` schema.
//
// No RLS, by the same reasoning as the access control tables (roles, permissions and assignments): it holds no
// personal data, only the password change flag, and the API always reads and changes it for the JWT's user,
// in the session guard, without `withUser`. If the profile gains personal data, it gets RLS enabled and forced
// (section 7.1) and access goes through `withUser`.

/**
 * User profile. `must_change_password` set to `true` forces a password change before using the API
 * (403 `password_change_required`): set by the default admin migration (`npm run db:initial-admin`) and by every
 * account created with an initial password; cleared by `POST /v1/auth/password/change`. No profile, no flag.
 */
export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id').primaryKey(),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type UserProfile = typeof userProfiles.$inferSelect
