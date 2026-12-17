import { createRouter, createWebHistory } from 'vue-router'
import { authRoutes } from '@/features/auth'
import { tasksRoutes } from '@/features/tasks'
import { onPasswordChangeRequired, onSessionExpired } from '@/lib/api'
import { useAuth } from '@/lib/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Screen without a session (login; password recovery and sign-up, if the product adds them). The rest require a session. */
    public?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', redirect: { name: 'tasks' } }, ...authRoutes, ...tasksRoutes],
})

/** Password change screen, the only one open while the account must change its password (guidelines, 5.7). */
const CHANGE_PASSWORD = 'change-password'

// Global session guard (guidelines, sections 4.4 and 5.6): every screen requires a session except `meta.public` ones.
// Without a session, to the login with the requested route to come back later (the login validates it with `safeRedirect`).
// With a session but a pending password change (5.7), it only allows the change screen, with the requested route
// to come back when done.
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const auth = useAuth()
  if (!(await auth.ensureSession())) return { name: 'login', query: { redirect: to.fullPath } }
  if (auth.mustChangePassword.value && to.name !== CHANGE_PASSWORD) {
    return { name: CHANGE_PASSWORD, query: { redirect: to.fullPath } }
  }
  return true
})

// If the session ends mid-use (401 even after renewing the JWT, lib/api.ts): to the login, with the
// current screen to come back to.
onSessionExpired(() => {
  useAuth().forget()
  const current = router.currentRoute.value
  if (!current.meta.public) void router.push({ name: 'login', query: { redirect: current.fullPath } })
})

// If the API responds 403 `password_change_required` (the flag was set mid-use, lib/api.ts): to the
// change screen, with the current screen to come back to.
onPasswordChangeRequired(() => {
  useAuth().requirePasswordChange()
  const current = router.currentRoute.value
  if (!current.meta.public && current.name !== CHANGE_PASSWORD) {
    void router.push({ name: CHANGE_PASSWORD, query: { redirect: current.fullPath } })
  }
})
