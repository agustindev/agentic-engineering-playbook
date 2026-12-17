import { createMiddleware } from 'hono/factory'
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { errorResponse, type AuthBindings, type AuthEnv, type AuthUser } from './types.ts'

export type NeonAuthConfig = { baseUrl: string; jwksUrl: string; issuer: string; audience: string }

/**
 * Neon Auth JWT verification settings (guidelines, sections 5.2 and 5.3): everything comes from `NEON_AUTH_URL`.
 * JWKS at `<NEON_AUTH_URL>/.well-known/jwks.json`; `iss` and `aud` = the origin of `<NEON_AUTH_URL>`.
 * `null` if the variable is missing or an unfilled placeholder (`<NEON_AUTH_URL_PROD>` isn't a URL).
 */
export function neonAuthConfig(env: AuthBindings): NeonAuthConfig | null {
  if (!env.NEON_AUTH_URL) return null
  const baseUrl = env.NEON_AUTH_URL.replace(/\/+$/, '')
  if (!URL.canParse(baseUrl)) return null
  const origin = new URL(baseUrl).origin
  return { baseUrl, jwksUrl: `${baseUrl}/.well-known/jwks.json`, issuer: origin, audience: origin }
}

// One JWKS per URL, at module level: jose caches the keys across requests in the same isolate.
const jwksCache = new Map<string, JWTVerifyGetKey>()

function jwksFor(url: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(url)
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url))
    jwksCache.set(url, jwks)
  }
  return jwks
}

/** Verifies a Neon Auth access JWT (signature, `exp`, `iss`, `aud`). `null` if it isn't valid. */
export async function verifyAccessToken(config: NeonAuthConfig, token: string): Promise<AuthUser | null> {
  try {
    const { payload } = await jwtVerify(token, jwksFor(config.jwksUrl), { issuer: config.issuer, audience: config.audience })
    if (!payload.sub) return null
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      name: typeof payload.name === 'string' ? payload.name : null,
    }
  } catch {
    return null
  }
}

/**
 * Requires a valid `Authorization: Bearer <JWT>` and puts the user in `c.var.user` (guidelines, section 5.3).
 * Not mounted route by route: `sessionGuard` applies it to everything that isn't public (section 5.6).
 */
export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  const header = c.req.header('Authorization')
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null
  if (!token) return errorResponse(c, 401, 'unauthorized', 'Hace falta iniciar sesión')
  const config = neonAuthConfig(c.env)
  if (!config) return errorResponse(c, 500, 'auth_not_configured', 'La autenticación no está configurada')
  const user = await verifyAccessToken(config, token)
  if (!user) return errorResponse(c, 401, 'unauthorized', 'Sesión inválida o vencida')
  c.set('user', user)
  await next()
})
