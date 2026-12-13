import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { TEST_AUTH_URL, TEST_BOOTSTRAP_ADMIN_ID } from './test/constants.ts'

// Tests en el runtime real de Workers (guidelines, sección 10). Las rutas que tocan la base corren
// contra TEST_DATABASE_URL, una rama efímera de Neon (`npm run test:db`); sin ella, esos tests se saltean.
const testDatabaseUrl = process.env.TEST_DATABASE_URL
// Hyperdrive local lee la conexión de esta variable (igual que `npm run dev:api`). Sin base de test,
// un destino que no responde: esos tests se saltean y nada se conecta.
process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = testDatabaseUrl ?? 'postgres://test:test@127.0.0.1:9/test'

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          NEON_AUTH_URL: TEST_AUTH_URL,
          APP_ENV: 'test',
          CORS_ORIGINS: 'http://localhost:5173',
          AUTH_ALLOW_SIGN_UP: 'false',
          BOOTSTRAP_ADMIN_USER_IDS: TEST_BOOTSTRAP_ADMIN_ID,
          HAS_TEST_DB: testDatabaseUrl ? 'true' : 'false',
          // Los tests no mandan eventos a Sentry.
          SENTRY_DSN: '',
        },
        // /health prueba site y backoffice por service binding: en los tests responden 200.
        // Los tests de caída los reemplazan con `options.env` (test/app.test.ts).
        serviceBindings: {
          SITE: () => new Response('ok'),
          BACKOFFICE: () => new Response('ok'),
        },
      },
    }),
  ],
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    // Los tests de base comparten la rama: un archivo a la vez.
    fileParallelism: false,
    // Contra Neon, cada request abre su conexión desde la máquina: los tests de base tardan más.
    testTimeout: testDatabaseUrl ? 30_000 : 5_000,
    hookTimeout: testDatabaseUrl ? 30_000 : 10_000,
  },
})
