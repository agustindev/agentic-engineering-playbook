<script setup lang="ts">
import { STATUS_LABELS, TASK_STATUSES, type Task, type TaskStatus } from '../types'

// Presentational component: receives the tasks and emits changes, doesn't call the API.
defineProps<{ tasks: Task[] }>()
const emit = defineEmits<{ changeStatus: [id: string, status: TaskStatus] }>()

function onChange(id: string, event: Event) {
  emit('changeStatus', id, (event.target as HTMLSelectElement).value as TaskStatus)
}
</script>

<template>
  <p
    v-if="tasks.length === 0"
    class="text-slate-500"
  >
    Todavía no hay tareas.
  </p>
  <ul
    v-else
    class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white"
  >
    <li
      v-for="task in tasks"
      :key="task.id"
      class="flex items-center justify-between gap-4 px-4 py-3"
    >
      <span :class="{ 'text-slate-400 line-through': task.status === 'hecha' }">{{ task.title }}</span>
      <select
        :value="task.status"
        :aria-label="`Estado de ${task.title}`"
        class="rounded border border-slate-300 px-2 py-1 text-sm"
        @change="onChange(task.id, $event)"
      >
        <option
          v-for="status in TASK_STATUSES"
          :key="status"
          :value="status"
        >
          {{ STATUS_LABELS[status] }}
        </option>
      </select>
    </li>
  </ul>
</template>
