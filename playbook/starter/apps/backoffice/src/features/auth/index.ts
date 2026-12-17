import type { RouteRecordRaw } from 'vue-router'

/** Routes of the auth feature. Login is public; changing the password requires a session. */
export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('./pages/LoginPage.vue'),
    meta: { public: true },
  },
  {
    // Where the router guard sends the user while the account must change its password (guidelines, section 5.7).
    // The path is the URL people see, so it stays in the product's language.
    path: '/cambiar-contrasena',
    name: 'change-password',
    component: () => import('./pages/ChangePasswordPage.vue'),
  },
]
