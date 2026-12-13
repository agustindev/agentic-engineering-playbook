<script setup lang="ts">
import { ref } from 'vue'
import TareasList from '../components/TareasList.vue'
import { useCambiarEstado, useCrearTarea, useTareas } from '../api/useTareas'
import type { EstadoTarea } from '../types'

// Contenedor: trae los datos y se los pasa a la lista (guidelines, sección 4.3).
const { data, isPending, isError, error } = useTareas()
const crear = useCrearTarea()
const cambiarEstado = useCambiarEstado()
const titulo = ref('')

async function agregar() {
  const valor = titulo.value.trim()
  if (!valor) return
  await crear.mutateAsync(valor)
  titulo.value = ''
}

function onCambiarEstado(id: string, estado: EstadoTarea) {
  cambiarEstado.mutate({ id, estado })
}
</script>

<template>
  <section class="space-y-6">
    <h1 class="text-2xl font-semibold">
      Tareas
    </h1>

    <form
      class="flex gap-2"
      @submit.prevent="agregar"
    >
      <input
        v-model="titulo"
        type="text"
        maxlength="200"
        placeholder="Nueva tarea"
        aria-label="Título de la nueva tarea"
        class="flex-1 rounded border border-slate-300 px-3 py-2"
      >
      <button
        type="submit"
        :disabled="crear.isPending.value"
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
    <TareasList
      v-else
      :tareas="data?.data ?? []"
      @cambiar-estado="onCambiarEstado"
    />
  </section>
</template>
