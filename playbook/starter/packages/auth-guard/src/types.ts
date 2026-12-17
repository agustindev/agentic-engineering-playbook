import type { Context } from 'hono'
import type { Db } from '@starter/db'

/** Authenticated user, taken from the Neon Auth JWT. */
export type AuthUser = {
  id: string
  email: string | null
  name: string | null
}

/** Effective roles and permissions of the request's user (guidelines, section 5.5). */
export type UserAccess = {
  roles: string[]
  permissions: string[]
}

/** What the guard reads from the Worker (wrangler.jsonc; locally, .dev.vars). */
export type AuthBindings = {
  /** The branch's Neon Auth URL: the JWKS, `iss` and `aud` come from it (guidelines, section 5.3). */
  NEON_AUTH_URL?: string
}

/**
 * What the guard leaves in the context: `user` (requireAuth), `access` (requirePermission) and `mustChangePassword`
 * (passwordChangeGuard). `db` is set by `withDb`.
 */
export type AuthVariables = {
  user: AuthUser
  db: Db
  access: UserAccess
  mustChangePassword: boolean
}

/** Minimal Hono env the middlewares in this package need. Each Worker's env extends it. */
export type AuthEnv = { Bindings: AuthBindings; Variables: AuthVariables }

/** Error in the API's single format: `{ error: { code, message } }` (guidelines, section 3.1). */
export function errorResponse(c: Context, status: 401 | 403 | 500, code: string, message: string) {
  return c.json({ error: { code, message } }, status)
}
