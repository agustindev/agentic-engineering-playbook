import type { RouteRecordRaw } from 'vue-router'

/** Rutas de la feature tareas; cada página se carga por separado (lazy loading por ruta). */
export const tareasRoutes: RouteRecordRaw[] = [
  {
    path: '/tareas',
    name: 'tareas',
    component: () => import('./pages/TareasPage.vue'),
  },
]
