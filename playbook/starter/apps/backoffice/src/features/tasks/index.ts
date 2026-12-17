import type { RouteRecordRaw } from 'vue-router'

/** Routes of the tasks feature; each page loads separately (per-route lazy loading). The path is the visible URL. */
export const tasksRoutes: RouteRecordRaw[] = [
  {
    path: '/tareas',
    name: 'tasks',
    component: () => import('./pages/TasksPage.vue'),
  },
]
