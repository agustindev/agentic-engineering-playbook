/** URL de Neon Auth de los tests: nunca se llama de verdad, `fetch` está mockeado. */
export const TEST_AUTH_URL = 'https://auth.test.local/neondb/auth'
export const TEST_AUTH_ORIGIN = 'https://auth.test.local'
/**
 * Admin de los tests: un usuario con el rol de sistema `admin` asignado en la base de test (`grantAdmin` de
 * helpers.ts), como el que deja la migración del admin por defecto en cada entorno (guidelines, sección 5.7).
 */
export const TEST_ADMIN_ID = 'test-admin'
