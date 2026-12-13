// Tipos del recurso tareas, como los devuelve la API (GET /v1/openapi.json, esquema `Tarea`).
// Cuando el producto sume packages/shared (guidelines, sección 4.4), estos tipos se importan de ahí.

export const ESTADOS = ['pendiente', 'en_curso', 'hecha'] as const
export type EstadoTarea = (typeof ESTADOS)[number]

export type Tarea = {
  id: string
  titulo: string
  estado: EstadoTarea
  ownerId: string
  createdAt: string
  updatedAt: string
}

export type Page<T> = { data: T[]; nextCursor: string | null }

export const ETIQUETA_ESTADO: Record<EstadoTarea, string> = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  hecha: 'Hecha',
}
