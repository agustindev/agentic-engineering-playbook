/**
 * Cliente único de la API (guidelines, sección 4.4). Agrega `Authorization: Bearer <JWT>`, pide un JWT nuevo
 * cuando vence y traduce los errores al formato estándar `{ error: { code, message, details? } }`.
 * Si la sesión se terminó (401 aun después de renovar el JWT), avisa con `onSessionExpired` (guidelines, 5.6).
 * Si la cuenta tiene que cambiar la contraseña (403 `password_change_required`), avisa con `onPasswordChangeRequired` (5.7).
 *
 * El JWT de acceso (15 min) vive solo en memoria, nunca en localStorage. La sesión larga es la cookie HttpOnly
 * que deja `POST /v1/auth/sign-in/email` en el dominio de la API; con ella, `GET /v1/auth/token` da un JWT nuevo.
 */

const API_URL = import.meta.env.VITE_API_URL

/** Error de la API con el código del formato estándar. */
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

/** Pide un JWT nuevo con la cookie de sesión. `null` si no hay sesión. */
export async function refreshAccessToken(): Promise<string | null> {
  const res = await fetch(`${API_URL}/v1/auth/token`, { credentials: 'include' })
  const body = res.ok ? ((await res.json().catch(() => null)) as { token?: string } | null) : null
  accessToken = body?.token ?? null
  return accessToken
}

/** Olvida el JWT en memoria (al cerrar sesión). */
export function clearAccessToken() {
  accessToken = null
}

let sessionExpiredHandler: (() => void) | null = null

/**
 * Qué hacer cuando la sesión se terminó: la API respondió 401 y no se pudo renovar el JWT con la cookie
 * (guidelines, sección 5.6, requisito 8). Lo registra el router: lleva al login con la pantalla de vuelta.
 */
export function onSessionExpired(handler: () => void) {
  sessionExpiredHandler = handler
}

let passwordChangeRequiredHandler: (() => void) | null = null

/**
 * Qué hacer cuando la API responde 403 `password_change_required`: la cuenta tiene que cambiar la contraseña
 * antes de seguir (guidelines, sección 5.7). Lo registra el router: lleva a la pantalla de cambio.
 */
export function onPasswordChangeRequired(handler: () => void) {
  passwordChangeRequiredHandler = handler
}

type RequestOptions = {
  method?: string
  body?: unknown
  auth?: boolean
  /** `false` para no avisar que la sesión se terminó (lo usa el guard del router, que ya manda al login). */
  notifyExpired?: boolean
}

/**
 * Llama a la API. Con `auth` (por defecto) manda el JWT y, si la API responde 401, pide uno nuevo y reintenta una vez.
 * Si igual responde 401, la sesión se terminó: olvida el JWT y avisa a `onSessionExpired`.
 * Siempre manda las cookies (`credentials: 'include'`): las rutas de login las necesitan.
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
