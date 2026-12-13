import { eq, sql } from 'drizzle-orm'
import type { Db } from '../client.ts'
import { userProfiles } from '../schema/user-profiles.ts'

/**
 * Acceso a los perfiles de la app (guidelines, sección 5.7). Sin reglas de negocio: quien lo llama decide qué
 * responder. Lo usan el control de cambio de contraseña (`@starter/auth-guard`) y `POST /v1/auth/password/change`.
 */
export class UserProfilesRepository {
  constructor(private readonly db: Db) {}

  /** `true` si el usuario tiene que cambiar la contraseña. Sin perfil, `false`. */
  async mustChangePassword(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ mustChangePassword: userProfiles.mustChangePassword })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
    return row?.mustChangePassword ?? false
  }

  /** Apaga la marca después de un cambio de contraseña. Sin perfil, no hace nada. */
  async clearMustChangePassword(userId: string): Promise<void> {
    await this.db
      .update(userProfiles)
      .set({ mustChangePassword: false, updatedAt: sql`now()` })
      .where(eq(userProfiles.userId, userId))
  }
}
