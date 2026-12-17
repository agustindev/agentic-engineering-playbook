import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Workers Builds exposes WORKERS_CI and the build's branch: main is prod, the rest are previews (dev).
const appEnv = process.env.WORKERS_CI !== '1' ? 'local' : process.env.WORKERS_CI_BRANCH === 'main' ? 'prod' : 'dev'

// Backoffice URL per environment, for the page's link. PLACEHOLDER: <SUBDOMINIO> is the account's workers.dev
// subdomain (or the custom domain). VITE_BACKOFFICE_URL overrides it if set. Vite replaces it in the HTML
// (%VITE_BACKOFFICE_URL%).
const BACKOFFICE_URLS = {
  prod: 'https://starter-backoffice.<SUBDOMINIO>.workers.dev',
  dev: 'https://dev-starter-backoffice.<SUBDOMINIO>.workers.dev',
  local: 'http://localhost:5174',
}
process.env.VITE_BACKOFFICE_URL ??= BACKOFFICE_URLS[appEnv]

export default defineConfig({
  build: {
    rollupOptions: {
      // One entry per page: index.html and the 404 the Worker serves (not_found_handling: "404-page").
      input: { index: resolve(import.meta.dirname, 'index.html'), notFound: resolve(import.meta.dirname, '404.html') },
    },
  },
})
