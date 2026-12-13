import { computed, ref } from 'vue'
import { ApiError, clearAccessToken, refreshAccessToken, request } from '@/lib/api'

/** Lo que devuelve `GET /v1/auth/me`. */
export type Me = {
  user: { id: string; email: string | null; name: string | null }
  roles: string[]
  permissions: string[]
}

const me = ref<Me | null>(null)
let loaded = false

/** Carga la sesión una vez (cookie → JWT → /me). `true` si hay usuario. */
async function ensureSession(): Promise<boolean> {
  if (loaded) return me.value !== null
  loaded = true
  try {
    if (await refreshAccessToken()) me.value = await request<Me>('/v1/auth/me')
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

/** Sesión del usuario del backoffice (guidelines, sección 4.4). */
export function useAuth() {
  return {
    me: computed(() => me.value),
    can: (permission: string) => me.value?.permissions.some((p) => p === '*' || p === permission) ?? false,
    ensureSession,
    signIn,
    signOut,
  }
}
