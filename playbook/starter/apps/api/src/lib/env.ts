import type { Db } from '@starter/db'

/** Bindings y variables del Worker `starter-api` (wrangler.jsonc; en local, .dev.vars). */
export type Bindings = {
  /** Hyperdrive hacia Neon: <producto>-db-prod en producción (raíz del wrangler.jsonc), <producto>-db-dev en dev (bloque previews). */
  HYPERDRIVE: Hyperdrive
  /** Entorno: `prod` (raíz del wrangler.jsonc), `dev` (bloque previews), `local` (scripts/dev.mjs) o `test` (vitest). */
  APP_ENV?: string
  /** URL de Neon Auth (Better Auth gestionado) de la rama: `https://<ep>.neonauth.<región>.neon.tech/neondb/auth`. */
  NEON_AUTH_URL?: string
  /** Orígenes permitidos por CORS, separados por coma. Sin valor, no se acepta ningún origen. */
  CORS_ORIGINS?: string
  /** `"true"` habilita `POST /v1/auth/sign-up/email`. Por defecto cerrado: las cuentas las crea un admin. */
  AUTH_ALLOW_SIGN_UP?: string
  /** Ids de usuario (sub del JWT) con todos los permisos, separados por coma: para dar de alta al primer admin. */
  BOOTSTRAP_ADMIN_USER_IDS?: string
  /** Rate limit de las rutas públicas de auth (ratelimits en wrangler.jsonc). */
  AUTH_RATE_LIMITER?: RateLimit
  /** Service binding al Worker `starter-site` (siempre el de prod, también en dev): lo prueba `/health`. */
  SITE?: Fetcher
  /** Service binding al Worker `starter-backoffice` (siempre el de prod, también en dev): lo prueba `/health`. */
  BACKOFFICE?: Fetcher
  /** DSN del proyecto `api` de Sentry (pública: solo sirve para mandar eventos). Sin valor, Sentry no manda nada. */
  SENTRY_DSN?: string
  /** Metadatos de la versión del Worker: su id es el release de Sentry. */
  CF_VERSION_METADATA?: WorkerVersionMetadata
}

/** Usuario autenticado, sacado del JWT de Neon Auth. */
export type AuthUser = {
  id: string
  email: string | null
  name: string | null
}

/** Roles y permisos efectivos del usuario del request. */
export type UserAccess = {
  roles: string[]
  permissions: string[]
}

export type Variables = {
  user: AuthUser
  db: Db
  access: UserAccess
}

/** Tipo de entorno de Hono para la app y todos los routers. */
export type AppEnv = { Bindings: Bindings; Variables: Variables }
