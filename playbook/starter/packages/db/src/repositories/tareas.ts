import { and, asc, eq, gt, sql } from 'drizzle-orm'
import { tareas, type EstadoTarea, type Tarea } from '../schema/tareas.ts'
import type { Tx } from '../with-user.ts'
import type { Page } from './access-control.ts'

export type CrearTareaInput = { titulo: string; estado?: EstadoTarea }
export type EditarTareaInput = Partial<Pick<Tarea, 'titulo' | 'estado'>>

/**
 * Acceso a datos de tareas (guidelines, sección 3.4). Recibe la transacción de `withUser`, así RLS filtra
 * por el usuario del request. Además filtra por `owner_id` en cada consulta: si alguien conecta con un rol que
 * saltea RLS (el dueño de la base, en local), igual no ve tareas ajenas. Sin reglas de negocio: devuelve `null`
 * o `false` cuando algo no existe y deja que el controller decida qué responder.
 */
export class TareasRepository {
  constructor(
    private readonly tx: Tx,
    private readonly ownerId: string,
  ) {}

  /** Tareas del usuario por orden de creación (el id es UUID v7), con filtro opcional por estado. */
  async listar(opts: { limit: number; cursor?: string; estado?: EstadoTarea }): Promise<Page<Tarea>> {
    const rows = await this.tx
      .select()
      .from(tareas)
      .where(
        and(
          eq(tareas.ownerId, this.ownerId),
          opts.estado ? eq(tareas.estado, opts.estado) : undefined,
          opts.cursor ? gt(tareas.id, opts.cursor) : undefined,
        ),
      )
      .orderBy(asc(tareas.id))
      .limit(opts.limit + 1)
    const hasMore = rows.length > opts.limit
    const data = hasMore ? rows.slice(0, opts.limit) : rows
    return { data, nextCursor: hasMore ? data[data.length - 1]!.id : null }
  }

  /** Una tarea del usuario, o `null` si no existe o es de otro. */
  async obtener(id: string): Promise<Tarea | null> {
    const [tarea] = await this.tx
      .select()
      .from(tareas)
      .where(and(eq(tareas.id, id), eq(tareas.ownerId, this.ownerId)))
    return tarea ?? null
  }

  /** Crea una tarea del usuario. */
  async crear(input: CrearTareaInput): Promise<Tarea> {
    const [tarea] = await this.tx
      .insert(tareas)
      .values({ ...input, ownerId: this.ownerId })
      .returning()
    return tarea!
  }

  /** Edita título o estado. `null` si no existe o es de otro. */
  async editar(id: string, input: EditarTareaInput): Promise<Tarea | null> {
    const [tarea] = await this.tx
      .update(tareas)
      .set({ ...input, updatedAt: sql`now()` })
      .where(and(eq(tareas.id, id), eq(tareas.ownerId, this.ownerId)))
      .returning()
    return tarea ?? null
  }

  /** Borra una tarea. `false` si no existe o es de otro. */
  async borrar(id: string): Promise<boolean> {
    const deleted = await this.tx
      .delete(tareas)
      .where(and(eq(tareas.id, id), eq(tareas.ownerId, this.ownerId)))
      .returning({ id: tareas.id })
    return deleted.length > 0
  }
}
