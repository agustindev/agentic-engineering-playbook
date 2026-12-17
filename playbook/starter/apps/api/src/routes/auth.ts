import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi'
import { getUserAccess, mustChangePassword } from '@starter/auth-guard'
import { UserProfilesRepository } from '@starter/db'
import type { AppEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import { forwardToNeonAuth } from '../lib/neon-auth.ts'
import { bearerSecurity, createRouter, errors, json } from '../lib/openapi.ts'
import { authRateLimit } from '../lib/rate-limit.ts'

// Authentication controller: login, session and passwords against Neon Auth (managed Better Auth).
// The frontend only talks to the API: these routes forward to fixed Better Auth endpoints and return
// their response (session cookie included). The rest of the API uses the short-lived JWT: `Authorization: Bearer`.
//
// Flow (guidelines, section 5.2): sign-in → session cookie → GET /token → 15 min JWT → API with Bearer.
// Which routes are public isn't decided here: `src/public-routes.ts` says so (login, session, token and password
// recovery, with per-IP rate limiting on the ones that receive credentials). The rest (`/me`, change password) requires
// a JWT via `sessionGuard`, like any other API route (guidelines, section 5.6). With the initial password
// unchanged, `/me`, changing it and signing out are the only things that respond (`PASSWORD_CHANGE_ROUTES`, section 5.7).

const TAG = 'Auth'

// ── Schemas ────────────────────────────────────────────────────────────────

const email = z.email().max(254).openapi({ example: 'persona@ejemplo.com' })
const password = z.string().min(8).max(128)

const SignInBody = z.strictObject({ email, password: z.string().min(1).max(128), rememberMe: z.boolean().optional() }).openapi('SignInBody')

const SignUpBody = z.strictObject({ email, password, name: z.string().trim().min(1).max(120) }).openapi('SignUpBody')

const ForgotPasswordBody = z
  .strictObject({
    email,
    /** Frontend screen the email link leads to; must be among Neon Auth's trusted domains. */
    redirectTo: z.url().optional(),
  })
  .openapi('ForgotPasswordBody')

const ResetPasswordBody = z.strictObject({ token: z.string().min(1).max(512), newPassword: password }).openapi('ResetPasswordBody')

// Always closes the account's other sessions (guidelines, section 5.7, requirement 6): the client doesn't choose
// `revokeOtherSessions`, the controller sends it.
const ChangePasswordBody = z
  .strictObject({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    path: ['newPassword'],
    message: 'La contraseña nueva tiene que ser distinta de la actual',
  })
  .openapi('ChangePasswordBody')

const MeResponse = z
  .object({
    user: z.object({ id: z.string(), email: z.string().nullable(), name: z.string().nullable() }),
    roles: z.array(z.string()).openapi({ example: ['admin'] }),
    permissions: z.array(z.string()).openapi({ example: ['*'] }),
    mustChangePassword: z.boolean().openapi({
      description: 'Si es `true`, la cuenta tiene que cambiar la contraseña: el resto de la API responde 403 `password_change_required`.',
    }),
  })
  .openapi('Me')

// ── Routes ─────────────────────────────────────────────────────────────────

/** Response forwarded as is from Neon Auth (Better Auth body, session cookie and `set-auth-jwt`). */
const fromNeonAuth = (description: string) => ({ description: `${description} Respuesta de Neon Auth (Better Auth).` })

const body = <T extends z.ZodType>(schema: T) => ({ body: { content: { 'application/json': { schema } }, required: true } })

/**
 * Route that forwards to Neon Auth, with no response schema of its own. It's public only if it's in `src/public-routes.ts`;
 * otherwise, `bearer` documents it with JWT in the OpenAPI (the protected routes test checks that they match).
 */
function proxyRoute<T extends z.ZodType | undefined>(opts: {
  method: 'get' | 'post'
  path: string
  summary: string
  ok: string
  schema?: T
  limited?: boolean
  bearer?: boolean
}) {
  return createRoute({
    method: opts.method,
    path: opts.path,
    tags: [TAG],
    summary: opts.summary,
    ...(opts.bearer ? { security: bearerSecurity } : {}),
    middleware: opts.limited ? [authRateLimit] : [],
    request: opts.schema ? body(opts.schema) : undefined,
    responses: proxyResponses(opts.ok),
  })
}

/** Responses of a route that forwards to Neon Auth. */
function proxyResponses(ok: string) {
  return {
    200: fromNeonAuth(ok),
    ...errors(400, 413, 500),
    401: fromNeonAuth('Credenciales o sesión inválidas.'),
    403: fromNeonAuth('Origen no permitido por Neon Auth (`invalid_origin`).'),
    429: json(z.object({ error: z.object({ code: z.literal('rate_limited'), message: z.string() }) }), 'Demasiados intentos'),
  }
}

const signIn = proxyRoute({
  method: 'post',
  path: '/sign-in/email',
  summary: 'Inicia sesión con email y contraseña',
  ok: 'Usuario y cookie de sesión.',
  schema: SignInBody,
  limited: true,
})
const signUp = proxyRoute({
  method: 'post',
  path: '/sign-up/email',
  summary: 'Crea una cuenta (404 salvo AUTH_ALLOW_SIGN_UP=true)',
  ok: 'Usuario creado y cookie de sesión.',
  schema: SignUpBody,
  limited: true,
})
const signOut = proxyRoute({ method: 'post', path: '/sign-out', summary: 'Cierra la sesión', ok: 'Sesión revocada y cookie borrada.' })
const session = proxyRoute({
  method: 'get',
  path: '/session',
  summary: 'Sesión actual según la cookie',
  ok: 'Sesión o `null`; el JWT viene en el header `set-auth-jwt`.',
})
const token = proxyRoute({ method: 'get', path: '/token', summary: 'JWT de acceso (15 min) a partir de la cookie', ok: '`{ token }`.' })
const forgotPassword = proxyRoute({
  method: 'post',
  path: '/password/forgot',
  summary: 'Pide el mail para restablecer la contraseña',
  ok: 'Responde igual exista o no la cuenta.',
  schema: ForgotPasswordBody,
  limited: true,
})
const resetPassword = proxyRoute({
  method: 'post',
  path: '/password/reset',
  summary: 'Restablece la contraseña con el token del mail',
  ok: 'Contraseña cambiada.',
  schema: ResetPasswordBody,
  limited: true,
})
// With a typed schema (not `proxyRoute`): the controller fills in the body before forwarding it.
const changePassword = createRoute({
  method: 'post',
  path: '/password/change',
  tags: [TAG],
  summary: 'Cambia la contraseña del usuario con sesión (JWT y cookie)',
  description:
    'Pide la contraseña actual y no acepta la misma (400). Cierra las otras sesiones de la cuenta y, si sale bien, ' +
    'apaga el cambio obligatorio (`mustChangePassword`). Es una de las rutas que responde con el cambio pendiente.',
  security: bearerSecurity,
  middleware: [authRateLimit],
  request: body(ChangePasswordBody),
  responses: proxyResponses('Contraseña cambiada; las otras sesiones de la cuenta quedan cerradas.'),
})

const me = createRoute({
  method: 'get',
  path: '/me',
  tags: [TAG],
  summary: 'Usuario del JWT con sus roles y permisos efectivos',
  description: 'Lo usa el frontend para armar menús y pantallas según los permisos.',
  security: bearerSecurity,
  responses: { 200: json(MeResponse, 'Usuario, roles y permisos'), ...errors(401, 500) },
})

// ── Controller ─────────────────────────────────────────────────────────────

// Annotated without the routes' schema: the full type is too complex to mount under /v1.
export const authRoutes: OpenAPIHono<AppEnv> = createRouter()
  .openapi(signIn, (c) => forwardToNeonAuth(c, '/sign-in/email'))
  .openapi(signUp, (c) => {
    // Closed by default: in the backoffice an admin creates accounts.
    if (c.env.AUTH_ALLOW_SIGN_UP !== 'true') throw new AppError(404, 'not_found', 'Ruta no encontrada')
    return forwardToNeonAuth(c, '/sign-up/email')
  })
  .openapi(signOut, (c) => forwardToNeonAuth(c, '/sign-out'))
  .openapi(session, (c) => forwardToNeonAuth(c, '/get-session'))
  .openapi(token, (c) => forwardToNeonAuth(c, '/token'))
  .openapi(forgotPassword, (c) => forwardToNeonAuth(c, '/request-password-reset'))
  .openapi(resetPassword, (c) => forwardToNeonAuth(c, '/reset-password'))
  .openapi(changePassword, async (c) => {
    const response = await forwardToNeonAuth(c, '/change-password', { ...c.req.valid('json'), revokeOtherSessions: true })
    // Only if Neon Auth changed it: with a wrong current password, the flag stays.
    if (response.ok) await new UserProfilesRepository(c.get('db')).clearMustChangePassword(c.get('user').id)
    return response
  })
  .openapi(me, async (c) => {
    const access = await getUserAccess(c)
    return c.json(
      { user: c.get('user'), roles: access.roles, permissions: access.permissions, mustChangePassword: await mustChangePassword(c) },
      200,
    )
  })
