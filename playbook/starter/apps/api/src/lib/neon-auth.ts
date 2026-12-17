import type { Context } from 'hono'
import { neonAuthConfig } from '@starter/auth-guard'
import type { AppEnv } from './env.ts'
import { AppError } from './errors.ts'

// Client headers Better Auth needs: session cookies, origin (validated against the trusted
// origins as CSRF protection) and data for its rate limit and session auditing.
const FORWARDED_REQUEST_HEADERS = ['content-type', 'cookie', 'origin', 'user-agent', 'accept', 'accept-language']

// Neon Auth headers that go back to the client. `set-cookie` is handled separately.
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'cache-control', 'set-auth-jwt', 'set-auth-token']

/**
 * Forwards the request to a Neon Auth (Better Auth) endpoint and returns its response as is,
 * with the session cookies rewritten for the API's domain. That way the frontend talks to a single origin.
 *
 * @param path Better Auth endpoint, e.g. `/sign-in/email`. Only fixed routes defined in the controller.
 * @param body body to send instead of the request's (already validated), when the controller fills it in.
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

/** Translates the Better Auth error (`{ code, message }`) into the API's single format. */
async function toStandardError(upstream: Response) {
  const body = (await upstream.json().catch(() => ({}))) as { code?: unknown; message?: unknown }
  const code = typeof body.code === 'string' ? body.code.toLowerCase() : 'auth_error'
  const message = typeof body.message === 'string' ? body.message : 'Error de autenticación'
  return { error: { code, message } }
}

/** Strips the cookie's `Domain` so the browser stores it for the API's domain. */
function rewriteCookieForApi(cookie: string): string {
  return cookie
    .split(';')
    .filter((part) => !/^\s*domain=/i.test(part))
    .join(';')
}
