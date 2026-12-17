import { and, asc, eq, gt, sql } from 'drizzle-orm'
import { tasks, type TaskStatus, type Task } from '../schema/tasks.ts'
import type { Tx } from '../with-user.ts'
import type { Page } from './access-control.ts'

export type CreateTaskInput = { title: string; status?: TaskStatus }
export type UpdateTaskInput = Partial<Pick<Task, 'title' | 'status'>>

/**
 * Task data access (guidelines, section 3.4). Takes the `withUser` transaction, so RLS filters by the
 * request's user. It also filters by `owner_id` in every query: if someone connects with a role that bypasses
 * RLS (the database owner, locally), they still don't see other users' tasks. No business rules: returns `null`
 * or `false` when something doesn't exist and lets the controller decide what to respond.
 */
export class TasksRepository {
  constructor(
    private readonly tx: Tx,
    private readonly ownerId: string,
  ) {}

  /** The user's tasks in creation order (the id is a UUID v7), optionally filtered by status. */
  async list(opts: { limit: number; cursor?: string; status?: TaskStatus }): Promise<Page<Task>> {
    const rows = await this.tx
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.ownerId, this.ownerId),
          opts.status ? eq(tasks.status, opts.status) : undefined,
          opts.cursor ? gt(tasks.id, opts.cursor) : undefined,
        ),
      )
      .orderBy(asc(tasks.id))
      .limit(opts.limit + 1)
    const hasMore = rows.length > opts.limit
    const data = hasMore ? rows.slice(0, opts.limit) : rows
    return { data, nextCursor: hasMore ? data[data.length - 1]!.id : null }
  }

  /** One of the user's tasks, or `null` if it doesn't exist or belongs to someone else. */
  async get(id: string): Promise<Task | null> {
    const [task] = await this.tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, this.ownerId)))
    return task ?? null
  }

  /** Creates a task for the user. */
  async create(input: CreateTaskInput): Promise<Task> {
    const [task] = await this.tx
      .insert(tasks)
      .values({ ...input, ownerId: this.ownerId })
      .returning()
    return task!
  }

  /** Updates title or status. `null` if it doesn't exist or belongs to someone else. */
  async update(id: string, input: UpdateTaskInput): Promise<Task | null> {
    const [task] = await this.tx
      .update(tasks)
      .set({ ...input, updatedAt: sql`now()` })
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, this.ownerId)))
      .returning()
    return task ?? null
  }

  /** Deletes a task. `false` if it doesn't exist or belongs to someone else. */
  async delete(id: string): Promise<boolean> {
    const deleted = await this.tx
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.ownerId, this.ownerId)))
      .returning({ id: tasks.id })
    return deleted.length > 0
  }
}
