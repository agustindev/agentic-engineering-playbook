// Database connection for local tools that run on Node: the API's `wrangler dev` and scripts.
// `neon env pull` writes the variables to database/.env.local (next to .neon, outside git).
// Never used in the Workers: there the connection comes from Hyperdrive (env.HYPERDRIVE.connectionString).
import { existsSync } from 'node:fs'

const envLocal = new URL('../.env.local', import.meta.url) // database/.env.local

/** Loads database/.env.local into process.env without overwriting variables already set. */
export function loadLocalEnv() {
  if (existsSync(envLocal)) process.loadEnvFile(envLocal)
}

/** Direct connection (no -pooler): local Hyperdrive for `wrangler dev`, and scripts. */
export function directUrl() {
  loadLocalEnv()
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
  if (!url) {
    throw new Error('Falta DATABASE_URL_UNPOOLED: corré `npm run db:env` en la raíz (neon env pull en database).')
  }
  return url
}
