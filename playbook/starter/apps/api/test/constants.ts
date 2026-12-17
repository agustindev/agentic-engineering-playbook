/** Neon Auth URL for the tests: never actually called, `fetch` is mocked. */
export const TEST_AUTH_URL = 'https://auth.test.local/neondb/auth'
export const TEST_AUTH_ORIGIN = 'https://auth.test.local'
/**
 * Test admin: a user with the `admin` system role assigned in the test database (`grantAdmin` in
 * helpers.ts), like the one the default admin migration leaves in each environment (guidelines, section 5.7).
 */
export const TEST_ADMIN_ID = 'test-admin'
