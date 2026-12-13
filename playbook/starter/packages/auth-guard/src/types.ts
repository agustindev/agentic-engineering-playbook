import type { Context } from 'hono'
import type { Db } from '@starter/db'

/** Usuario autenticado, sacado del JWT de Neon Auth. */
export type AuthUser = {
  id: string
  email: string | null
  name: string | null
}

/** Roles y permisos efectivos del usuario del request (guidelines, sección 5.5). */
export type UserAccess = {
  roles: string[]
  permissions: string[]
}

/** Lo que el guard lee del Worker (wrangler.jsonc; en local, .dev.vars). */
export type AuthBindings = {
  /** URL de Neon Auth de la rama: de ella salen el JWKS, el `iss` y el `aud` (guidelines, sección 5.3). */
  NEON_AUTH_URL?: string
  /** Ids de usuario (sub del JWT) con todos los permisos, separados por coma: para dar de alta al primer admin. */
  BOOTSTRAP_ADMIN_USER_IDS?: string
}

/** Lo que el guard deja en el contexto: `user` (requireAuth), `access` (requirePermission). `db` lo pone `withDb`. */
export type AuthVariables = {
  user: AuthUser
  db: Db
  access: UserAccess
}

/** Entorno de Hono mínimo que necesitan los middlewares de este paquete. El de cada Worker lo extiende. */
export type AuthEnv = { Bindings: AuthBindings; Variables: AuthVariables }

/** Error en el formato único de la API: `{ error: { code, message } }` (guidelines, sección 3.1). */
export function errorResponse(c: Context, status: 401 | 403 | 500, code: string, message: string) {
  return c.json({ error: { code, message } }, status)
}
