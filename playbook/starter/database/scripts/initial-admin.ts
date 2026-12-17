// Default admin (guidelines, section 5.7): generates the admin's initial password and writes the migration that
// creates the account with its hash. Runs once per project, at bootstrap, and THE PERSON runs it in their terminal,
// never the agent: it is the only time the password shows up anywhere.
//
//   npm run db:initial-admin                          → asks for the admin's email
//   npm run db:initial-admin -- --email <mail>
//   npm run db:initial-admin -- --nueva               → another initial password, if it was lost before the first login
//
// What it does:
// 1. Generates a random 24-character password (`crypto.randomInt`, alphabet without ambiguous characters) and its
//    hash in Better Auth's format, the one Neon Auth stores: scrypt N=16384, r=16, p=1, 64 bytes, "<salt>:<key>".
// 2. Creates a custom migration with drizzle-kit (`generate --custom --name admin_por_defecto`, so it lands in the
//    journal) and fills it with idempotent SQL: the account in neon_auth, the profile with
//    `must_change_password = true` and the `admin` role, with a fixed id (UUID v7) that is the same in every environment.
// 3. Shows the password ONCE. It never writes it to a file or logs it.
//
// Once only: if a `*_admin_por_defecto.sql` migration already exists, it refuses. With `--nueva` it writes another
// migration that changes that account's hash only if the admin has not logged in yet (`must_change_password` still true).
import { spawnSync } from 'node:child_process'
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** Letters and digits without the ones that get confused when read or copied by hand: 0/O/o, 1/l/I. */
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
export const PASSWORD_LENGTH = 24
export const MIGRATION_NAME = 'admin_por_defecto'
export const NEW_PASSWORD_MIGRATION_NAME = 'admin_nueva_contrasena'

/** Better Auth's scrypt parameters (`@better-auth/utils/password`). `maxmem` computed as Better Auth does. */
const SCRYPT = { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 } as const
const KEY_LENGTH = 64

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/

/** Random 24-character password from the alphabet, using `crypto.randomInt` (no modulo bias). */
export function generatePassword(): string {
  let password = ''
  for (let i = 0; i < PASSWORD_LENGTH; i++) password += ALPHABET[randomInt(ALPHABET.length)]
  return password
}

/**
 * Hash in Better Auth's format: `<salt hex>:<key hex>`. The salt is the hex string of 16 random bytes, and scrypt
 * gets that string (not the bytes), as Better Auth does.
 */
export function hashPassword(password: string, salt: string = randomBytes(16).toString('hex')): string {
  const key = scryptSync(password.normalize('NFKC'), salt, KEY_LENGTH, SCRYPT)
  return `${salt}:${key.toString('hex')}`
}

/** Checks a password against a Better Auth hash (the one this script writes or the one Neon Auth stores). */
export function verifyPassword(hash: string, password: string): boolean {
  const [salt, key] = hash.split(':')
  if (!salt || !key) throw new Error('Hash inválido: se espera "<sal hex>:<clave hex>"')
  const computed = Buffer.from(hashPassword(password, salt).split(':')[1]!, 'hex')
  const expected = Buffer.from(key, 'hex')
  return computed.length === expected.length && timingSafeEqual(computed, expected)
}

/** UUID v7 (guidelines, section 6: ids that cannot be guessed and sort by date). */
export function uuidV7(now: number = Date.now()): string {
  const bytes = randomBytes(16)
  bytes.writeUIntBE(now, 0, 6)
  bytes[6] = (bytes[6]! & 0x0f) | 0x70
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Lowercase email (Better Auth stores them that way). Rejects anything that does not look like an email, quotes included. */
export function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase()
  if (!EMAIL.test(normalized)) throw new Error(`"${email}" no parece un mail válido.`)
  return normalized
}

function validateInputs(id: string, hash: string): void {
  if (!new RegExp(`^${UUID.source}$`).test(id)) throw new Error(`id inválido: ${id}`)
  if (!/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(hash)) throw new Error('hash inválido: se espera "<32 hex>:<128 hex>"')
}

/**
 * SQL of the default admin migration. Idempotent: if the account, profile or role already exist it leaves them
 * alone, so it never overwrites a password that was already changed. Without Neon Auth (the CI Postgres) it warns
 * and moves on. The neon_auth columns are the ones already tested against Neon Auth.
 */
