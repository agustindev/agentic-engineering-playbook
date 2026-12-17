import * as Sentry from '@sentry/cloudflare'
import type { Context } from 'hono'
import { routePath } from 'hono/route'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { AppEnv } from './env.ts'
import { log } from './logger.ts'

/**
 * App error with a code and HTTP status. Controllers throw it and `handleError` translates it
 * into the single format `{ error: { code, message, details? } }` (guidelines, section 3.1).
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

/** For resources that don't exist or don't belong to the user: 404, never 403 (guidelines, section 6). */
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

/** `true` if the Postgres error is a unique violation (23505). Drizzle wraps it in `cause`. */
export function isUniqueViolation(error: unknown): boolean {
  return pgCode(error) === '23505'
}

function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  if ('code' in error && typeof error.code === 'string') return error.code
  return 'cause' in error ? pgCode(error.cause) : undefined
}

/** `app.onError`: our own errors with their status; the rest, 500 without internal details (the detail goes to the log). */
export function handleError(error: Error, c: Context<AppEnv>) {
  if (error instanceof AppError) {
    const body = { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } }
    return c.json(body, error.status)
  }
  log.error('unhandled_error', { path: c.req.path, request_id: c.get('requestId'), error: error.message, stack: error.stack })
  // To Sentry, which opens the issue in Linear (guidelines, section 11.4). No user or body data.
  Sentry.captureException(error, { tags: { route: routePath(c), request_id: c.get('requestId') } })
  return c.json({ error: { code: 'internal_error', message: 'Error interno' } }, 500)
}

/** `app.notFound`: unknown route, in the same error format. */
export function handleNotFound(c: Context<AppEnv>) {
  return c.json({ error: { code: 'not_found', message: 'Ruta no encontrada' } }, 404)
}
