// API pública de @starter/auth-guard: la auth de todos los Workers del proyecto, una sola implementación
// (guidelines, secciones 5.3, 5.5, 5.6 y 5.7). Cada Worker aporta solo sus listas de rutas: las públicas
// y las que puede usar una cuenta que tiene que cambiar la contraseña.
export { sessionGuard, onlyWithSession, type PublicRoute, type ExactRoute } from './session.ts'
export { passwordChangeGuard, mustChangePassword } from './password-change.ts'
export { requireAuth, verifyAccessToken, neonAuthConfig, type NeonAuthConfig } from './jwt.ts'
export { requirePermission, getUserAccess, hasPermission, WILDCARD_PERMISSION } from './permissions.ts'
export type { AuthUser, UserAccess, AuthBindings, AuthVariables, AuthEnv } from './types.ts'
