import { computed, ref } from 'vue'
import { ApiError, clearAccessToken, refreshAccessToken, request } from '@/lib/api'

/** Lo que devuelve `GET /v1/auth/me`. */
export type Me = {
  user: { id: string; email: string | null; name: string | null }
  roles: string[]
  permissions: string[]
  /** `true` si la cuenta tiene que cambiar la contraseña antes de seguir (guidelines, sección 5.7). */
  mustChangePassword: boolean
}

const me = ref<Me | null>(null)
let loaded = false

/** Carga la sesión una vez (cookie → JWT → /me). `true` si hay usuario. */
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

/** Inicia sesión contra Neon Auth (a través de la API) y carga el usuario. */
async function signIn(email: string, password: string) {
  await request('/v1/auth/sign-in/email', { method: 'POST', body: { email, password }, auth: false })
  loaded = false
  if (!(await ensureSession())) throw new ApiError(401, 'unauthorized', 'No se pudo abrir la sesión')
}

/** Cierra la sesión: revoca la cookie y olvida el JWT. */
async function signOut() {
  await request('/v1/auth/sign-out', { method: 'POST', auth: false }).catch(() => undefined)
  clearAccessToken()
  me.value = null
  loaded = true
}

/** Olvida el usuario cargado (la sesión se terminó): la próxima pantalla vuelve a pedir la sesión. */
function forget() {
  me.value = null
  loaded = false
}

/**
 * Cambia la contraseña (la API cierra las otras sesiones de la cuenta y apaga el cambio obligatorio) y vuelve a
 * cargar el usuario, así el guard del router deja seguir.
 */
async function changePassword(currentPassword: string, newPassword: string) {
  await request('/v1/auth/password/change', { method: 'POST', body: { currentPassword, newPassword } })
  loaded = false
  await ensureSession()
}

/** La API respondió 403 `password_change_required`: lo anota para que el guard lleve a la pantalla de cambio. */
function requirePasswordChange() {
  if (me.value) me.value = { ...me.value, mustChangePassword: true }
}

/** Sesión del usuario del backoffice (guidelines, sección 4.4). */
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
 * A dónde volver después del login (`?redirect=`): solo un path de esta app. Una URL completa, `//otro.sitio` o
 * `/\otro.sitio` serían un redirect abierto (guidelines, sección 5.6, requisito 8): en esos casos, al inicio.
 */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  const origin = window.location.origin
  const url = new URL(value, origin)
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : '/'
}
