import type { Bindings } from '../src/lib/env.ts'

declare global {
  namespace Cloudflare {
    interface Env extends Bindings {
      /** `"true"` if there's a test database (TEST_DATABASE_URL). */
      HAS_TEST_DB: string
    }
  }
}
