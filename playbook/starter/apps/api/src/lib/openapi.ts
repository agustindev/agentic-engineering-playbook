import { OpenAPIHono, z } from '@hono/zod-openapi'
import type { AppEnv } from './env.ts'
import { ValidationError } from './errors.ts'

/**
 * Router con OpenAPI (guidelines, sección 12): cada ruta se declara con `createRoute` y su esquema zod
 * valida la entrada y documenta el contrato. Si la entrada no valida, 400 `validation_error` con el
 * detalle por campo, en el formato único de errores.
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

/** Nombre del esquema de seguridad Bearer (JWT de Neon Auth) en el OpenAPI. */
export const BEARER = 'bearerAuth'

/** Para el campo `security` de las rutas que exigen JWT. */
export const bearerSecurity = [{ [BEARER]: [] }]

// ── Esquemas compartidos ───────────────────────────────────────────────────

export const ErrorSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: 'not_found' }),
      message: z.string().openapi({ example: 'Rol no encontrado' }),
      details: z.unknown().optional(),
    }),
  })
  .openapi('Error')

/** UUID (los ids de la base son UUID v7). */
export const uuidSchema = z.uuid().openapi({ example: '01900000-0000-7000-8000-000000000000' })

/** Query de paginación por cursor: `?limit=50&cursor=<nextCursor de la página anterior>`. */
export const paginationQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50).openapi({ example: 50 }),
  cursor: z.string().min(1).optional(),
})

/** Página de resultados con paginación por cursor. */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), nextCursor: z.string().nullable() })
}

/** Lista sin paginar. */
export function listSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item) })
}

// ── Respuestas ─────────────────────────────────────────────────────────────

/** Respuesta JSON con esquema. */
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

/** Respuestas de error de una ruta, todas con el formato único `{ error: { code, message } }`. */
export function errors<S extends ErrorStatus>(...statuses: S[]) {
  return Object.fromEntries(statuses.map((s) => [s, json(ErrorSchema, ERROR_DESCRIPTIONS[s])])) as {
    [K in S]: ReturnType<typeof json<typeof ErrorSchema>>
  }
}
