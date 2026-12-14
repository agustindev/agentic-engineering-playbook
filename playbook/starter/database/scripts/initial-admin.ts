// Admin por defecto (guidelines, sección 5.7): genera la contraseña inicial del admin y escribe la migración que crea
// la cuenta con su hash. Se corre una vez por proyecto, en el arranque, y lo corre LA PERSONA en su terminal, nunca
// el agente: es la única vez que la contraseña aparece en algún lado.
//
//   npm run db:initial-admin                          → pide el mail del admin
//   npm run db:initial-admin -- --email <mail>
//   npm run db:initial-admin -- --nueva               → otra contraseña inicial, si se perdió antes del primer ingreso
//
// Qué hace:
// 1. Genera una contraseña aleatoria de 24 caracteres (`crypto.randomInt`, alfabeto sin caracteres ambiguos) y su
//    hash en el formato de Better Auth, el que guarda Neon Auth: scrypt N=16384, r=16, p=1, 64 bytes, "<sal>:<clave>".
// 2. Crea una migración custom con drizzle-kit (`generate --custom --name admin_por_defecto`, así entra en el
//    journal) y la llena con SQL idempotente: la cuenta en neon_auth, el perfil con `must_change_password = true`
//    y el rol `admin`, con un id fijo (UUID v7) igual en todos los entornos.
// 3. Muestra la contraseña UNA sola vez. No la escribe en ningún archivo ni la loguea.
//
// Una sola vez: si ya hay una migración `*_admin_por_defecto.sql`, se niega. Con `--nueva` escribe otra migración
// que cambia el hash de esa cuenta solo si el admin todavía no entró (`must_change_password` sigue en true).
import { spawnSync } from 'node:child_process'
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** Letras y números sin los que se confunden al leerlos o copiarlos a mano: 0/O/o, 1/l/I. */
export const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
export const LARGO_CONTRASENA = 24
export const NOMBRE_MIGRACION = 'admin_por_defecto'
export const NOMBRE_MIGRACION_NUEVA = 'admin_nueva_contrasena'

/** Parámetros de scrypt de Better Auth (`@better-auth/utils/password`). `maxmem` como lo calcula Better Auth. */
const SCRYPT = { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 } as const
const LARGO_CLAVE = 64

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/

/** Contraseña aleatoria de 24 caracteres del alfabeto, con `crypto.randomInt` (sin sesgo de módulo). */
export function generarContrasena(): string {
  let contrasena = ''
  for (let i = 0; i < LARGO_CONTRASENA; i++) contrasena += ALFABETO[randomInt(ALFABETO.length)]
  return contrasena
}

/**
 * Hash en el formato de Better Auth: `<sal hex>:<clave hex>`. La sal es el string hex de 16 bytes aleatorios, y a
 * scrypt se le pasa ese string (no los bytes), como hace Better Auth.
 */
export function hashContrasena(contrasena: string, sal: string = randomBytes(16).toString('hex')): string {
  const clave = scryptSync(contrasena.normalize('NFKC'), sal, LARGO_CLAVE, SCRYPT)
  return `${sal}:${clave.toString('hex')}`
}

/** Verifica una contraseña contra un hash de Better Auth (el que escribe este script o el que guarda Neon Auth). */
export function verificarContrasena(hash: string, contrasena: string): boolean {
  const [sal, clave] = hash.split(':')
  if (!sal || !clave) throw new Error('Hash inválido: se espera "<sal hex>:<clave hex>"')
  const calculada = Buffer.from(hashContrasena(contrasena, sal).split(':')[1]!, 'hex')
  const esperada = Buffer.from(clave, 'hex')
  return calculada.length === esperada.length && timingSafeEqual(calculada, esperada)
}

