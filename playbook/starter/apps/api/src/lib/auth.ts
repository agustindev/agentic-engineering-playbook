import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { createMiddleware } from 'hono/factory'
import { AppError, UnauthorizedError } from './errors.ts'
import type { AppEnv, AuthUser, Bindings } from './env.ts'

/**
 * Datos de verificación del JWT de Neon Auth (guidelines, sección 5.2): EdDSA, 15 minutos,
 * JWKS en `<NEON_AUTH_URL>/.well-known/jwks.json`, `iss` y `aud` = origen de `<NEON_AUTH_URL>`.
 */
export function neonAuthConfig(env: Bindings) {
  const notConfigured = () => new AppError(500, 'auth_not_configured', 'La autenticación no está configurada')
  if (!env.NEON_AUTH_URL) throw notConfigured()
  const baseUrl = env.NEON_AUTH_URL.replace(/\/+$/, '')
  // Un placeholder sin completar (`<NEON_AUTH_URL_PROD>`) no es una URL: mismo error que sin variable.
  if (!URL.canParse(baseUrl)) throw notConfigured()
  const origin = new URL(baseUrl).origin
  return { baseUrl, jwksUrl: `${baseUrl}/.well-known/jwks.json`, issuer: origin, audience: origin }
}

// Un JWKS por URL, a nivel de módulo: jose cachea las claves entre requests del mismo isolate.
const jwksCache = new Map<string, JWTVerifyGetKey>()

function jwksFor(url: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(url)
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url))
    jwksCache.set(url, jwks)
  }
  return jwks
}

/** Verifica un JWT de acceso de Neon Auth y devuelve el usuario. Tira `UnauthorizedError` si no es válido. */
export async function verifyAccessToken(env: Bindings, token: string): Promise<AuthUser> {
  const { jwksUrl, issuer, audience } = neonAuthConfig(env)
  try {
    const { payload } = await jwtVerify(token, jwksFor(jwksUrl), { issuer, audience })
    if (!payload.sub) throw new UnauthorizedError()
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      name: typeof payload.name === 'string' ? payload.name : null,
    }
  } catch {
    throw new UnauthorizedError('Sesión inválida o vencida')
  }
}

/**
 * Exige `Authorization: Bearer <JWT>` válido y deja el usuario en `c.var.user` (guidelines, sección 5.3).
 * Va en todo router salvo las rutas públicas, que se marcan explícitamente.
 */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization')
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null
  if (!token) throw new UnauthorizedError()
  c.set('user', await verifyAccessToken(c.env, token))
  await next()
})
