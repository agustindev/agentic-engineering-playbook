<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuth } from '@/lib/auth'

const { me, signOut } = useAuth()
const router = useRouter()

async function logout() {
  await signOut()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <span class="font-semibold">Backoffice</span>
        <div class="flex items-center gap-4 text-sm text-slate-600">
          <span v-if="me">{{ me.user.email ?? me.user.id }}</span>
          <button
            type="button"
            class="rounded border border-slate-300 px-3 py-1 hover:bg-slate-100"
            @click="logout"
          >
            Salir
          </button>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-6 py-8">
      <slot />
    </main>
  </div>
</template>
