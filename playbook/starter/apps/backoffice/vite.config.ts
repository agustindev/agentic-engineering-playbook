import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Workers Builds expone WORKERS_CI, la rama y el commit del build: main es prod, el resto son previews (dev).
// Afuera de Workers Builds (local, tests, CI de GitHub) el entorno es `local` y Sentry no se inicializa.
const appEnv = process.env.WORKERS_CI !== '1' ? 'local' : process.env.WORKERS_CI_BRANCH === 'main' ? 'prod' : 'dev'

// URL pública de apps/api por entorno (guidelines, sección 4.5). PLACEHOLDER: <SUBDOMINIO> es el subdominio
// workers.dev de la cuenta (o el dominio propio, cuando lo haya). VITE_API_URL la pisa si está definida.
const API_URLS = {
  prod: 'https://starter-api.<SUBDOMINIO>.workers.dev',
  dev: 'https://dev-starter-api.<SUBDOMINIO>.workers.dev',
  local: 'http://localhost:8787',
} as const

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  define: {
    'import.meta.env.VITE_APP_ENV': JSON.stringify(appEnv),
    'import.meta.env.VITE_RELEASE': JSON.stringify(process.env.WORKERS_CI_COMMIT_SHA ?? ''),
    'import.meta.env.VITE_API_URL': JSON.stringify(process.env.VITE_API_URL ?? API_URLS[appEnv]),
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5174 },
  test: { environment: 'jsdom' },
})
