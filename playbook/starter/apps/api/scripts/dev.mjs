// `wrangler dev` con Hyperdrive apuntando a Neon desde la máquina.
// La conexión la resuelve @starter/db (packages/db/.env.local, que deja `npm run db:env`)
// y se le pasa a wrangler en la variable que lee para el binding HYPERDRIVE. No se escribe en ningún archivo.
// La URL de Neon Auth sale del mismo .env.local (NEON_AUTH_BASE_URL), así base y auth son siempre de la misma rama.
import { spawn } from 'node:child_process'
import { urlDirecta } from '@starter/db/local-env'

let url
try {
  url = urlDirecta()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

// .dev.vars puede pisarla a mano; si no, va la de la rama.
const authUrl = process.env.NEON_AUTH_BASE_URL
// APP_ENV=local siempre: si no, wrangler dev toma el "prod" de la raíz del wrangler.jsonc y /health miente.
// SENTRY_DSN vacía: en local Sentry no manda nada.
const vars = ['--var', 'APP_ENV:local', '--var', 'SENTRY_DSN:', ...(authUrl ? ['--var', `NEON_AUTH_URL:${authUrl}`] : [])]

const child = spawn('npx', ['--no-install', 'wrangler', 'dev', ...vars, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: url },
})
child.on('exit', (code) => process.exit(code ?? 0))
