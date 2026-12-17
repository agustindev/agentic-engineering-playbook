<script setup lang="ts">
import { ref } from 'vue'
import TasksList from '../components/TasksList.vue'
import { useChangeStatus, useCreateTask, useTasks } from '../api/useTasks'
import type { TaskStatus } from '../types'

// Container: fetches the data and passes it to the list (guidelines, section 4.3).
const { data, isPending, isError, error } = useTasks()
const createTask = useCreateTask()
const changeStatus = useChangeStatus()
const title = ref('')

async function add() {
  const value = title.value.trim()
  if (!value) return
  await createTask.mutateAsync(value)
  title.value = ''
}

function onChangeStatus(id: string, status: TaskStatus) {
  changeStatus.mutate({ id, status })
}
</script>

<template>
  <section class="space-y-6">
    <h1 class="text-2xl font-semibold">
      Tareas
    </h1>

    <form
      class="flex gap-2"
      @submit.prevent="add"
    >
      <input
        v-model="title"
        type="text"
        maxlength="200"
        placeholder="Nueva tarea"
        aria-label="Título de la nueva tarea"
        class="flex-1 rounded border border-slate-300 px-3 py-2"
      >
      <button
        type="submit"
        :disabled="createTask.isPending.value"
        class="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50"
      >
        Agregar
      </button>
    </form>

    <p
      v-if="isPending"
      class="text-slate-500"
    >
      Cargando…
    </p>
    <p
      v-else-if="isError"
      role="alert"
      class="text-red-700"
    >
      No se pudieron cargar las tareas: {{ error?.message }}
    </p>
    <TasksList
      v-else
      :tasks="data?.data ?? []"
      @change-status="onChangeStatus"
    />
  </section>
</template>
