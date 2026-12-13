import * as Sentry from '@sentry/cloudflare'
import { app } from './app.ts'
import type { Bindings } from './lib/env.ts'

export type { Bindings as Env } from './lib/env.ts'

// Sentry en el Worker (guidelines, sección 11.1). Sin SENTRY_DSN (local y tests) el SDK no manda nada.
// Los errores no manejados los captura `handleError` (lib/errors.ts), porque Hono los atrapa antes.
export default Sentry.withSentry<Bindings>(
  (env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,
    // Id de la versión del Worker: cada deploy y cada preview es un release distinto.
    release: env.CF_VERSION_METADATA?.id,
    tracesSampleRate: env.APP_ENV === 'prod' ? 0.1 : 1.0,
    sendDefaultPii: false,
  }),
  app,
)
