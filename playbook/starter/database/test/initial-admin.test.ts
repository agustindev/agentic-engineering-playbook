// `npm run db:initial-admin` (scripts/initial-admin.ts, guidelines 5.7): contraseña, hash de Better Auth, SQL de la
// migración y su aplicación en PGlite. Sin TTY: se llama a las funciones internas, y el CLI de verdad solo para ver
// que se niega a correr fuera de una terminal.
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ALFABETO,
  ejecutar,
  generarContrasena,
  hashContrasena,
  idDeMigracionAdmin,
  sqlAdminPorDefecto,
  sqlNuevaContrasena,
  uuidV7,
  verificarContrasena,
  type Entorno,
} from '../scripts/initial-admin.ts'

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url))
const script = fileURLToPath(new URL('../scripts/initial-admin.ts', import.meta.url))
const HASH = /^[0-9a-f]{32}:[0-9a-f]{128}$/

/**
 * Vector fijo: hash generado por Better Auth 1.7.30 (`hashPassword` de `better-auth/crypto`, que usa
 * `@better-auth/utils/password` 0.5.2) para esta contraseña de prueba. Si cambia el formato de Better Auth, falla acá.
 */
const VECTOR_BETTER_AUTH = {
  password: 'vector-de-prueba-Better-Auth-1',
  hash: 'fd04ce9db7ba0613e0540618a60fd9e3:5d1f6d300cecdbcd44a135d756d25589f9adf583422f59adc716217cf1b4ca662b4a622ab60e14a1d93eb6a60b4e1b8a96653f4a94c555fdac336293412422ea',
}

/** Las tablas de Neon Auth (Better Auth) con las columnas que usa la migración, como en Neon. */
const NEON_AUTH_SIMULADO = `
  create schema neon_auth;
  create table neon_auth."user" (
    "id" uuid primary key default gen_random_uuid(),
    "name" text not null,
    "email" text not null unique,
    "emailVerified" boolean not null default false,
    "image" text,
    "createdAt" timestamptz not null default now(),
    "updatedAt" timestamptz not null default now()
  );
  create table neon_auth."account" (
    "id" uuid primary key default gen_random_uuid(),
    "accountId" text not null,
    "providerId" text not null,
    "userId" uuid not null references neon_auth."user" ("id") on delete cascade,
    "password" text,
    "createdAt" timestamptz not null default now(),
    "updatedAt" timestamptz not null default now()
  );
`

async function baseMigrada(conNeonAuth: boolean): Promise<PGlite> {
  const pg = new PGlite()
  if (conNeonAuth) await pg.exec(NEON_AUTH_SIMULADO)
  await migrate(drizzle({ client: pg }), { migrationsFolder, migrationsTable: '__drizzle_migrations', migrationsSchema: 'drizzle' })
  return pg
}

