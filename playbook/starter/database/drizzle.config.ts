import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Locally: reads database/.env.local (written by `neon env pull`). In CI it doesn't exist and the URL comes from a secret.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  // Only the app's schema: neon_auth belongs to Neon Auth and isn't migrated from here.
  schemaFilter: ['public'],
  out: './migrations',
  // Always the direct URL, no pooler: in CI the app_owner role's; locally, the .neon branch's.
  dbCredentials: { url: process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL_UNPOOLED ?? '' },
  migrations: { table: '__drizzle_migrations', schema: 'drizzle' },
  strict: true,
})
