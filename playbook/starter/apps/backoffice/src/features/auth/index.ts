import type { RouteRecordRaw } from 'vue-router'

/** Rutas de la feature auth. Públicas: no piden sesión. */
export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('./pages/LoginPage.vue'),
    meta: { public: true },
  },
]
