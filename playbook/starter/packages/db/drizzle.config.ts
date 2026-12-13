import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Local: lee packages/db/.env.local (lo escribe `neon env pull`). En CI no existe y la URL llega por secreto.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  // Solo el esquema de la app: neon_auth es de Neon Auth y no se migra desde acá.
  schemaFilter: ['public'],
  out: './migrations',
  // Siempre la URL directa, sin pooler: en CI la del rol app_owner; en local, la de la rama de .neon.
  dbCredentials: { url: process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL_UNPOOLED ?? '' },
  migrations: { table: '__drizzle_migrations', schema: 'drizzle' },
  strict: true,
})
