/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL pública de apps/api (distinta en dev y prod; guidelines, sección 4.5). La fija vite.config.ts. */
  readonly VITE_API_URL: string
  /** `prod` (build de main), `dev` (preview de otra rama) o `local`. Lo fija vite.config.ts. */
  readonly VITE_APP_ENV: 'prod' | 'dev' | 'local'
  /** SHA del commit del build (release de Sentry); vacío en local. Lo fija vite.config.ts. */
  readonly VITE_RELEASE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
