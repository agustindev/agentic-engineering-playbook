/**
 * The single API client (guidelines, section 4.4). Adds `Authorization: Bearer <JWT>`, requests a new JWT
 * when it expires and translates errors into the standard format `{ error: { code, message, details? } }`.
 * If the session ended (401 even after renewing the JWT), it notifies through `onSessionExpired` (guidelines, 5.6).
 * If the account must change its password (403 `password_change_required`), it notifies through `onPasswordChangeRequired` (5.7).
 *
 * The access JWT (15 min) lives only in memory, never in localStorage. The long-lived session is the HttpOnly cookie
 * that `POST /v1/auth/sign-in/email` sets on the API's domain; with it, `GET /v1/auth/token` returns a new JWT.
 */

const API_URL = import.meta.env.VITE_API_URL

/** API error with the standard format's code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

let accessToken: string | null = null

/** Requests a new JWT with the session cookie. `null` if there's no session. */
export async function refreshAccessToken(): Promise<string | null> {
  const res = await fetch(`${API_URL}/v1/auth/token`, { credentials: 'include' })
  const body = res.ok ? ((await res.json().catch(() => null)) as { token?: string } | null) : null
  accessToken = body?.token ?? null
  return accessToken
}

/** Forgets the in-memory JWT (on sign-out). */
export function clearAccessToken() {
  accessToken = null
}

let sessionExpiredHandler: (() => void) | null = null

/**
 * What to do when the session ended: the API responded 401 and the JWT couldn't be renewed with the cookie
 * (guidelines, section 5.6, requirement 8). The router registers it: goes to the login with the screen to come back to.
 */
export function onSessionExpired(handler: () => void) {
  sessionExpiredHandler = handler
}

let passwordChangeRequiredHandler: (() => void) | null = null

/**
 * What to do when the API responds 403 `password_change_required`: the account must change its password
 * before going on (guidelines, section 5.7). The router registers it: goes to the change screen.
 */
export function onPasswordChangeRequired(handler: () => void) {
  passwordChangeRequiredHandler = handler
}

type RequestOptions = {
  method?: string
  body?: unknown
  auth?: boolean
  /** `false` to not report that the session ended (used by the router guard, which already sends to the login). */
  notifyExpired?: boolean
}

/**
 * Calls the API. With `auth` (the default) it sends the JWT and, if the API responds 401, requests a new one and retries once.
 * If it still responds 401, the session ended: it forgets the JWT and notifies `onSessionExpired`.
 * Always sends cookies (`credentials: 'include'`): the login routes need them.
 */
export async function request<T>(
  path: string,
  { method = 'GET', body, auth = true, notifyExpired = true }: RequestOptions = {},
): Promise<T> {
  const send = (token: string | null) =>
    fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  let token = auth ? (accessToken ?? (await refreshAccessToken())) : null
  let res = await send(token)
  if (auth && res.status === 401 && token) {
    token = await refreshAccessToken()
    if (token) res = await send(token)
  }
  if (auth && res.status === 401) {
    clearAccessToken()
    if (notifyExpired) sessionExpiredHandler?.()
  }
  try {
    return await parse<T>(res)
  } catch (error) {
    if (error instanceof ApiError && error.status === 403 && error.code === 'password_change_required') passwordChangeRequiredHandler?.()
    throw error
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T
  const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null
  if (!res.ok) {
    const error = body?.error
    throw new ApiError(res.status, error?.code ?? 'http_error', error?.message ?? `Error ${res.status}`, error?.details)
  }
  return body as T
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: (path: string) => request<void>(path, { method: 'DELETE' }),
}
