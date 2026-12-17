import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/lib/api'
import type { Page, Task, TaskStatus } from '../types'

const KEY = ['tasks'] as const

/** The user's tasks (first page). Server state lives in TanStack Query (guidelines, section 4.3). */
export const useTasks = () => useQuery({ queryKey: KEY, queryFn: () => api.get<Page<Task>>('/v1/tasks?limit=100') })

/** Creates a task and refreshes the list. */
export function useCreateTask() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (title: string) => api.post<Task>('/v1/tasks', { title }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  })
}

/** Changes a task's status and refreshes the list. */
export function useChangeStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) => api.patch<Task>(`/v1/tasks/${id}`, { status }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  })
}
