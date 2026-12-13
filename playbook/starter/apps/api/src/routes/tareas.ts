import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { ESTADOS_TAREA, TareasRepository, withUser, type Tx } from '@starter/db'
import type { AppEnv } from '../lib/env.ts'
import { NotFoundError } from '../lib/errors.ts'
import { bearerSecurity, createRouter, errors, json, pageSchema, paginationQuery, uuidSchema } from '../lib/openapi.ts'
import { PERMISSIONS, requirePermission } from '../lib/permissions.ts'

// Controller de ejemplo del starter: CRUD de tareas del usuario (guidelines, sección 3.1). Muestra el patrón
// completo de un recurso: esquemas zod que validan y documentan el OpenAPI, permisos por acción y RLS con
// `withUser` (cada usuario ve solo sus tareas; las de otro dan 404, nunca 403). No declara auth: la sesión la
// exige `sessionGuard` y la conexión la abre `withDb`, los dos montados una vez en app.ts (guidelines, 5.6 y 14.8).
// Para un recurso nuevo: copiar este archivo, su repository en packages/db y su test, y montarlo en app.ts.

const TAG = 'Tareas'

// ── Esquemas ───────────────────────────────────────────────────────────────

const estado = z.enum(ESTADOS_TAREA).openapi({ example: 'pendiente' })
const titulo = z.string().trim().min(1).max(200).openapi({ example: 'Revisar el contrato' })

const TareaIdParam = z.strictObject({ id: uuidSchema })
const ListarQuery = paginationQuery.extend({ estado: estado.optional() })
const CrearTareaBody = z.strictObject({ titulo, estado: estado.optional() }).openapi('CrearTareaBody')
const EditarTareaBody = z
  .strictObject({ titulo: titulo.optional(), estado: estado.optional() })
  .refine((body) => Object.keys(body).length > 0, 'Mandá al menos un campo')
  .openapi('EditarTareaBody')

const timestamp = z.string().openapi({ format: 'date-time' })
const Tarea = z
  .object({ id: z.uuid(), titulo: z.string(), estado, ownerId: z.string(), createdAt: timestamp, updatedAt: timestamp })
  .openapi('Tarea')

// ── Rutas ──────────────────────────────────────────────────────────────────

const canRead = requirePermission(PERMISSIONS.TAREAS_READ)
const canWrite = requirePermission(PERMISSIONS.TAREAS_WRITE)
const jsonBody = <T extends z.ZodType>(schema: T) => ({ body: { content: { 'application/json': { schema } }, required: true } })

/** Base de cada ruta del controller: tag y JWT (en el OpenAPI; lo exige `sessionGuard`). */
const route = <R extends Parameters<typeof createRoute>[0]>(config: R) => createRoute({ tags: [TAG], security: bearerSecurity, ...config })

const listar = route({
  method: 'get',
  path: '/',
  summary: 'Lista las tareas del usuario',
  middleware: [canRead],
  request: { query: ListarQuery },
  responses: { 200: json(pageSchema(Tarea), 'Página de tareas'), ...errors(400, 401, 403) },
})
const obtener = route({
  method: 'get',
  path: '/{id}',
  summary: 'Una tarea del usuario',
  middleware: [canRead],
  request: { params: TareaIdParam },
  responses: { 200: json(Tarea, 'Tarea'), ...errors(400, 401, 403, 404) },
})
const crear = route({
  method: 'post',
  path: '/',
  summary: 'Crea una tarea del usuario',
  middleware: [canWrite],
  request: jsonBody(CrearTareaBody),
  responses: { 201: json(Tarea, 'Tarea creada'), ...errors(400, 401, 403) },
})
const editar = route({
  method: 'patch',
  path: '/{id}',
  summary: 'Edita título o estado de una tarea',
  middleware: [canWrite],
  request: { params: TareaIdParam, ...jsonBody(EditarTareaBody) },
  responses: { 200: json(Tarea, 'Tarea editada'), ...errors(400, 401, 403, 404) },
})
const borrar = route({
  method: 'delete',
  path: '/{id}',
  summary: 'Borra una tarea',
  middleware: [canWrite],
  request: { params: TareaIdParam },
  responses: { 204: { description: 'Tarea borrada' }, ...errors(400, 401, 403, 404) },
})

// ── Controller ─────────────────────────────────────────────────────────────

// Sin auth propia: la sesión la exige `sessionGuard` y la conexión la abre `withDb`, en app.ts.
export const tareasRoutes = createRouter()

tareasRoutes
  .openapi(listar, async (c) => c.json(serialize(await conTareas(c, (repo) => repo.listar(c.req.valid('query')))), 200))
  .openapi(obtener, async (c) => {
    const tarea = await conTareas(c, (repo) => repo.obtener(c.req.valid('param').id))
    if (!tarea) throw new NotFoundError('Tarea')
    return c.json(serialize(tarea), 200)
  })
  .openapi(crear, async (c) => c.json(serialize(await conTareas(c, (repo) => repo.crear(c.req.valid('json')))), 201))
  .openapi(editar, async (c) => {
    const tarea = await conTareas(c, (repo) => repo.editar(c.req.valid('param').id, c.req.valid('json')))
    if (!tarea) throw new NotFoundError('Tarea')
    return c.json(serialize(tarea), 200)
  })
  .openapi(borrar, async (c) => {
    const borrada = await conTareas(c, (repo) => repo.borrar(c.req.valid('param').id))
    if (!borrada) throw new NotFoundError('Tarea')
    return c.body(null, 204)
  })

// ── Helpers del controller ─────────────────────────────────────────────────

/** Corre `fn` con el repository de tareas dentro de la transacción con contexto de usuario (RLS). */
function conTareas<T>(c: Context<AppEnv>, fn: (repo: TareasRepository, tx: Tx) => Promise<T>): Promise<T> {
  const userId = c.get('user').id
  return withUser(c.get('db'), userId, (tx) => fn(new TareasRepository(tx, userId), tx))
}

/** Fechas a ISO 8601, como las documenta el OpenAPI (`format: date-time`). */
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
