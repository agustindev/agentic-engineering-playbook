import { createRouter, createWebHistory } from 'vue-router'
import { authRoutes } from '@/features/auth'
import { tareasRoutes } from '@/features/tareas'
import { useAuth } from '@/lib/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Pantalla sin sesión (login). El resto exige sesión. */
    public?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', redirect: { name: 'tareas' } }, ...authRoutes, ...tareasRoutes],
})

// Guard de sesión (guidelines, sección 4.4): sin sesión, al login con la ruta pedida para volver después.
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  if (await useAuth().ensureSession()) return true
  return { name: 'login', query: { redirect: to.fullPath } }
})
