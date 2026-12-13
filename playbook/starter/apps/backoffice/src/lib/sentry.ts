import * as Sentry from '@sentry/vue'
import type { App } from 'vue'
import type { Router } from 'vue-router'

/**
 * DSN del proyecto `backoffice` de Sentry. Es pública: solo sirve para mandar eventos, no es un secreto.
 * PLACEHOLDER: se completa en el paso de Sentry del arranque. Vacía, Sentry no se inicializa.
 */
const DSN: string = ''

/**
 * Sentry en el backoffice (guidelines, sección 11.1). Solo en los builds de Workers Builds (`prod` en main,
 * `dev` en `develop` y en las previews de los PRs); en local y en los tests no se inicializa.
 * Sin datos personales: el texto y los inputs del replay van enmascarados.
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
