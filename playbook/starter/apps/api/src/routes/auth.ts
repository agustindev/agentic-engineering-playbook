import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi'
import { getUserAccess } from '@starter/auth-guard'
import type { AppEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import { forwardToNeonAuth } from '../lib/neon-auth.ts'
import { bearerSecurity, createRouter, errors, json } from '../lib/openapi.ts'
import { authRateLimit } from '../lib/rate-limit.ts'

// Controller de autenticación: login, sesión y contraseñas contra Neon Auth (Better Auth gestionado).
// El frontend habla solo con la API: estas rutas reenvían a endpoints fijos de Better Auth y devuelven
// su respuesta (cookie de sesión incluida). El resto de la API usa el JWT corto: `Authorization: Bearer`.
//
// Flujo (guidelines, sección 5.2): sign-in → cookie de sesión → GET /token → JWT de 15 min → API con Bearer.
// Qué rutas son públicas no se decide acá: lo dice `src/public-routes.ts` (login, sesión, token y recuperar la
// contraseña, con rate limit por IP las que reciben credenciales). El resto (`/me`, cambiar la contraseña) exige
// JWT por `sessionGuard`, como cualquier otra ruta de la API (guidelines, sección 5.6).

const TAG = 'Auth'

// ── Esquemas ───────────────────────────────────────────────────────────────

const email = z.email().max(254).openapi({ example: 'persona@ejemplo.com' })
const password = z.string().min(8).max(128)

const SignInBody = z.strictObject({ email, password: z.string().min(1).max(128), rememberMe: z.boolean().optional() }).openapi('SignInBody')

const SignUpBody = z.strictObject({ email, password, name: z.string().trim().min(1).max(120) }).openapi('SignUpBody')

const ForgotPasswordBody = z
  .strictObject({
    email,
    /** Pantalla del frontend a la que lleva el link del mail; tiene que estar en los dominios de confianza de Neon Auth. */
    redirectTo: z.url().optional(),
  })
  .openapi('ForgotPasswordBody')

const ResetPasswordBody = z.strictObject({ token: z.string().min(1).max(512), newPassword: password }).openapi('ResetPasswordBody')

const ChangePasswordBody = z
  .strictObject({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
    revokeOtherSessions: z.boolean().optional(),
  })
  .openapi('ChangePasswordBody')

const MeResponse = z
  .object({
    user: z.object({ id: z.string(), email: z.string().nullable(), name: z.string().nullable() }),
    roles: z.array(z.string()).openapi({ example: ['admin'] }),
    permissions: z.array(z.string()).openapi({ example: ['*'] }),
  })
  .openapi('Me')

// ── Rutas ──────────────────────────────────────────────────────────────────

/** Respuesta reenviada tal cual desde Neon Auth (cuerpo de Better Auth, cookie de sesión y `set-auth-jwt`). */
const fromNeonAuth = (description: string) => ({ description: `${description} Respuesta de Neon Auth (Better Auth).` })

const body = <T extends z.ZodType>(schema: T) => ({ body: { content: { 'application/json': { schema } }, required: true } })

/**
 * Ruta que reenvía a Neon Auth, sin esquema de respuesta propio. Es pública solo si está en `src/public-routes.ts`;
 * si no, `bearer` la documenta con JWT en el OpenAPI (el test de rutas protegidas revisa que coincidan).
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
    responses: {
      200: fromNeonAuth(opts.ok),
      ...errors(400, 413, 500),
      401: fromNeonAuth('Credenciales o sesión inválidas.'),
      403: fromNeonAuth('Origen no permitido por Neon Auth (`invalid_origin`).'),
      429: json(z.object({ error: z.object({ code: z.literal('rate_limited'), message: z.string() }) }), 'Demasiados intentos'),
    },
  })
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
const changePassword = proxyRoute({
  method: 'post',
  path: '/password/change',
  summary: 'Cambia la contraseña del usuario con sesión (JWT y cookie)',
  ok: 'Contraseña cambiada.',
  schema: ChangePasswordBody,
  limited: true,
  bearer: true,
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

// Anotado sin el esquema de las rutas: el tipo completo es demasiado complejo para montarlo en /v1.
export const authRoutes: OpenAPIHono<AppEnv> = createRouter()
  .openapi(signIn, (c) => forwardToNeonAuth(c, '/sign-in/email'))
  .openapi(signUp, (c) => {
    // Cerrado por defecto: en el backoffice las cuentas las crea un admin.
    if (c.env.AUTH_ALLOW_SIGN_UP !== 'true') throw new AppError(404, 'not_found', 'Ruta no encontrada')
    return forwardToNeonAuth(c, '/sign-up/email')
  })
  .openapi(signOut, (c) => forwardToNeonAuth(c, '/sign-out'))
  .openapi(session, (c) => forwardToNeonAuth(c, '/get-session'))
  .openapi(token, (c) => forwardToNeonAuth(c, '/token'))
  .openapi(forgotPassword, (c) => forwardToNeonAuth(c, '/request-password-reset'))
  .openapi(resetPassword, (c) => forwardToNeonAuth(c, '/reset-password'))
  .openapi(changePassword, (c) => forwardToNeonAuth(c, '/change-password'))
  .openapi(me, async (c) => {
    const access = await getUserAccess(c)
    return c.json({ user: c.get('user'), roles: access.roles, permissions: access.permissions }, 200)
  })
