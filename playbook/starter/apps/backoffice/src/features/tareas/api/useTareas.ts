import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/lib/api'
import type { EstadoTarea, Page, Tarea } from '../types'

const KEY = ['tareas'] as const

/** Tareas del usuario (primera página). El estado del servidor vive en TanStack Query (guidelines, sección 4.3). */
export const useTareas = () => useQuery({ queryKey: KEY, queryFn: () => api.get<Page<Tarea>>('/v1/tareas?limit=100') })

/** Crea una tarea y refresca la lista. */
export function useCrearTarea() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (titulo: string) => api.post<Tarea>('/v1/tareas', { titulo }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  })
}

/** Cambia el estado de una tarea y refresca la lista. */
export function useCambiarEstado() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, estado }: { id: string; estado: EstadoTarea }) => api.patch<Tarea>(`/v1/tareas/${id}`, { estado }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  })
}
