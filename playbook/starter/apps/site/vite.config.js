import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Workers Builds expone WORKERS_CI y la rama del build: main es prod, el resto son previews (dev).
const appEnv = process.env.WORKERS_CI !== '1' ? 'local' : process.env.WORKERS_CI_BRANCH === 'main' ? 'prod' : 'dev'

// URL del backoffice por entorno, para el link de la página. PLACEHOLDER: <SUBDOMINIO> es el subdominio workers.dev
// de la cuenta (o el dominio propio). VITE_BACKOFFICE_URL la pisa si está definida. Vite la reemplaza en el HTML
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
      // Una entrada por página: index.html y la 404 que sirve el Worker (not_found_handling: "404-page").
      input: { index: resolve(import.meta.dirname, 'index.html'), notFound: resolve(import.meta.dirname, '404.html') },
    },
  },
})
