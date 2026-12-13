<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/lib/api'
import { safeRedirect, useAuth } from '@/lib/auth'

// Cambio de contraseña (guidelines, sección 5.7). Mientras la cuenta tenga que cambiarla, el guard del router no
// deja ir a otra pantalla; al terminar, vuelve a la que se había pedido (`?redirect=`, validado con `safeRedirect`).
const MIN_LENGTH = 8

const { mustChangePassword, changePassword } = useAuth()
const route = useRoute()
const router = useRouter()

const currentPassword = ref('')
const newPassword = ref('')
const confirmation = ref('')
const error = ref<string | null>(null)
const sending = ref(false)

/** Lo que se puede revisar antes de llamar a la API. `null` si está todo bien. */
function validate(): string | null {
  if (newPassword.value.length < MIN_LENGTH) return `La contraseña nueva tiene que tener al menos ${MIN_LENGTH} caracteres`
  if (newPassword.value !== confirmation.value) return 'La confirmación no coincide con la contraseña nueva'
  if (newPassword.value === currentPassword.value) return 'La contraseña nueva tiene que ser distinta de la actual'
  return null
}

function messageFor(e: unknown): string {
  if (e instanceof ApiError && e.code === 'invalid_password') return 'La contraseña actual no es correcta'
  if (e instanceof ApiError && e.code === 'validation_error') {
    const [first] = Array.isArray(e.details) ? (e.details as { message?: string }[]) : []
    return first?.message ?? 'Revisá los datos'
  }
  return 'No se pudo cambiar la contraseña. Probá de nuevo.'
}

async function submit() {
  error.value = validate()
  if (error.value) return
  sending.value = true
  try {
    await changePassword(currentPassword.value, newPassword.value)
    await router.push(safeRedirect(route.query.redirect))
  } catch (e) {
    error.value = messageFor(e)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section class="flex justify-center">
    <form
      class="w-full max-w-sm space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      @submit.prevent="submit"
    >
      <h1 class="text-xl font-semibold">
        Cambiar la contraseña
      </h1>
      <p
        v-if="mustChangePassword"
        class="text-sm text-slate-600"
      >
        Antes de seguir, cambiá la contraseña inicial por una tuya.
      </p>
      <label class="block text-sm">
        Contraseña actual
        <input
          v-model="currentPassword"
          type="password"
          autocomplete="current-password"
          required
          class="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        >
      </label>
      <label class="block text-sm">
        Contraseña nueva
        <input
          v-model="newPassword"
          type="password"
          autocomplete="new-password"
          required
          :minlength="MIN_LENGTH"
          class="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        >
      </label>
      <label class="block text-sm">
        Repetí la contraseña nueva
        <input
          v-model="confirmation"
          type="password"
          autocomplete="new-password"
          required
          class="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        >
      </label>
      <p
        v-if="error"
        role="alert"
        class="text-sm text-red-700"
      >
        {{ error }}
      </p>
      <button
        type="submit"
        :disabled="sending"
        class="w-full rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50"
      >
        {{ sending ? 'Guardando…' : 'Cambiar la contraseña' }}
      </button>
    </form>
  </section>
</template>
