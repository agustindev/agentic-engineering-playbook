import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Workers Builds exposes WORKERS_CI, the build's branch and commit: main is prod, the rest are previews (dev).
// Outside Workers Builds (local, tests, GitHub CI) the environment is `local` and Sentry isn't initialized.
const appEnv = process.env.WORKERS_CI !== '1' ? 'local' : process.env.WORKERS_CI_BRANCH === 'main' ? 'prod' : 'dev'

// Public URL of apps/api per environment (guidelines, section 4.5). PLACEHOLDER: <SUBDOMINIO> is the account's
// workers.dev subdomain (or the custom domain, once there is one). VITE_API_URL overrides it if set.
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
