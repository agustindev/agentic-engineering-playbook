import { createMiddleware } from 'hono/factory'
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import { errorResponse, type AuthBindings, type AuthEnv, type AuthUser } from './types.ts'

export type NeonAuthConfig = { baseUrl: string; jwksUrl: string; issuer: string; audience: string }

/**
 * Datos de verificación del JWT de Neon Auth (guidelines, secciones 5.2 y 5.3): todo sale de `NEON_AUTH_URL`.
 * JWKS en `<NEON_AUTH_URL>/.well-known/jwks.json`; `iss` y `aud` = origen de `<NEON_AUTH_URL>`.
 * `null` si la variable falta o es un placeholder sin completar (`<NEON_AUTH_URL_PROD>` no es una URL).
 */
export function neonAuthConfig(env: AuthBindings): NeonAuthConfig | null {
  if (!env.NEON_AUTH_URL) return null
  const baseUrl = env.NEON_AUTH_URL.replace(/\/+$/, '')
  if (!URL.canParse(baseUrl)) return null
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

/** Verifica un JWT de acceso de Neon Auth (firma, `exp`, `iss`, `aud`). `null` si no es válido. */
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
 * Exige `Authorization: Bearer <JWT>` válido y deja el usuario en `c.var.user` (guidelines, sección 5.3).
 * No se monta ruta por ruta: lo aplica `sessionGuard` a todo lo que no es público (sección 5.6).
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
