// Las migraciones aplican limpio y RLS aísla las tareas por usuario (guidelines, secciones 7.1 y 14.8).
// Corre contra PGlite (Postgres en WASM, en memoria): sin red ni base real, en cada `npm test`.
// Los tests de la API contra Neon (rama efímera) son aparte: `npm run test:db -w @starter/api`.
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url))
const pg = new PGlite()

/** Corre `fn` como `app_user` (sin BYPASSRLS, como los Workers) y con `app.user_id` fijado, en una transacción. */
async function comoUsuario<T>(userId: string | null, fn: (tx: Pick<PGlite, 'query'>) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.query('set local role app_user')
    if (userId !== null) await tx.query(`select set_config('app.user_id', $1, true)`, [userId])
    return fn(tx)
  })
}

beforeAll(async () => {
  await migrate(drizzle({ client: pg }), { migrationsFolder, migrationsTable: '__drizzle_migrations', migrationsSchema: 'drizzle' })
  // El rol de los Workers, como en playbook/setup/BASE_DE_DATOS.md (sección 2): sin BYPASSRLS ni DDL.
  await pg.exec(`
    create role app_user nologin nosuperuser nobypassrls;
    grant usage on schema public to app_user;
    grant select, insert, update, delete on all tables in schema public to app_user;
  `)
})

afterAll(() => pg.close())

describe('migraciones', () => {
  it('crean las tablas y los datos base del control de acceso', async () => {
    const { rows } = await pg.query<{ key: string }>(`select key from permissions order by key`)
    expect(rows.map((r) => r.key)).toEqual(['*', 'access-control:read', 'access-control:write', 'tareas:read', 'tareas:write'])
    const admin = await pg.query(
      `select 1 from roles r join role_permissions rp on rp.role_id = r.id where r.key = 'admin' and r.is_system`,
    )
    expect(admin.rows).toHaveLength(1)
  })

  it('user_profiles: la marca nace en false y se protege como user_roles (sin RLS, sin datos personales)', async () => {
    await pg.query(`insert into user_profiles (user_id) values ('u-perfil')`)
    const { rows } = await pg.query(`select must_change_password from user_profiles where user_id = 'u-perfil'`)
    expect(rows).toEqual([{ must_change_password: false }])
    const rls = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname in ('user_profiles', 'user_roles') order by relname`,
    )
    expect(rls.rows).toEqual([
      { relname: 'user_profiles', relrowsecurity: false },
      { relname: 'user_roles', relrowsecurity: false },
    ])
  })

  it('tareas tiene RLS habilitado y forzado', async () => {
    const { rows } = await pg.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select relrowsecurity, relforcerowsecurity from pg_class where relname = 'tareas'`,
    )
    expect(rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true })
  })
})

describe('RLS de tareas', () => {
  beforeAll(async () => {
    await comoUsuario('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('de a', 'u-a')`))
    await comoUsuario('u-b', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('de b', 'u-b')`))
  })

  it('cada usuario ve solo sus tareas', async () => {
    const { rows } = await comoUsuario('u-a', (tx) => tx.query<{ titulo: string }>(`select titulo from tareas`))
    expect(rows.map((r) => r.titulo)).toEqual(['de a'])
  })

  it('sin contexto de usuario no se ve nada (deny by default)', async () => {
    const { rows } = await comoUsuario(null, (tx) => tx.query(`select * from tareas`))
    expect(rows).toEqual([])
  })

  it('no se puede crear una tarea a nombre de otro', async () => {
    await expect(comoUsuario('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('x', 'u-b')`))).rejects.toThrow(
      /row-level security/,
    )
  })

  it('no se pueden editar ni borrar tareas ajenas', async () => {
    const editadas = await comoUsuario('u-a', (tx) => tx.query(`update tareas set titulo = 'pisada' where owner_id = 'u-b'`))
    const borradas = await comoUsuario('u-a', (tx) => tx.query(`delete from tareas where owner_id = 'u-b'`))
    expect([editadas.affectedRows, borradas.affectedRows]).toEqual([0, 0])
  })

  it('valida estado y título con CHECK', async () => {
    await expect(
      comoUsuario('u-a', (tx) => tx.query(`insert into tareas (titulo, estado, owner_id) values ('x', 'otro', 'u-a')`)),
    ).rejects.toThrow(/tareas_estado_check/)
    await expect(comoUsuario('u-a', (tx) => tx.query(`insert into tareas (titulo, owner_id) values ('', 'u-a')`))).rejects.toThrow(
      /tareas_titulo_check/,
    )
  })
})
