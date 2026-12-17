import type { AuthUser, UserAccess } from '@starter/auth-guard'
import type { Db } from '@starter/db'

/** Bindings and variables of the `starter-api` Worker (wrangler.jsonc; locally, .dev.vars). */
export type Bindings = {
  /** Hyperdrive to Neon: <producto>-db-prod in production (wrangler.jsonc root), <producto>-db-dev in dev (previews block). */
  HYPERDRIVE: Hyperdrive
  /** Environment: `prod` (wrangler.jsonc root), `dev` (previews block), `local` (scripts/dev.mjs) or `test` (vitest). */
  APP_ENV?: string
  /** The branch's Neon Auth (managed Better Auth) URL: `https://<ep>.neonauth.<region>.neon.tech/neondb/auth`. */
  NEON_AUTH_URL?: string
  /** Origins allowed by CORS, comma-separated. Empty, no origin is accepted. */
  CORS_ORIGINS?: string
  /** `"true"` enables `POST /v1/auth/sign-up/email`. Closed by default: an admin creates accounts. */
  AUTH_ALLOW_SIGN_UP?: string
  /** Rate limit for the public auth routes (ratelimits in wrangler.jsonc). */
  AUTH_RATE_LIMITER?: RateLimit
  /** Service binding to the `starter-site` Worker (always prod's, also in dev): checked by `/health`. */
  SITE?: Fetcher
  /** Service binding to the `starter-backoffice` Worker (always prod's, also in dev): checked by `/health`. */
  BACKOFFICE?: Fetcher
  /** DSN of Sentry's `api` project (public: it only allows sending events). Empty, Sentry sends nothing. */
  SENTRY_DSN?: string
  /** Worker version metadata: its id is the Sentry release. */
  CF_VERSION_METADATA?: WorkerVersionMetadata
}

export type { AuthUser, UserAccess }

/**
 * What `sessionGuard` (`user`), `withDb` (`db`), `requirePermission` (`access`) and
 * `passwordChangeGuard` (`mustChangePassword`) leave in the context.
 */
export type Variables = {
  user: AuthUser
  db: Db
  access: UserAccess
  mustChangePassword: boolean
}

/** Hono env type for the app and every router. */
export type AppEnv = { Bindings: Bindings; Variables: Variables }