const temporales: string[] = []
afterEach(() => {
  for (const dir of temporales.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** Una carpeta `database/` de mentira, con `migrations/` y los archivos que se pasen. */
function carpetaBase(archivos: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'initial-admin-'))
  temporales.push(dir)
  mkdirSync(join(dir, 'migrations'))
  for (const [nombre, contenido] of Object.entries(archivos)) writeFileSync(join(dir, 'migrations', nombre), contenido)
  return dir
}

/** Corre el comando con una "terminal" falsa: drizzle-kit reemplazado por un archivo vacío, salida capturada. */
async function correr(dirBase: string, args: string[], esTTY = true) {
  let salida = ''
  let errores = ''
  const entorno: Entorno = {
    args,
    esTTY,
    dirBase,
    generarMigracion: (nombre) => {
      const ruta = join(dirBase, 'migrations', `0003_${nombre}.sql`)
      writeFileSync(ruta, '-- Custom SQL migration file, put your code below! --\n')
      return ruta
    },
    preguntar: async () => 'Admin@Ejemplo.test',
    escribir: (texto) => (salida += texto),
    error: (texto) => (errores += texto),
  }
  const codigo = await ejecutar(entorno)
  const contrasena = salida.match(new RegExp(`^│\\s+([${ALFABETO}]{24})\\s+│$`, 'm'))?.[1]
  return { codigo, salida, errores, contrasena }
}

describe('contraseña y hash', () => {
  it('la contraseña tiene 24 caracteres del alfabeto, sin ambiguos, y cambia en cada corrida', () => {
    const contrasenas = Array.from({ length: 50 }, generarContrasena)
    for (const c of contrasenas) {
      expect(c).toHaveLength(24)
      expect([...c].every((ch) => ALFABETO.includes(ch))).toBe(true)
    }
    expect(ALFABETO).not.toMatch(/[0Oo1lI]/)
    expect(new Set(contrasenas).size).toBe(50)
  })

  it('el hash tiene el formato de Better Auth: <sal 32 hex>:<clave 128 hex>, y se verifica', () => {
    const hash = hashContrasena('una-contraseña')
    expect(hash).toMatch(HASH)
    expect(verificarContrasena(hash, 'una-contraseña')).toBe(true)
    expect(verificarContrasena(hash, 'otra-contraseña')).toBe(false)
    // Con la misma sal da lo mismo, y la contraseña se normaliza con NFKC.
    const sal = hash.split(':')[0]!
    expect(hashContrasena('una-contraseña', sal)).toBe(hash)
    expect(hashContrasena('ｕｎａ-contraseña', sal)).toBe(hash)
  })

  it('verifica el vector fijo generado por Better Auth y llega al mismo hash con su sal', () => {
    const { password, hash } = VECTOR_BETTER_AUTH
    expect(verificarContrasena(hash, password)).toBe(true)
    expect(verificarContrasena(hash, `${password}x`)).toBe(false)
    expect(hashContrasena(password, hash.split(':')[0])).toBe(hash)
  })

  it('el id es un UUID v7', () => {
    expect(uuidV7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('el comando', () => {
  it('se niega a correr sin una terminal (lo corre la persona, no el agente) y no escribe nada', () => {
    const antes = readdirSync(migrationsFolder)
    const r = spawnSync(process.execPath, [script, '--email', 'admin@ejemplo.test'], { encoding: 'utf8', stdio: 'pipe' })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('lo corre la persona en su terminal, no el agente')
    expect(r.stdout).not.toMatch(new RegExp(`[${ALFABETO}]{24}`))
    expect(readdirSync(migrationsFolder)).toEqual(antes)
  })

  it('escribe la migración con el hash y muestra la contraseña una sola vez, que no queda en el archivo', async () => {
    const dir = carpetaBase()
    const { codigo, salida, contrasena } = await correr(dir, [])
    expect(codigo).toBe(0)
    expect(contrasena).toBeDefined()
    expect(salida.split(contrasena!)).toHaveLength(2)
    expect(salida).toContain('gestor de contraseñas')
    expect(salida).toContain('No la pegues en el chat del agente')

    const sql = readFileSync(join(dir, 'migrations', '0003_admin_por_defecto.sql'), 'utf8')
    expect(sql).not.toContain(contrasena)
    expect(sql).toContain("'admin@ejemplo.test'")
    const hash = sql.match(/'([0-9a-f]{32}:[0-9a-f]{128})'/)?.[1]
    expect(hash).toBeDefined()
    expect(verificarContrasena(hash!, contrasena!)).toBe(true)
  })

  it('con --email no pregunta, y rechaza un mail inválido', async () => {
    const ok = await correr(carpetaBase(), ['--email', 'otro@ejemplo.test'])
    expect(ok.codigo).toBe(0)
    const mal = await correr(carpetaBase(), ["--email=x'; drop table roles; --"])
    expect(mal.codigo).toBe(1)
    expect(mal.errores).toContain('no parece un mail válido')
  })

  it('si ya existe la migración del admin, se niega y explica --nueva', async () => {
    const dir = carpetaBase({ '0003_admin_por_defecto.sql': '-- ya existe' })
    const { codigo, errores, salida } = await correr(dir, ['--email', 'admin@ejemplo.test'])
    expect(codigo).toBe(1)
    expect(errores).toContain('se crea una sola vez')
    expect(errores).toContain('--nueva')
    expect(salida).toBe('')
    expect(readdirSync(join(dir, 'migrations'))).toEqual(['0003_admin_por_defecto.sql'])
  })

  it('--nueva sin admin por defecto se niega', async () => {
    const { codigo, errores } = await correr(carpetaBase(), ['--nueva'])
    expect(codigo).toBe(1)
    expect(errores).toContain('todavía no existe')
  })

  it('--nueva escribe una actualización del hash con el mismo id, condicionada a que el admin no haya entrado', async () => {
    const id = uuidV7()
    const original = sqlAdminPorDefecto({ id, email: 'admin@ejemplo.test', hash: hashContrasena('x') })
    const dir = carpetaBase({ '0002_admin_por_defecto.sql': original })
    const { codigo, contrasena } = await correr(dir, ['--nueva'])
    expect(codigo).toBe(0)
    const sql = readFileSync(join(dir, 'migrations', '0003_admin_nueva_contrasena.sql'), 'utf8')
    expect(idDeMigracionAdmin(sql)).toBe(id)
    expect(sql).toContain('UPDATE neon_auth."account"')
    expect(sql).toMatch(/"must_change_password"\);/)
    expect(sql).not.toContain('INSERT')
    expect(sql).not.toContain(contrasena)
  })
})

describe('la migración aplicada en PGlite', () => {
  const id = uuidV7()
  const hash = hashContrasena('contraseña-de-prueba')

  it('aplicada dos veces no duplica nada: una cuenta, una credencial, el perfil con la marca y el rol admin', async () => {
    const pg = await baseMigrada(true)
    const sql = sqlAdminPorDefecto({ id, email: 'Admin@Ejemplo.test', hash })
    await pg.exec(sql)
    await pg.exec(sql)

    const usuarios = await pg.query(`select "id"::text, "email", "emailVerified" from neon_auth."user"`)
    expect(usuarios.rows).toEqual([{ id, email: 'admin@ejemplo.test', emailVerified: true }])
    const cuentas = await pg.query(`select "accountId", "providerId", "userId"::text, "password" from neon_auth."account"`)
    expect(cuentas.rows).toEqual([{ accountId: id, providerId: 'credential', userId: id, password: hash }])
    const perfil = await pg.query(`select must_change_password from user_profiles where user_id = $1`, [id])
    expect(perfil.rows).toEqual([{ must_change_password: true }])
    const roles = await pg.query(`select r.key from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = $1`, [id])
    expect(roles.rows).toEqual([{ key: 'admin' }])
    await pg.close()
  })

  it('no pisa una contraseña ya cambiada ni la marca apagada', async () => {
    const pg = await baseMigrada(true)
    const sql = sqlAdminPorDefecto({ id, email: 'admin@ejemplo.test', hash })
    await pg.exec(sql)
    await pg.query(`update neon_auth."account" set "password" = 'cambiada' where "userId" = $1`, [id])
    await pg.query(`update user_profiles set must_change_password = false where user_id = $1`, [id])
    await pg.exec(sql)
    expect((await pg.query(`select "password" from neon_auth."account"`)).rows).toEqual([{ password: 'cambiada' }])
    expect((await pg.query(`select must_change_password from user_profiles`)).rows).toEqual([{ must_change_password: false }])
    await pg.close()
  })

  it('--nueva cambia el hash solo mientras el admin no entró', async () => {
    const pg = await baseMigrada(true)
    await pg.exec(sqlAdminPorDefecto({ id, email: 'admin@ejemplo.test', hash }))
    const otro = hashContrasena('otra')
    await pg.exec(sqlNuevaContrasena({ id, hash: otro }))
    expect((await pg.query(`select "password" from neon_auth."account"`)).rows).toEqual([{ password: otro }])

    await pg.query(`update user_profiles set must_change_password = false where user_id = $1`, [id])
    await pg.exec(sqlNuevaContrasena({ id, hash: hashContrasena('una-mas') }))
    expect((await pg.query(`select "password" from neon_auth."account"`)).rows).toEqual([{ password: otro }])
    await pg.close()
  })

  it('sin el esquema neon_auth (el Postgres del CI) avisa y sigue: perfil y rol igual', async () => {
    const pg = await baseMigrada(false)
    const avisos: string[] = []
    const onNotice = (n: { message?: string }) => avisos.push(n.message ?? '')
    await pg.exec(sqlAdminPorDefecto({ id, email: 'admin@ejemplo.test', hash }), { onNotice })
    await pg.exec(sqlNuevaContrasena({ id, hash }), { onNotice })
    expect(avisos).toEqual([
      'Neon Auth no está habilitado en esta base: no se crea la cuenta del admin por defecto',
      'Neon Auth no está habilitado en esta base: no se cambia la contraseña del admin por defecto',
    ])
    expect((await pg.query(`select must_change_password from user_profiles where user_id = $1`, [id])).rows).toEqual([
      { must_change_password: true },
    ])
    await pg.close()
  })
})
