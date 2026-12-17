// Migrations apply cleanly and RLS isolates tasks per user (guidelines, sections 7.1 and 14.8).
// Runs against PGlite (Postgres in WASM, in memory): no network or real database, on every `npm test`.
// The API tests against Neon (ephemeral branch) are separate: `npm run test:db -w @starter/api`.
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url))
const pg = new PGlite()

/** Runs `fn` as `app_user` (no BYPASSRLS, like the Workers) with `app.user_id` set, in a transaction. */
async function asUser<T>(userId: string | null, fn: (tx: Pick<PGlite, 'query'>) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.query('set local role app_user')
    if (userId !== null) await tx.query(`select set_config('app.user_id', $1, true)`, [userId])
    return fn(tx)
  })
}

beforeAll(async () => {
  await migrate(drizzle({ client: pg }), { migrationsFolder, migrationsTable: '__drizzle_migrations', migrationsSchema: 'drizzle' })
  // The Workers' role, as in playbook/setup/DATABASE.md (section 2): no BYPASSRLS and no DDL.
  await pg.exec(`
    create role app_user nologin nosuperuser nobypassrls;
    grant usage on schema public to app_user;
    grant select, insert, update, delete on all tables in schema public to app_user;
  `)
})

afterAll(() => pg.close())

describe('migrations', () => {
  it('create the tables and the access control base data', async () => {
    const { rows } = await pg.query<{ key: string }>(`select key from permissions order by key`)
    expect(rows.map((r) => r.key)).toEqual(['*', 'access-control:read', 'access-control:write', 'tareas:read', 'tareas:write'])
    const admin = await pg.query(
      `select 1 from roles r join role_permissions rp on rp.role_id = r.id where r.key = 'admin' and r.is_system`,
    )
    expect(admin.rows).toHaveLength(1)
  })

  it('user_profiles: the flag starts as false and is protected like user_roles (no RLS, no personal data)', async () => {
    await pg.query(`insert into user_profiles (user_id) values ('u-profile')`)
    const { rows } = await pg.query(`select must_change_password from user_profiles where user_id = 'u-profile'`)
    expect(rows).toEqual([{ must_change_password: false }])
    const rls = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname in ('user_profiles', 'user_roles') order by relname`,
    )
    expect(rls.rows).toEqual([
      { relname: 'user_profiles', relrowsecurity: false },
      { relname: 'user_roles', relrowsecurity: false },
    ])
  })

  it('the tasks table has RLS enabled and forced', async () => {
    const { rows } = await pg.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select relrowsecurity, relforcerowsecurity from pg_class where relname = 'tareas'`,
    )
    expect(rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true })
  })
})

// The SQL names (`tareas`, `titulo`, `estado`) come from the existing migrations.
describe('tasks RLS', () => {
  beforeAll(async () => {
    await asUser('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('de a', 'u-a')`))
    await asUser('u-b', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('de b', 'u-b')`))
  })

  it('each user sees only their own tasks', async () => {
    const { rows } = await asUser('u-a', (tx) => tx.query<{ titulo: string }>(`select titulo from tareas`))
    expect(rows.map((r) => r.titulo)).toEqual(['de a'])
  })

  it('without user context nothing is visible (deny by default)', async () => {
    const { rows } = await asUser(null, (tx) => tx.query(`select * from tareas`))
    expect(rows).toEqual([])
  })

  it("can't create a task on behalf of another user", async () => {
    await expect(asUser('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('x', 'u-b')`))).rejects.toThrow(
      /row-level security/,
    )
  })

  it("can't update or delete other users' tasks", async () => {
    const updated = await asUser('u-a', (tx) => tx.query(`update tareas set titulo = 'pisada' where owner_id = 'u-b'`))
    const deleted = await asUser('u-a', (tx) => tx.query(`delete from tareas where owner_id = 'u-b'`))
    expect([updated.affectedRows, deleted.affectedRows]).toEqual([0, 0])
  })

  it('validates status and title with CHECK', async () => {
    await expect(
      asUser('u-a', (tx) => tx.query(`insert into tareas (titulo, estado, owner_id) values ('x', 'otro', 'u-a')`)),
    ).rejects.toThrow(/tareas_estado_check/)
    await expect(asUser('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('', 'u-a')`))).rejects.toThrow(
      /tareas_titulo_check/,
    )
  })
})
