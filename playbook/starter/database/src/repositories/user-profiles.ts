import { eq, sql } from 'drizzle-orm'
import type { Db } from '../client.ts'
import { userProfiles } from '../schema/user-profiles.ts'

/**
 * App profile data access (guidelines, section 5.7). No business rules: the caller decides what to
 * respond. Used by the password change guard (`@starter/auth-guard`) and `POST /v1/auth/password/change`.
 */
export class UserProfilesRepository {
  constructor(private readonly db: Db) {}

  /** `true` if the user must change their password. No profile, `false`. */
  async mustChangePassword(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ mustChangePassword: userProfiles.mustChangePassword })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
    return row?.mustChangePassword ?? false
  }

  /** Clears the flag after a password change. No profile, does nothing. */
  async clearMustChangePassword(userId: string): Promise<void> {
    await this.db
      .update(userProfiles)
      .set({ mustChangePassword: false, updatedAt: sql`now()` })
      .where(eq(userProfiles.userId, userId))
  }
}
