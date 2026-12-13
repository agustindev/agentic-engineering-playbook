// Corre en Node antes de los tests: aplica las migraciones de packages/db a la base de test.
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) {
    console.warn('\n⚠ Sin TEST_DATABASE_URL: se saltean los tests que usan la base. Para correrlos: npm run test:db\n')
    return
  }
  if (/production/i.test(process.env.TEST_DATABASE_BRANCH ?? '')) {
    throw new Error('Los tests nunca corren contra la rama production.')
  }
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const migrationsFolder = fileURLToPath(new URL('../../../packages/db/migrations', import.meta.url).href)
    await migrate(drizzle({ client }), { migrationsFolder, migrationsTable: '__drizzle_migrations', migrationsSchema: 'drizzle' })
  } finally {
    await client.end()
  }
}
