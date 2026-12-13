<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/lib/api'
import { useAuth } from '@/lib/auth'

const { signIn } = useAuth()
const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const error = ref<string | null>(null)
const sending = ref(false)

async function submit() {
  error.value = null
  sending.value = true
  try {
    await signIn(email.value, password.value)
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : '/'
    await router.push(redirect)
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 401 ? 'Email o contraseña incorrectos' : 'No se pudo iniciar sesión. Probá de nuevo.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-slate-50 px-6">
    <form
      class="w-full max-w-sm space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      @submit.prevent="submit"
    >
      <h1 class="text-xl font-semibold">
        Ingresar
      </h1>
      <label class="block text-sm">
        Email
        <input
          v-model="email"
          type="email"
          autocomplete="username"
          required
          class="mt-1 w-full rounded border border-slate-300 px-3 py-2"
        >
      </label>
      <label class="block text-sm">
        Contraseña
        <input
          v-model="password"
          type="password"
          autocomplete="current-password"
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
        {{ sending ? 'Ingresando…' : 'Ingresar' }}
      </button>
    </form>
  </main>
</template>
