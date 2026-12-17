import type { ExactRoute, PublicRoute } from '@starter/auth-guard'

// The only public parts of the API (guidelines, section 5.6): everything else under /v1 requires a session via
// `sessionGuard`, including a route that doesn't exist yet. Exact method + path, never a prefix or a wildcard, and each
// one with why it's public. Security reviews any route added here. `test/protected-routes.test.ts` checks that every
// route not on the list responds 401 without a token and that the list doesn't name routes that no longer exist.
//
// Outside this list, and outside /v1: `GET /health` (no sensitive data, guidelines 3.10). The CORS preflight
// (`OPTIONS`) is answered by the CORS middleware before the session guard.

export const PUBLIC_ROUTES = [
  // Session routes: they don't use the JWT, Neon Auth validates them with its cookie (table in section 5.6).
  'POST /v1/auth/sign-in/email', // login: creates the session and returns the cookie. Rate limited
  'POST /v1/auth/sign-up/email', // sign-up: 404 unless AUTH_ALLOW_SIGN_UP=true (in a backoffice, an admin creates accounts). Rate limited
  'POST /v1/auth/sign-out', // logout: revokes the cookie's session, even if the JWT already expired
  'GET /v1/auth/session', // current session according to the cookie
  'GET /v1/auth/token', // exchanges the cookie for the short-lived JWT: it's how the JWT is obtained
  'POST /v1/auth/password/forgot', // password recovery: whoever forgot it has no session. Rate limited
  'POST /v1/auth/password/reset', // same, with the token from the email. Rate limited

  // API contract (guidelines, section 12): describes the routes, exposes no data.
  'GET /v1/openapi.json',
  'GET /v1/docs', // browsable contract reference; responds 404 in prod (app.ts)
] as const satisfies readonly PublicRoute[]

// The only routes an account that must change its password can use (guidelines, section 5.7): the default admin
// and every account created with an initial password. On every other route with a session, `passwordChangeGuard`
// responds 403 `password_change_required` until it's changed. Exact method + path, like PUBLIC_ROUTES.
export const PASSWORD_CHANGE_ROUTES = [
  'GET /v1/auth/me', // the frontend sees `mustChangePassword` and goes to the change screen
  'POST /v1/auth/password/change', // the change itself, which clears the flag
  'POST /v1/auth/sign-out', // leave without changing it (already public: listed so the list states everything allowed)
] as const satisfies readonly ExactRoute[]
