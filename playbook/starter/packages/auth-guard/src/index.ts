// Public API of @starter/auth-guard: auth for every Worker in the project, a single implementation
// (guidelines, sections 5.3, 5.5, 5.6 and 5.7). Each Worker only supplies its route lists: the public ones
// and the ones an account that must change its password can use.
export { sessionGuard, onlyWithSession, type PublicRoute, type ExactRoute } from './session.ts'
export { passwordChangeGuard, mustChangePassword } from './password-change.ts'
export { requireAuth, verifyAccessToken, neonAuthConfig, type NeonAuthConfig } from './jwt.ts'
export { requirePermission, getUserAccess, hasPermission, WILDCARD_PERMISSION } from './permissions.ts'
export type { AuthUser, UserAccess, AuthBindings, AuthVariables, AuthEnv } from './types.ts'
