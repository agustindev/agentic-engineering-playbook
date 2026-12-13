import type { Bindings } from '../src/lib/env.ts'

declare global {
  namespace Cloudflare {
    interface Env extends Bindings {
      /** `"true"` si hay base de test (TEST_DATABASE_URL). */
      HAS_TEST_DB: string
    }
  }
}