export function defaultAdminSql({ id, email, hash }: { id: string; email: string; hash: string }): string {
  validateInputs(id, hash)
  const mail = normalizeEmail(email)
  return `-- Default admin (guidelines, section 5.7), generated with \`npm run db:initial-admin\`. Do not edit.
-- Initial password generated with db:initial-admin; it is changed on first login. Only its hash goes here, in
-- Better Auth's format (scrypt N=16384, r=16, p=1, 64 bytes: "<salt hex>:<key hex>").
-- Idempotent: if the account, profile or role already exist, it leaves them alone. Without Neon Auth (the CI
-- Postgres) it skips the account and moves on with a notice. Fixed id, the same in every environment.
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
SELECT '${id}', r."id", 'migration:${MIGRATION_NAME}' FROM "roles" r WHERE r."key" = 'admin'
ON CONFLICT DO NOTHING;
`
}

/**
 * SQL for `--nueva`: another hash for the same account, only if the admin has not logged in yet (the flag is still
 * true). Where the password was already changed, it touches nothing.
 */
export function newPasswordSql({ id, hash }: { id: string; hash: string }): string {
  validateInputs(id, hash)
  return `-- New initial password for the default admin (guidelines, section 5.7), generated with
-- \`npm run db:initial-admin -- --nueva\` because the previous one was lost before the first login. Do not edit.
-- Initial password generated with db:initial-admin; it is changed on first login. Only its hash goes here (Better Auth).
-- It only changes the hash if the admin has not logged in yet (must_change_password true): if the password was
-- already changed, it touches nothing. Without Neon Auth (the CI Postgres), it moves on with a notice.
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

/** File name of the `<NNNN>_<name>.sql` migration in the folder, or `null`. */
export function findMigration(folder: string, name: string): string | null {
  if (!existsSync(folder)) return null
  return readdirSync(folder).find((file) => file.endsWith(`_${name}.sql`)) ?? null
}

/** The admin id fixed by the `*_admin_por_defecto.sql` migration (the first UUID in the file). */
export function adminIdFromMigration(sql: string): string {
  const id = sql.match(UUID)?.[0]
  if (!id) throw new Error('No encontré el id del admin en la migración del admin por defecto.')
  return id
}

type Journal = { entries: { tag: string }[] }

/**
 * Creates the custom migration with drizzle-kit, so it lands in `migrations/meta/_journal.json`, and returns the
 * `.sql` path. drizzle-kit copies the previous snapshot: a `src/schema/` change without its migration stays pending
 * for the next `npm run db:generate`.
 */
export function generateMigrationWithDrizzle(baseDir: string, name: string): string {
  const drizzleKit = join(dirname(createRequire(join(baseDir, 'package.json')).resolve('drizzle-kit')), 'bin.cjs')
  const result = spawnSync(process.execPath, [drizzleKit, 'generate', '--custom', '--name', name], {
    cwd: baseDir,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  if (result.status !== 0) throw new Error('drizzle-kit no pudo crear la migración (mirá el error de arriba).')

  const journal = JSON.parse(readFileSync(join(baseDir, 'migrations', 'meta', '_journal.json'), 'utf8')) as Journal
  const last = journal.entries.at(-1)
  if (!last?.tag.endsWith(`_${name}`)) throw new Error(`drizzle-kit no dejó la migración ${name} en el journal.`)
  return join(baseDir, 'migrations', `${last.tag}.sql`)
}

export type Environment = {
  args: string[]
  /** stdout is a terminal: otherwise an agent or a script is running it, and no password is shown. */
  isTTY: boolean
  /** The `database/` folder (where `migrations/` and `drizzle.config.ts` live). */
  baseDir: string
  generateMigration: (name: string) => string
  ask: (question: string) => Promise<string>
  write: (text: string) => void
  error: (text: string) => void
}

const NO_TTY = `db:initial-admin lo corre la persona en su terminal, no el agente: muestra la contraseña inicial del admin
una sola vez, y el agente nunca la tiene que ver. Si sos un agente, pedile a la persona que corra
\`npm run db:initial-admin\` en su terminal y que te confirme cuando la haya guardado.
`

const HELP = `Uso: npm run db:initial-admin [-- --email <mail>] [-- --nueva]
  --email <mail>   mail del admin por defecto (si no, lo pregunta)
  --nueva          otra contraseña inicial para el admin que ya existe, si se perdió antes del primer ingreso
`

type Options = { email?: string; newPassword: boolean; help: boolean }

function parseArgs(args: string[]): Options {
  const options: Options = { newPassword: false, help: false }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '--nueva') options.newPassword = true
    else if (arg === '--help' || arg === '-h') options.help = true
    else if (arg === '--email') options.email = args[++i] ?? ''
    else if (arg.startsWith('--email=')) options.email = arg.slice('--email='.length)
    else throw new Error(`Opción desconocida: ${arg}`)
  }
  return options
}

