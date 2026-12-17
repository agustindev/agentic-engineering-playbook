import * as Sentry from '@sentry/vue'
import type { App } from 'vue'
import type { Router } from 'vue-router'

/**
 * DSN of Sentry's `backoffice` project. It's public: it only allows sending events, it isn't a secret.
 * PLACEHOLDER: filled in during the Sentry step of the bootstrap. Empty, Sentry isn't initialized.
 */
const DSN: string = ''

/**
 * Sentry in the backoffice (guidelines, section 11.1). Only in Workers Builds builds (`prod` on main,
 * `dev` on `develop` and on PR previews); locally and in tests it isn't initialized.
 * No personal data: replay text and inputs are masked.
 */
export function initSentry(app: App, router: Router) {
  const environment = import.meta.env.VITE_APP_ENV
  if (!DSN || (environment !== 'prod' && environment !== 'dev')) return

  Sentry.init({
    app,
    dsn: DSN,
    environment,
    release: import.meta.env.VITE_RELEASE || undefined,
    integrations: [
      Sentry.browserTracingIntegration({ router }),
      Sentry.replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }),
    ],
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0.05,
    replaysOnErrorSampleRate: 1.0,
  })
}
