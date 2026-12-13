<script setup lang="ts">
import { ESTADOS, ETIQUETA_ESTADO, type EstadoTarea, type Tarea } from '../types'

// Componente de presentación: recibe las tareas y emite cambios, no llama a la API.
defineProps<{ tareas: Tarea[] }>()
const emit = defineEmits<{ cambiarEstado: [id: string, estado: EstadoTarea] }>()

function onChange(id: string, event: Event) {
  emit('cambiarEstado', id, (event.target as HTMLSelectElement).value as EstadoTarea)
}
</script>

<template>
  <p
    v-if="tareas.length === 0"
    class="text-slate-500"
  >
    Todavía no hay tareas.
  </p>
  <ul
    v-else
    class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white"
  >
    <li
      v-for="tarea in tareas"
      :key="tarea.id"
      class="flex items-center justify-between gap-4 px-4 py-3"
    >
      <span :class="{ 'text-slate-400 line-through': tarea.estado === 'hecha' }">{{ tarea.titulo }}</span>
      <select
        :value="tarea.estado"
        :aria-label="`Estado de ${tarea.titulo}`"
        class="rounded border border-slate-300 px-2 py-1 text-sm"
        @change="onChange(tarea.id, $event)"
      >
        <option
          v-for="estado in ESTADOS"
          :key="estado"
          :value="estado"
        >
          {{ ETIQUETA_ESTADO[estado] }}
        </option>
      </select>
    </li>
  </ul>
</template>
