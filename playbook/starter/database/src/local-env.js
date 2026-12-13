// Conexión a la base para herramientas locales que corren en Node: el `wrangler dev` de la API y scripts.
// Las variables las deja `neon env pull` en database/.env.local (al lado de .neon, fuera de git).
// Nunca se usa en los Workers: ahí la conexión viene de Hyperdrive (env.HYPERDRIVE.connectionString).
import { existsSync } from 'node:fs'

const envLocal = new URL('../.env.local', import.meta.url) // database/.env.local

/** Carga database/.env.local en process.env sin pisar variables ya definidas. */
export function cargarEnvLocal() {
  if (existsSync(envLocal)) process.loadEnvFile(envLocal)
}

/** Conexión directa (sin -pooler): Hyperdrive local de `wrangler dev` y scripts. */
export function urlDirecta() {
  cargarEnvLocal()
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
  if (!url) {
    throw new Error('Falta DATABASE_URL_UNPOOLED: corré `npm run db:env` en la raíz (neon env pull en database).')
  }
  return url
}
