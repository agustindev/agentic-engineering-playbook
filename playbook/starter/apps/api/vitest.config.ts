import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { TEST_AUTH_URL } from './test/constants.ts'

// Tests in the real Workers runtime (guidelines, section 10). Routes that touch the database run
// against TEST_DATABASE_URL, an ephemeral Neon branch (`npm run test:db`); without it, those tests are skipped.
const testDatabaseUrl = process.env.TEST_DATABASE_URL
// Local Hyperdrive reads the connection from this variable (same as `npm run dev:api`). Without a test database,
// a destination that doesn't respond: those tests are skipped and nothing connects.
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
          HAS_TEST_DB: testDatabaseUrl ? 'true' : 'false',
          // Tests don't send events to Sentry.
          SENTRY_DSN: '',
        },
        // /health probes site and backoffice via service binding: in tests they respond 200.
        // The outage tests replace them with `options.env` (test/app.test.ts).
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
    // Database tests share the branch: one file at a time.
    fileParallelism: false,
    // Against Neon, each request opens its connection from the local machine: database tests take longer.
    testTimeout: testDatabaseUrl ? 30_000 : 5_000,
    hookTimeout: testDatabaseUrl ? 30_000 : 10_000,
  },
})
