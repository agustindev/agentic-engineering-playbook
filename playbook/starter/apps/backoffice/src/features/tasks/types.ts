// Types of the tasks resource, as the API returns them (GET /v1/openapi.json, `Task` schema).
// When the product adds packages/shared (guidelines, section 4.4), these types are imported from there.

/** Stored status values (fixed by the database migrations). */
export const TASK_STATUSES = ['pendiente', 'en_curso', 'hecha'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export type Task = {
  id: string
  title: string
  status: TaskStatus
  ownerId: string
  createdAt: string
  updatedAt: string
}

export type Page<T> = { data: T[]; nextCursor: string | null }

/** Status labels shown in the UI. */
export const STATUS_LABELS: Record<TaskStatus, string> = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  hecha: 'Hecha',
}
