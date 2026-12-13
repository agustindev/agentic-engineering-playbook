import { createRouter, createWebHistory } from 'vue-router'
import { authRoutes } from '@/features/auth'
import { tareasRoutes } from '@/features/tareas'
import { onPasswordChangeRequired, onSessionExpired } from '@/lib/api'
import { useAuth } from '@/lib/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Pantalla sin sesión (login; recuperar contraseña y registro, si el producto los suma). El resto exige sesión. */
    public?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', redirect: { name: 'tareas' } }, ...authRoutes, ...tareasRoutes],
})

/** Pantalla de cambio de contraseña, la única abierta mientras la cuenta tenga que cambiarla (guidelines, 5.7). */
const CAMBIAR_CONTRASENA = 'cambiar-contrasena'

// Guard global de sesión (guidelines, secciones 4.4 y 5.6): toda pantalla exige sesión salvo las `meta.public`.
// Sin sesión, al login con la ruta pedida para volver después (el login la valida con `safeRedirect`).
// Con sesión pero con el cambio de contraseña pendiente (5.7), solo deja ir a la pantalla de cambio, con la ruta
// pedida para volver cuando termine.
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const auth = useAuth()
  if (!(await auth.ensureSession())) return { name: 'login', query: { redirect: to.fullPath } }
  if (auth.mustChangePassword.value && to.name !== CAMBIAR_CONTRASENA) {
    return { name: CAMBIAR_CONTRASENA, query: { redirect: to.fullPath } }
  }
  return true
})

// Si la sesión se termina en medio del uso (401 aun después de renovar el JWT, lib/api.ts): al login, con la
// pantalla actual para volver.
onSessionExpired(() => {
  useAuth().forget()
  const actual = router.currentRoute.value
  if (!actual.meta.public) void router.push({ name: 'login', query: { redirect: actual.fullPath } })
})

// Si la API responde 403 `password_change_required` (la marca se prendió en medio del uso, lib/api.ts): a la
// pantalla de cambio, con la pantalla actual para volver.
onPasswordChangeRequired(() => {
  useAuth().requirePasswordChange()
  const actual = router.currentRoute.value
  if (!actual.meta.public && actual.name !== CAMBIAR_CONTRASENA) {
    void router.push({ name: CAMBIAR_CONTRASENA, query: { redirect: actual.fullPath } })
  }
})
