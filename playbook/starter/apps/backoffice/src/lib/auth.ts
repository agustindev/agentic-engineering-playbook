import { computed, ref } from 'vue'
import { ApiError, clearAccessToken, refreshAccessToken, request } from '@/lib/api'

/** What `GET /v1/auth/me` returns. */
export type Me = {
  user: { id: string; email: string | null; name: string | null }
  roles: string[]
  permissions: string[]
  /** `true` if the account must change its password before going on (guidelines, section 5.7). */
  mustChangePassword: boolean
}

const me = ref<Me | null>(null)
let loaded = false

/** Loads the session once (cookie → JWT → /me). `true` if there's a user. */
async function ensureSession(): Promise<boolean> {
  if (loaded) return me.value !== null
  loaded = true
  try {
    if (await refreshAccessToken()) me.value = await request<Me>('/v1/auth/me', { notifyExpired: false })
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    me.value = null
  }
  return me.value !== null
}

/** Signs in against Neon Auth (through the API) and loads the user. */
async function signIn(email: string, password: string) {
  await request('/v1/auth/sign-in/email', { method: 'POST', body: { email, password }, auth: false })
  loaded = false
  if (!(await ensureSession())) throw new ApiError(401, 'unauthorized', 'No se pudo abrir la sesión')
}

/** Signs out: revokes the cookie and forgets the JWT. */
async function signOut() {
  await request('/v1/auth/sign-out', { method: 'POST', auth: false }).catch(() => undefined)
  clearAccessToken()
  me.value = null
  loaded = true
}

/** Forgets the loaded user (the session ended): the next screen requests the session again. */
function forget() {
  me.value = null
  loaded = false
}

/**
 * Changes the password (the API closes the account's other sessions and clears the mandatory change) and reloads
 * the user, so the router guard lets navigation continue.
 */
async function changePassword(currentPassword: string, newPassword: string) {
  await request('/v1/auth/password/change', { method: 'POST', body: { currentPassword, newPassword } })
  loaded = false
  await ensureSession()
}

/** The API responded 403 `password_change_required`: records it so the guard goes to the change screen. */
function requirePasswordChange() {
  if (me.value) me.value = { ...me.value, mustChangePassword: true }
}

/** The backoffice user's session (guidelines, section 4.4). */
export function useAuth() {
  return {
    me: computed(() => me.value),
    can: (permission: string) => me.value?.permissions.some((p) => p === '*' || p === permission) ?? false,
    mustChangePassword: computed(() => me.value?.mustChangePassword ?? false),
    ensureSession,
    signIn,
    signOut,
    forget,
    changePassword,
    requirePasswordChange,
  }
}

/**
 * Where to go back after login (`?redirect=`): only a path of this app. A full URL, `//other.site` or
 * `/\other.site` would be an open redirect (guidelines, section 5.6, requirement 8): in those cases, home.
 */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  const origin = window.location.origin
  const url = new URL(value, origin)
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : '/'
}