/** The box with the password. It is the only thing that shows it, and only once. */
export function box(lines: string[]): string {
  const width = Math.max(...lines.map((l) => l.length)) + 4
  const border = '─'.repeat(width)
  const body = lines.map((l) => `│  ${l.padEnd(width - 4)}  │`).join('\n')
  return `┌${border}┐\n${body}\n└${border}┘\n`
}

/** The whole command: the terminal, drizzle-kit and the output come in `env`; it only writes to `baseDir/migrations`. Returns the exit code. */
export async function run(env: Environment): Promise<number> {
  const { write, error } = env
  if (!env.isTTY) {
    error(NO_TTY)
    return 1
  }
  let options: Options
  try {
    options = parseArgs(env.args)
  } catch (e) {
    error(`${(e as Error).message}\n${HELP}`)
    return 1
  }
  if (options.help) {
    write(HELP)
    return 0
  }

  const migrationsDir = join(env.baseDir, 'migrations')
  const existing = findMigration(migrationsDir, MIGRATION_NAME)
  const password = { value: '', hash: '' }
  const newPassword = () => {
    password.value = generatePassword()
    password.hash = hashPassword(password.value)
    return password.hash
  }
  let sql: string
  let name: string
  let email: string | undefined

  if (options.newPassword) {
    if (!existing) {
      error(
        `No hay una migración *_${MIGRATION_NAME}.sql: el admin por defecto todavía no existe. Corré \`npm run db:initial-admin\` sin --nueva.\n`,
      )
      return 1
    }
    const id = adminIdFromMigration(readFileSync(join(migrationsDir, existing), 'utf8'))
    sql = newPasswordSql({ id, hash: newPassword() })
    name = NEW_PASSWORD_MIGRATION_NAME
  } else {
    if (existing) {
      error(
        `Ya existe migrations/${existing}: el admin por defecto se crea una sola vez, y una migración ya escrita no se edita.\n` +
          '- Si perdiste la contraseña antes del primer ingreso: `npm run db:initial-admin -- --nueva` (otra contraseña,\n' +
          '  que solo se aplica donde el admin todavía no entró).\n' +
          '- Si el admin ya entró y cambió la contraseña, --nueva no la toca: esa se resetea en Neon Auth.\n',
      )
      return 1
    }
    try {
      email = normalizeEmail(
        options.email ?? (await env.ask('Mail del admin por defecto (mejor uno de rol, como admin@<dominio>): ')),
      )
    } catch (e) {
      error(`${(e as Error).message}\n`)
      return 1
    }
    sql = defaultAdminSql({ id: uuidV7(), email, hash: newPassword() })
    name = MIGRATION_NAME
  }

  let path: string
  try {
    path = env.generateMigration(name)
  } catch (e) {
    error(`${(e as Error).message}\n`)
    return 1
  }
  writeFileSync(path, sql)
  // Sanity check before showing anything: the file has the hash and not the password.
  const written = readFileSync(path, 'utf8')
  if (written.includes(password.value) || !written.includes(password.hash)) throw new Error('La migración no quedó como se esperaba.')

  const file = relative(env.baseDir, path)
  write(`\nMigración escrita: ${file}\n\n`)
  write(
    box([
      options.newPassword ? 'Nueva contraseña inicial del admin por defecto:' : `Contraseña inicial del admin por defecto (${email}):`,
      '',
      `    ${password.value}`,
      '',
      'Guardala ahora en tu gestor de contraseñas.',
      'No la pegues en el chat del agente.',
      'No se guarda en ningún lado: este es el único momento en que se ve.',
      'Se cambia en el primer ingreso. Si la perdés antes de entrar:',
      '  npm run db:initial-admin -- --nueva',
    ]),
  )
  write(
    `\nCommiteá ${file} (y migrations/meta/) y pusheá a develop: migrate la aplica en dev y el pase a prod, en prod.\n` +
      'Al agente decile solo que la guardaste.\n',
  )
  return 0
}

async function main(): Promise<void> {
  const baseDir = fileURLToPath(new URL('..', import.meta.url))
  const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null
  try {
    process.exitCode = await run({
      args: process.argv.slice(2),
      isTTY: Boolean(process.stdout.isTTY),
      baseDir,
      generateMigration: (name) => generateMigrationWithDrizzle(baseDir, name),
      ask: async (question) => {
        if (!rl) throw new Error('No hay una terminal para preguntar el mail: pasalo con -- --email <mail>.')
        return rl.question(question)
      },
      write: (text) => process.stdout.write(text),
      error: (text) => process.stderr.write(text),
    })
  } finally {
    rl?.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
