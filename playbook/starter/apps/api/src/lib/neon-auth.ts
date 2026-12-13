import type { Context } from 'hono'
import { neonAuthConfig } from '@starter/auth-guard'
import type { AppEnv } from './env.ts'
import { AppError } from './errors.ts'

// Headers del cliente que Better Auth necesita: cookies de sesión, origen (lo valida contra
// los trusted origins como protección CSRF) y datos para su rate limit y auditoría de sesiones.
const FORWARDED_REQUEST_HEADERS = ['content-type', 'cookie', 'origin', 'user-agent', 'accept', 'accept-language']

// Headers de Neon Auth que vuelven al cliente. `set-cookie` se trata aparte.
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'cache-control', 'set-auth-jwt', 'set-auth-token']

/**
 * Reenvía el request a un endpoint de Neon Auth (Better Auth) y devuelve su respuesta tal cual,
 * con las cookies de sesión reescritas para el dominio de la API. Así el frontend habla con un solo origen.
 *
 * @param path endpoint de Better Auth, ej. `/sign-in/email`. Solo rutas fijas definidas en el controller.
 * @param body cuerpo a mandar en lugar del del request (ya validado), cuando el controller lo completa.
 */
export async function forwardToNeonAuth(c: Context<AppEnv>, path: string, body?: unknown): Promise<Response> {
  const config = neonAuthConfig(c.env)
  if (!config) throw new AppError(500, 'auth_not_configured', 'La autenticación no está configurada')
  const { baseUrl } = config
  const url = new URL(`${baseUrl}${path}`)
  url.search = new URL(c.req.url).search

  const headers = new Headers()
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = c.req.header(name)
    if (value) headers.set(name, value)
  }
  const clientIp = c.req.header('cf-connecting-ip')
  if (clientIp) headers.set('x-forwarded-for', clientIp)

  const hasBody = c.req.method !== 'GET' && c.req.method !== 'HEAD'
  if (body !== undefined) headers.set('content-type', 'application/json')
  const upstream = await fetch(url, {
    method: c.req.method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : hasBody ? await c.req.arrayBuffer() : undefined,
    redirect: 'manual',
  })

  const response = new Headers()
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) response.set(name, value)
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    response.append('set-cookie', rewriteCookieForApi(cookie))
  }
  if (!upstream.ok && upstream.headers.get('content-type')?.includes('application/json')) {
    return new Response(JSON.stringify(await toStandardError(upstream)), { status: upstream.status, headers: response })
  }
  return new Response(upstream.body, { status: upstream.status, headers: response })
}

/** Traduce el error de Better Auth (`{ code, message }`) al formato único de la API. */
async function toStandardError(upstream: Response) {
  const body = (await upstream.json().catch(() => ({}))) as { code?: unknown; message?: unknown }
  const code = typeof body.code === 'string' ? body.code.toLowerCase() : 'auth_error'
  const message = typeof body.message === 'string' ? body.message : 'Error de autenticación'
  return { error: { code, message } }
}

/** Saca el `Domain` de la cookie para que el navegador la guarde para el dominio de la API. */
function rewriteCookieForApi(cookie: string): string {
  return cookie
    .split(';')
    .filter((part) => !/^\s*domain=/i.test(part))
    .join(';')
}
