import type { RouteRecordRaw } from 'vue-router'

/** Rutas de la feature auth. El login es público; cambiar la contraseña pide sesión. */
export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('./pages/LoginPage.vue'),
    meta: { public: true },
  },
  {
    // Adonde lleva el guard del router mientras la cuenta tenga que cambiar la contraseña (guidelines, sección 5.7).
    path: '/cambiar-contrasena',
    name: 'cambiar-contrasena',
    component: () => import('./pages/ChangePasswordPage.vue'),
  },
]