/** UUID v7 (guidelines, sección 6: ids no adivinables y ordenables por fecha). */
export function uuidV7(ahora: number = Date.now()): string {
  const bytes = randomBytes(16)
  bytes.writeUIntBE(ahora, 0, 6)
  bytes[6] = (bytes[6]! & 0x0f) | 0x70
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Mail en minúsculas (Better Auth los guarda así). Rechaza lo que no parece un mail, y con eso las comillas. */
export function normalizarEmail(email: string): string {
  const normalizado = email.trim().toLowerCase()
  if (!EMAIL.test(normalizado)) throw new Error(`"${email}" no parece un mail válido.`)
  return normalizado
}

function validarDatos(id: string, hash: string): void {
  if (!new RegExp(`^${UUID.source}$`).test(id)) throw new Error(`id inválido: ${id}`)
  if (!/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(hash)) throw new Error('hash inválido: se espera "<32 hex>:<128 hex>"')
}

/**
 * SQL de la migración del admin por defecto. Idempotente: si la cuenta, el perfil o el rol ya existen, no los toca,
 * así que nunca pisa una contraseña ya cambiada. Sin Neon Auth (el Postgres del CI), avisa y sigue.
 * Las columnas de neon_auth son las que ya se probaron contra Neon Auth.
 */
export function sqlAdminPorDefecto({ id, email, hash }: { id: string; email: string; hash: string }): string {
  validarDatos(id, hash)
  const mail = normalizarEmail(email)
  return `-- Admin por defecto (guidelines, sección 5.7), generado con \`npm run db:initial-admin\`. No se edita.
-- Contraseña inicial generada con db:initial-admin; se cambia en el primer ingreso. Acá va solo su hash, en el formato
-- de Better Auth (scrypt N=16384, r=16, p=1, 64 bytes: "<sal hex>:<clave hex>").
-- Idempotente: si la cuenta, el perfil o el rol ya existen, no los toca. Sin Neon Auth (el Postgres del CI), no crea
-- la cuenta y sigue con un aviso. Id fijo, igual en todos los entornos.
DO $$
BEGIN
	IF to_regclass('neon_auth."user"') IS NULL OR to_regclass('neon_auth."account"') IS NULL THEN
		RAISE NOTICE 'Neon Auth no está habilitado en esta base: no se crea la cuenta del admin por defecto';
		RETURN;
	END IF;
	INSERT INTO neon_auth."user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
	SELECT '${id}', 'Administrador', '${mail}', true, now(), now()
	WHERE NOT EXISTS (SELECT FROM neon_auth."user" WHERE "id" = '${id}' OR lower("email") = '${mail}');
	INSERT INTO neon_auth."account" ("accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
	SELECT '${id}', 'credential', '${id}', '${hash}', now(), now()
	WHERE EXISTS (SELECT FROM neon_auth."user" WHERE "id" = '${id}')
		AND NOT EXISTS (SELECT FROM neon_auth."account" WHERE "userId" = '${id}' AND "providerId" = 'credential');
END
$$;
--> statement-breakpoint
INSERT INTO "user_profiles" ("user_id", "must_change_password")
VALUES ('${id}', true)
ON CONFLICT ("user_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "user_roles" ("user_id", "role_id", "assigned_by")
SELECT '${id}', r."id", 'migration:${NOMBRE_MIGRACION}' FROM "roles" r WHERE r."key" = 'admin'
ON CONFLICT DO NOTHING;
`
}

/**
 * SQL de `--nueva`: otro hash para la misma cuenta, solo si el admin todavía no entró (la marca sigue en true).
 * Donde ya cambió la contraseña, no toca nada.
 */
export function sqlNuevaContrasena({ id, hash }: { id: string; hash: string }): string {
  validarDatos(id, hash)
  return `-- Nueva contraseña inicial del admin por defecto (guidelines, sección 5.7), generada con
-- \`npm run db:initial-admin -- --nueva\` porque la anterior se perdió antes del primer ingreso. No se edita.
-- Contraseña inicial generada con db:initial-admin; se cambia en el primer ingreso. Acá va solo su hash (Better Auth).
-- Solo cambia el hash si el admin todavía no entró (must_change_password en true): si ya cambió la contraseña, no
-- toca nada. Sin Neon Auth (el Postgres del CI), sigue con un aviso.
DO $$
BEGIN
	IF to_regclass('neon_auth."account"') IS NULL THEN
		RAISE NOTICE 'Neon Auth no está habilitado en esta base: no se cambia la contraseña del admin por defecto';
		RETURN;
	END IF;
	UPDATE neon_auth."account" SET "password" = '${hash}', "updatedAt" = now()
	WHERE "userId" = '${id}' AND "providerId" = 'credential'
		AND EXISTS (SELECT FROM public."user_profiles" WHERE "user_id" = '${id}' AND "must_change_password");
END
$$;
`
}

/** Nombre del archivo de migración `<NNNN>_<nombre>.sql` en la carpeta, o `null`. */
export function buscarMigracion(carpeta: string, nombre: string): string | null {
  if (!existsSync(carpeta)) return null
  return readdirSync(carpeta).find((archivo) => archivo.endsWith(`_${nombre}.sql`)) ?? null
}

/** El id del admin que fijó la migración `*_admin_por_defecto.sql` (el primer UUID del archivo). */
export function idDeMigracionAdmin(sql: string): string {
  const id = sql.match(UUID)?.[0]
  if (!id) throw new Error('No encontré el id del admin en la migración del admin por defecto.')
  return id
}

type Journal = { entries: { tag: string }[] }

/**
 * Crea la migración custom con drizzle-kit, para que entre en `migrations/meta/_journal.json`, y devuelve la ruta del
 * `.sql`. drizzle-kit copia el snapshot anterior: un cambio de `src/schema/` sin su migración sigue pendiente para el
 * próximo `npm run db:generate`.
 */
export function generarMigracionConDrizzle(dirBase: string, nombre: string): string {
  const drizzleKit = join(dirname(createRequire(join(dirBase, 'package.json')).resolve('drizzle-kit')), 'bin.cjs')
  const resultado = spawnSync(process.execPath, [drizzleKit, 'generate', '--custom', '--name', nombre], {
    cwd: dirBase,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  if (resultado.status !== 0) throw new Error('drizzle-kit no pudo crear la migración (mirá el error de arriba).')

  const journal = JSON.parse(readFileSync(join(dirBase, 'migrations', 'meta', '_journal.json'), 'utf8')) as Journal
  const ultima = journal.entries.at(-1)
  if (!ultima?.tag.endsWith(`_${nombre}`)) throw new Error(`drizzle-kit no dejó la migración ${nombre} en el journal.`)
  return join(dirBase, 'migrations', `${ultima.tag}.sql`)
}

export type Entorno = {
  args: string[]
  /** stdout es una terminal: si no, lo está corriendo un agente o un script, y no se muestra ninguna contraseña. */
  esTTY: boolean
  /** La carpeta `database/` (donde están `migrations/` y `drizzle.config.ts`). */
  dirBase: string
  generarMigracion: (nombre: string) => string
  preguntar: (pregunta: string) => Promise<string>
  escribir: (texto: string) => void
  error: (texto: string) => void
}

const NO_TTY = `db:initial-admin lo corre la persona en su terminal, no el agente: muestra la contraseña inicial del admin
una sola vez, y el agente nunca la tiene que ver. Si sos un agente, pedile a la persona que corra
\`npm run db:initial-admin\` en su terminal y que te confirme cuando la haya guardado.
`

const AYUDA = `Uso: npm run db:initial-admin [-- --email <mail>] [-- --nueva]
  --email <mail>   mail del admin por defecto (si no, lo pregunta)
  --nueva          otra contraseña inicial para el admin que ya existe, si se perdió antes del primer ingreso
`

type Opciones = { email?: string; nueva: boolean; ayuda: boolean }

function leerArgs(args: string[]): Opciones {
  const opciones: Opciones = { nueva: false, ayuda: false }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '--nueva') opciones.nueva = true
    else if (arg === '--help' || arg === '-h') opciones.ayuda = true
    else if (arg === '--email') opciones.email = args[++i] ?? ''
    else if (arg.startsWith('--email=')) opciones.email = arg.slice('--email='.length)
    else throw new Error(`Opción desconocida: ${arg}`)
  }
  return opciones
}

/** El recuadro con la contraseña. Es lo único que la muestra, y una sola vez. */
export function recuadro(lineas: string[]): string {
  const ancho = Math.max(...lineas.map((l) => l.length)) + 4
  const borde = '─'.repeat(ancho)
  const cuerpo = lineas.map((l) => `│  ${l.padEnd(ancho - 4)}  │`).join('\n')
  return `┌${borde}┐\n${cuerpo}\n└${borde}┘\n`
}

/** El comando entero: la terminal, drizzle-kit y la salida llegan en `entorno`; escribe solo en `dirBase/migrations`. Devuelve el código de salida. */
export async function ejecutar(entorno: Entorno): Promise<number> {
  const { escribir, error } = entorno
  if (!entorno.esTTY) {
    error(NO_TTY)
    return 1
  }
  let opciones: Opciones
  try {
    opciones = leerArgs(entorno.args)
  } catch (e) {
    error(`${(e as Error).message}\n${AYUDA}`)
    return 1
  }
  if (opciones.ayuda) {
    escribir(AYUDA)
    return 0
  }

  const migraciones = join(entorno.dirBase, 'migrations')
  const existente = buscarMigracion(migraciones, NOMBRE_MIGRACION)
  const contrasena = { valor: '', hash: '' }
  const nuevaContrasena = () => {
    contrasena.valor = generarContrasena()
    contrasena.hash = hashContrasena(contrasena.valor)
    return contrasena.hash
  }
  let sql: string
  let nombre: string
  let email: string | undefined

  if (opciones.nueva) {
    if (!existente) {
      error(
        `No hay una migración *_${NOMBRE_MIGRACION}.sql: el admin por defecto todavía no existe. Corré \`npm run db:initial-admin\` sin --nueva.\n`,
      )
      return 1
    }
    const id = idDeMigracionAdmin(readFileSync(join(migraciones, existente), 'utf8'))
    sql = sqlNuevaContrasena({ id, hash: nuevaContrasena() })
    nombre = NOMBRE_MIGRACION_NUEVA
  } else {
    if (existente) {
      error(
        `Ya existe migrations/${existente}: el admin por defecto se crea una sola vez, y una migración ya escrita no se edita.\n` +
          '- Si perdiste la contraseña antes del primer ingreso: `npm run db:initial-admin -- --nueva` (otra contraseña,\n' +
          '  que solo se aplica donde el admin todavía no entró).\n' +
          '- Si el admin ya entró y cambió la contraseña, --nueva no la toca: esa se resetea en Neon Auth.\n',
      )
      return 1
    }
    try {
      email = normalizarEmail(
        opciones.email ?? (await entorno.preguntar('Mail del admin por defecto (mejor uno de rol, como admin@<dominio>): ')),
      )
    } catch (e) {
      error(`${(e as Error).message}\n`)
      return 1
    }
    sql = sqlAdminPorDefecto({ id: uuidV7(), email, hash: nuevaContrasena() })
    nombre = NOMBRE_MIGRACION
  }

  let ruta: string
  try {
    ruta = entorno.generarMigracion(nombre)
  } catch (e) {
    error(`${(e as Error).message}\n`)
    return 1
  }
  writeFileSync(ruta, sql)
  // Control de cordura antes de mostrar nada: el archivo tiene el hash y no la contraseña.
  const escrito = readFileSync(ruta, 'utf8')
  if (escrito.includes(contrasena.valor) || !escrito.includes(contrasena.hash)) throw new Error('La migración no quedó como se esperaba.')

  const archivo = relative(entorno.dirBase, ruta)
  escribir(`\nMigración escrita: ${archivo}\n\n`)
  escribir(
    recuadro([
      opciones.nueva ? 'Nueva contraseña inicial del admin por defecto:' : `Contraseña inicial del admin por defecto (${email}):`,
      '',
      `    ${contrasena.valor}`,
      '',
      'Guardala ahora en tu gestor de contraseñas.',
      'No la pegues en el chat del agente.',
      'No se guarda en ningún lado: este es el único momento en que se ve.',
      'Se cambia en el primer ingreso. Si la perdés antes de entrar:',
      '  npm run db:initial-admin -- --nueva',
    ]),
  )
  escribir(
    `\nCommiteá ${archivo} (y migrations/meta/) y pusheá a develop: migrate la aplica en dev y el pase a prod, en prod.\n` +
      'Al agente decile solo que la guardaste.\n',
  )
  return 0
}

async function main(): Promise<void> {
  const dirBase = fileURLToPath(new URL('..', import.meta.url))
  const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null
  try {
    process.exitCode = await ejecutar({
      args: process.argv.slice(2),
      esTTY: Boolean(process.stdout.isTTY),
      dirBase,
      generarMigracion: (nombre) => generarMigracionConDrizzle(dirBase, nombre),
      preguntar: async (pregunta) => {
        if (!rl) throw new Error('No hay una terminal para preguntar el mail: pasalo con -- --email <mail>.')
        return rl.question(pregunta)
      },
      escribir: (texto) => process.stdout.write(texto),
      error: (texto) => process.stderr.write(texto),
    })
  } finally {
    rl?.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
