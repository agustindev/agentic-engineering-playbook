// `wrangler dev` with Hyperdrive pointing at Neon from the local machine.
// @starter/db resolves the connection (database/.env.local, written by `npm run db:env`)
// and it's passed to wrangler in the variable it reads for the HYPERDRIVE binding. Nothing is written to any file.
// The Neon Auth URL comes from the same .env.local (NEON_AUTH_BASE_URL), so database and auth are always from the same branch.
import { spawn } from 'node:child_process'
import { directUrl } from '@starter/db/local-env'

let url
try {
  url = directUrl()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

// .dev.vars can override it by hand; otherwise the branch's is used.
const authUrl = process.env.NEON_AUTH_BASE_URL
// Always APP_ENV=local: otherwise wrangler dev takes the "prod" from the wrangler.jsonc root and /health lies.
// Empty SENTRY_DSN: locally Sentry sends nothing.
const vars = ['--var', 'APP_ENV:local', '--var', 'SENTRY_DSN:', ...(authUrl ? ['--var', `NEON_AUTH_URL:${authUrl}`] : [])]

const child = spawn('npx', ['--no-install', 'wrangler', 'dev', ...vars, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: url },
})
child.on('exit', (code) => process.exit(code ?? 0))
