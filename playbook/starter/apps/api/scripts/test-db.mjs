// Runs the API tests against an ephemeral Neon branch (guidelines, section 10):
// creates it from the .neon branch (dev, never production), applies the migrations (test/global-setup.ts),
// runs vitest and deletes it at the end. If the process is interrupted, the branch expires on its own in an hour.
// With TEST_DATABASE_URL already set (e.g. in CI), it uses that database and creates nothing.
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadLocalEnv } from '@starter/db/local-env'

const dbDir = fileURLToPath(new URL('../../../database', import.meta.url))
const vitestArgs = ['--no-install', 'vitest', 'run', ...process.argv.slice(2)]

function runVitest(env) {
  const result = spawnSync('npx', vitestArgs, { stdio: 'inherit', env: { ...process.env, ...env } })
  return result.status ?? 1
}

if (process.env.TEST_DATABASE_URL) process.exit(runVitest({}))

loadLocalEnv()
const parent = process.env.NEON_BRANCH
if (!parent || /production/i.test(parent)) {
  console.error('test:db necesita que .neon apunte a la rama dev (NEON_BRANCH en database/.env.local), nunca a production.')
  process.exit(1)
}

const neon = (...args) => execFileSync('neon', args, { cwd: dbDir, encoding: 'utf8' }).trim()
const name = `test-api-${Date.now()}`
const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()

console.log(`Creando la rama efímera ${name} desde ${parent} (vence ${expiresAt})…`)
neon('branches', 'create', '--name', name, '--parent', parent, '--expires-at', expiresAt, '--no-secrets', '--output', 'json')

let code = 1
try {
  const url = neon('connection-string', name)
  code = runVitest({ TEST_DATABASE_URL: url, TEST_DATABASE_BRANCH: name })
} finally {
  console.log(`Borrando la rama ${name}…`)
  try {
    neon('branches', 'delete', name)
  } catch (error) {
    console.error(`No se pudo borrar la rama ${name}; vence sola a las ${expiresAt}.`, error.message)
  }
}
process.exit(code)
