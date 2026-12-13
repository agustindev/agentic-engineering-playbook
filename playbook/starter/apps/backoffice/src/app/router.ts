import { createRouter, createWebHistory } from 'vue-router'
import { authRoutes } from '@/features/auth'
import { tareasRoutes } from '@/features/tareas'
import { onSessionExpired } from '@/lib/api'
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

// Guard global de sesión (guidelines, secciones 4.4 y 5.6): toda pantalla exige sesión salvo las `meta.public`.
// Sin sesión, al login con la ruta pedida para volver después (el login la valida con `safeRedirect`).
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  if (await useAuth().ensureSession()) return true
  return { name: 'login', query: { redirect: to.fullPath } }
})

// Si la sesión se termina en medio del uso (401 aun después de renovar el JWT, lib/api.ts): al login, con la
// pantalla actual para volver.
onSessionExpired(() => {
  useAuth().forget()
  const actual = router.currentRoute.value
  if (!actual.meta.public) void router.push({ name: 'login', query: { redirect: actual.fullPath } })
})
