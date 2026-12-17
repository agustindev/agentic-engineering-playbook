import * as Sentry from '@sentry/cloudflare'
import { app } from './app.ts'
import type { Bindings } from './lib/env.ts'

export type { Bindings as Env } from './lib/env.ts'

// Sentry in the Worker (guidelines, section 11.1). Without SENTRY_DSN (local and tests) the SDK sends nothing.
// Unhandled errors are captured by `handleError` (lib/errors.ts), because Hono catches them first.
export default Sentry.withSentry<Bindings>(
  (env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,
    // Worker version id: each deploy and each preview is a separate release.
    release: env.CF_VERSION_METADATA?.id,
    tracesSampleRate: env.APP_ENV === 'prod' ? 0.1 : 1.0,
    sendDefaultPii: false,
  }),
  app,
)
