import { OpenAPIHono, z } from '@hono/zod-openapi'
import type { AppEnv } from './env.ts'
import { ValidationError } from './errors.ts'

/**
 * Router with OpenAPI (guidelines, section 12): each route is declared with `createRoute` and its zod schema
 * validates the input and documents the contract. If the input doesn't validate, 400 `validation_error` with
 * per-field details, in the single error format.
 */
export function createRouter() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
        throw new ValidationError('Datos inválidos', details)
      }
    },
  })
}

/** Name of the Bearer security scheme (Neon Auth JWT) in the OpenAPI. */
export const BEARER = 'bearerAuth'

/** For the `security` field of routes that require a JWT. */
export const bearerSecurity = [{ [BEARER]: [] }]

// ── Shared schemas ─────────────────────────────────────────────────────────

export const ErrorSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: 'not_found' }),
      message: z.string().openapi({ example: 'Rol no encontrado' }),
      details: z.unknown().optional(),
    }),
  })
  .openapi('Error')

/** UUID (database ids are UUID v7). */
export const uuidSchema = z.uuid().openapi({ example: '01900000-0000-7000-8000-000000000000' })

/** Cursor pagination query: `?limit=50&cursor=<nextCursor from the previous page>`. */
export const paginationQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50).openapi({ example: 50 }),
  cursor: z.string().min(1).optional(),
})

/** Page of results with cursor pagination. */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), nextCursor: z.string().nullable() })
}

/** Unpaginated list. */
export function listSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item) })
}

// ── Responses ──────────────────────────────────────────────────────────────

/** JSON response with a schema. */
export function json<T extends z.ZodType>(schema: T, description: string) {
  return { content: { 'application/json': { schema } }, description }
}

const ERROR_DESCRIPTIONS = {
  400: 'Datos inválidos (`validation_error`)',
  401: 'Sin JWT o JWT inválido o vencido (`unauthorized`)',
  403: 'Falta un permiso (`forbidden`) o hay que cambiar la contraseña (`password_change_required`)',
  404: 'No existe (`not_found`)',
  409: 'Choca con el estado actual (`conflict`)',
  413: 'Body demasiado grande (`payload_too_large`)',
  500: 'Error interno o auth sin configurar',
} as const

type ErrorStatus = keyof typeof ERROR_DESCRIPTIONS

/** A route's error responses, all in the single format `{ error: { code, message } }`. */
export function errors<S extends ErrorStatus>(...statuses: S[]) {
  return Object.fromEntries(statuses.map((s) => [s, json(ErrorSchema, ERROR_DESCRIPTIONS[s])])) as {
    [K in S]: ReturnType<typeof json<typeof ErrorSchema>>
  }
}
