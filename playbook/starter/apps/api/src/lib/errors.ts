import * as Sentry from '@sentry/cloudflare'
import type { Context } from 'hono'
import { routePath } from 'hono/route'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { AppEnv } from './env.ts'
import { log } from './logger.ts'

/**
 * Error de la app con código y status HTTP. Los controllers lo tiran y `handleError` lo traduce
 * al formato único `{ error: { code, message, details? } }` (guidelines, sección 3.1).
 */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = new.target.name
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Datos inválidos', details?: unknown) {
    super(400, 'validation_error', message, details)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Hace falta iniciar sesión') {
    super(401, 'unauthorized', message)
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'No tenés permiso para esta acción') {
    super(403, 'forbidden', message)
  }
}

/** Para recursos que no existen o que no son del usuario: 404, nunca 403 (guidelines, sección 6). */
export class NotFoundError extends AppError {
  constructor(resource = 'Recurso') {
    super(404, 'not_found', `${resource} no encontrado`)
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, 'conflict', message)
  }
}

/** `true` si el error de Postgres es una violación de unicidad (23505). Drizzle lo envuelve en `cause`. */
export function isUniqueViolation(error: unknown): boolean {
  return pgCode(error) === '23505'
}

function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if ('code' in error && typeof error.code === 'string') return error.code
  return 'cause' in error ? pgCode(error.cause) : undefined
}

/** `app.onError`: errores propios con su status; el resto, 500 sin detalles internos (el detalle va al log). */
export function handleError(error: Error, c: Context<AppEnv>) {
  if (error instanceof AppError) {
    const body = { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } }
    return c.json(body, error.status)
  }
  log.error('unhandled_error', { path: c.req.path, request_id: c.get('requestId'), error: error.message, stack: error.stack })
  // A Sentry, que abre el issue en Linear (guidelines, sección 11.4). Sin datos del usuario ni del body.
  Sentry.captureException(error, { tags: { route: routePath(c), request_id: c.get('requestId') } })
  return c.json({ error: { code: 'internal_error', message: 'Error interno' } }, 500)
}

/** `app.notFound`: ruta inexistente con el mismo formato de error. */
export function handleNotFound(c: Context<AppEnv>) {
  return c.json({ error: { code: 'not_found', message: 'Ruta no encontrada' } }, 404)
}
