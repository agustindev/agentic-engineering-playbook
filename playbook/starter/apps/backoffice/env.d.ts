/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public URL of apps/api (different in dev and prod; guidelines, section 4.5). Set by vite.config.ts. */
  readonly VITE_API_URL: string
  /** `prod` (main build), `dev` (preview of another branch) or `local`. Set by vite.config.ts. */
  readonly VITE_APP_ENV: 'prod' | 'dev' | 'local'
  /** Commit SHA of the build (Sentry release); empty locally. Set by vite.config.ts. */
  readonly VITE_RELEASE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
