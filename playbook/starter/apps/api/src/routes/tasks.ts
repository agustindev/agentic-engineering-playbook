import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { TASK_STATUSES, TasksRepository, withUser, type Tx } from '@starter/db'
import type { AppEnv } from '../lib/env.ts'
import { NotFoundError } from '../lib/errors.ts'
import { bearerSecurity, createRouter, errors, json, pageSchema, paginationQuery, uuidSchema } from '../lib/openapi.ts'
import { PERMISSIONS, requirePermission } from '../lib/permissions.ts'

// Starter example controller: CRUD of the user's tasks (guidelines, section 3.1). Shows the full pattern
// of a resource: zod schemas that validate and document the OpenAPI, per-action permissions and RLS with
// `withUser` (each user sees only their own tasks; someone else's give 404, never 403). It doesn't declare auth:
// `sessionGuard` requires the session and `withDb` opens the connection, both mounted once in app.ts (guidelines, 5.6 and 14.8).
// For a new resource: copy this file, its repository in database and its test, and mount it in app.ts.

const TAG = 'Tasks'

// ── Schemas ────────────────────────────────────────────────────────────────

const status = z.enum(TASK_STATUSES).openapi({ example: 'pendiente' })
const title = z.string().trim().min(1).max(200).openapi({ example: 'Revisar el contrato' })

const TaskIdParam = z.strictObject({ id: uuidSchema })
const ListQuery = paginationQuery.extend({ status: status.optional() })
const CreateTaskBody = z.strictObject({ title, status: status.optional() }).openapi('CreateTaskBody')
const UpdateTaskBody = z
  .strictObject({ title: title.optional(), status: status.optional() })
  .refine((body) => Object.keys(body).length > 0, 'Mandá al menos un campo')
  .openapi('UpdateTaskBody')

const timestamp = z.string().openapi({ format: 'date-time' })
const Task = z
  .object({ id: z.uuid(), title: z.string(), status, ownerId: z.string(), createdAt: timestamp, updatedAt: timestamp })
  .openapi('Task')

// ── Routes ─────────────────────────────────────────────────────────────────

const canRead = requirePermission(PERMISSIONS.TASKS_READ)
const canWrite = requirePermission(PERMISSIONS.TASKS_WRITE)
const jsonBody = <T extends z.ZodType>(schema: T) => ({ body: { content: { 'application/json': { schema } }, required: true } })

/** Base for every route in the controller: tag and JWT (in the OpenAPI; `sessionGuard` enforces it). */
const route = <R extends Parameters<typeof createRoute>[0]>(config: R) => createRoute({ tags: [TAG], security: bearerSecurity, ...config })

const listTasks = route({
  method: 'get',
  path: '/',
  summary: 'Lista las tareas del usuario',
  middleware: [canRead],
  request: { query: ListQuery },
  responses: { 200: json(pageSchema(Task), 'Página de tareas'), ...errors(400, 401, 403) },
})
const getTask = route({
  method: 'get',
  path: '/{id}',
  summary: 'Una tarea del usuario',
  middleware: [canRead],
  request: { params: TaskIdParam },
  responses: { 200: json(Task, 'Tarea'), ...errors(400, 401, 403, 404) },
})
const createTask = route({
  method: 'post',
  path: '/',
  summary: 'Crea una tarea del usuario',
  middleware: [canWrite],
  request: jsonBody(CreateTaskBody),
  responses: { 201: json(Task, 'Tarea creada'), ...errors(400, 401, 403) },
})
const updateTask = route({
  method: 'patch',
  path: '/{id}',
  summary: 'Edita título o estado de una tarea',
  middleware: [canWrite],
  request: { params: TaskIdParam, ...jsonBody(UpdateTaskBody) },
  responses: { 200: json(Task, 'Tarea editada'), ...errors(400, 401, 403, 404) },
})
const deleteTask = route({
  method: 'delete',
  path: '/{id}',
  summary: 'Borra una tarea',
  middleware: [canWrite],
  request: { params: TaskIdParam },
  responses: { 204: { description: 'Tarea borrada' }, ...errors(400, 401, 403, 404) },
})

// ── Controller ─────────────────────────────────────────────────────────────

// No auth of its own: `sessionGuard` requires the session and `withDb` opens the connection, in app.ts.
export const tasksRoutes = createRouter()

tasksRoutes
  .openapi(listTasks, async (c) => c.json(serialize(await withTasks(c, (repo) => repo.list(c.req.valid('query')))), 200))
  .openapi(getTask, async (c) => {
    const task = await withTasks(c, (repo) => repo.get(c.req.valid('param').id))
    if (!task) throw new NotFoundError('Tarea')
    return c.json(serialize(task), 200)
  })
  .openapi(createTask, async (c) => c.json(serialize(await withTasks(c, (repo) => repo.create(c.req.valid('json')))), 201))
  .openapi(updateTask, async (c) => {
    const task = await withTasks(c, (repo) => repo.update(c.req.valid('param').id, c.req.valid('json')))
    if (!task) throw new NotFoundError('Tarea')
    return c.json(serialize(task), 200)
  })
  .openapi(deleteTask, async (c) => {
    const deleted = await withTasks(c, (repo) => repo.delete(c.req.valid('param').id))
    if (!deleted) throw new NotFoundError('Tarea')
    return c.body(null, 204)
  })

// ── Controller helpers ─────────────────────────────────────────────────────

/** Runs `fn` with the tasks repository inside the transaction with user context (RLS). */
function withTasks<T>(c: Context<AppEnv>, fn: (repo: TasksRepository, tx: Tx) => Promise<T>): Promise<T> {
  const userId = c.get('user').id
  return withUser(c.get('db'), userId, (tx) => fn(new TasksRepository(tx, userId), tx))
}

/** Dates to ISO 8601, as the OpenAPI documents them (`format: date-time`). */
type Serialized<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Serialized<U>[]
    : T extends object
      ? { [K in keyof T]: Serialized<T[K]> }
      : T
function serialize<T>(value: T): Serialized<T> {
  return JSON.parse(JSON.stringify(value)) as Serialized<T>
}
