// API pública de @starter/auth-guard: la auth de todos los Workers del proyecto, una sola implementación
// (guidelines, secciones 5.3, 5.5 y 5.6). Cada Worker aporta solo su lista de rutas públicas.
export { sessionGuard, onlyWithSession, type PublicRoute } from './session.ts'
export { requireAuth, verifyAccessToken, neonAuthConfig, type NeonAuthConfig } from './jwt.ts'
export { requirePermission, getUserAccess, hasPermission, WILDCARD_PERMISSION } from './permissions.ts'
export type { AuthUser, UserAccess, AuthBindings, AuthVariables, AuthEnv } from './types.ts'
