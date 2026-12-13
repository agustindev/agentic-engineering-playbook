import { Hono } from 'hono'
import { connectDb, ping } from '@starter/db'
import { hyperdriveConnectionString } from '@starter/db/hono'
import type { AppEnv } from '../lib/env.ts'
import { log } from '../lib/logger.ts'
import { neonProjectByAuthUrl, neonProjectById, type NeonProject } from '../lib/neon.ts'
// Versión del producto (guidelines, sección 8.7): la escribe `npm run release` en el package.json de la raíz.
import rootPackage from '../../../../package.json' with { type: 'json' }

const APP_VERSION = (rootPackage as { version?: string }).version ?? null

// Controller del health check (guidelines, sección 3.10). Se monta en la raíz (`GET /health`), no en /v1:
// sin auth, sin datos sensibles y sin /v1, porque lo consultan el cron de health check y las personas.
// Prueba cada dependencia con lo mínimo y con timeout. Responde 200 si todas andan y 503 con el detalle
// si alguna falla. Dice qué está corriendo y contra qué:
// - `env`: el entorno del Worker (prod o dev).
// - `version`: `app` es la versión del producto (tag vX.Y.Z de GitHub, sección 8.7); `id` y `created`
//   son de la versión del Worker en Cloudflare (el id es el release de Sentry y sirve para `wrangler rollback`).
// - `checks.db` y `checks.auth`: el proyecto de Neon (<producto>-prod o <producto>-dev, lib/neon.ts) de la base y de Neon Auth.
//   El de la base lo informa la propia base. Si no coincide con `env`, la prueba falla: un dev contra la base
//   de prod (o al revés) es una caída.
// También prueba los Workers `starter-site` y `starter-backoffice` (service bindings SITE y BACKOFFICE) y devuelve el
// status HTTP de cada uno: así un solo monitor de uptime de Sentry sobre /health cubre las tres apps.
// En local no se prueban, porque esos Workers no corren al lado de `wrangler dev`.

const TIMEOUT_MS = 5_000

type Check = { ok: boolean; ms: number; status?: number; error?: string } & Record<string, unknown>

/** Error de una prueba que llegó a responder: guarda el status HTTP para mostrarlo en el detalle. */
class HttpCheckError extends Error {
  constructor(readonly status: number) {
    super(`respondió ${status}`)
  }
}

/**
 * Corre una prueba con timeout y mide cuánto tardó. Nunca tira: si falla o tarda de más, devuelve
 * `ok: false`. Si vence el timeout, la prueba sigue en `waitUntil` para que cierre su conexión.
 */
async function check(probe: Promise<number | Record<string, unknown> | void>, waitUntil: (p: Promise<unknown>) => void): Promise<Check> {
  const inicio = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout de ${TIMEOUT_MS} ms`)), TIMEOUT_MS)
  })
  try {
    const status = await Promise.race([probe, timeout])
    const ms = Date.now() - inicio
    if (typeof status === 'number') return { ok: true, ms, status }
    return { ok: true, ms, ...status }
  } catch (error) {
    waitUntil(probe.catch(() => {}))
    log.error('health_dependencia_caida', { error: error instanceof Error ? error.message : String(error) })
    return { ok: false, ms: Date.now() - inicio, ...(error instanceof HttpCheckError ? { status: error.status } : {}) }
  } finally {
    clearTimeout(timer)
  }
}

/** Datos del proyecto de Neon que muestra /health (sin ids: el nombre alcanza para leerlo). */
function describeProject(project: NeonProject | undefined) {
  return project ? { project: project.name, env: project.env } : { project: null, env: null }
}

/** Neon Auth responde `GET <url>/ok` sin credenciales. Sin un 2xx, la prueba falla. */
async function probeAuth(authUrl: string): Promise<number> {
  const res = await fetch(`${authUrl.replace(/\/+$/, '')}/ok`, { headers: { 'user-agent': 'starter-health' } })
  await res.body?.cancel()
  if (!res.ok) throw new HttpCheckError(res.status)
  return res.status
}

/** Proyecto de la URL de Auth; una URL mal formada no tira, queda sin proyecto. */
function safeProject(authUrl: string): NeonProject | undefined {
  try {
    return neonProjectByAuthUrl(authUrl)
  } catch {
    return undefined
  }
}

/** Pide la página de inicio de otro Worker por su service binding. Sin un 2xx, la prueba falla. */
async function probeWorker(worker: Fetcher, url: string): Promise<number> {
  const res = await worker.fetch(url, { headers: { 'user-agent': 'starter-health' } })
  await res.body?.cancel()
  if (!res.ok) throw new HttpCheckError(res.status)
  return res.status
}

export const healthRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const waitUntil = (p: Promise<unknown>) => c.executionCtx.waitUntil(p)

  const env = c.env.APP_ENV ?? 'local'
  // En local no corren site ni backoffice: solo se prueba la base.
  const workers = env === 'local' ? {} : { site: c.env.SITE, backoffice: c.env.BACKOFFICE }

  // Todas las pruebas en paralelo: /health tarda lo que la más lenta, no la suma.
  const authUrl = c.env.NEON_AUTH_URL
  const [db, auth, workerChecks] = await Promise.all([
    check(
      (async () => {
        const { db, close } = await connectDb(hyperdriveConnectionString(c.env))
        try {
          const identity = await ping(db)
          const project = neonProjectById(identity.projectId)
          // Nombre de la rama si es la del proyecto; si no (una rama efímera de tests), su id.
          const branch = project && project.branchId === identity.branchId ? project.branch : identity.branchId
          return { database: identity.database, ...describeProject(project), branch }
        } finally {
          waitUntil(close())
        }
      })(),
      waitUntil,
    ),
    check(authUrl ? probeAuth(authUrl) : Promise.reject(new Error('falta NEON_AUTH_URL')), waitUntil).then((result) => ({
      ...result,
      ...describeProject(authUrl ? safeProject(authUrl) : undefined),
    })),
    Promise.all(
      Object.entries(workers).map(async ([name, worker]) => {
        const probe = worker ? probeWorker(worker, `https://${name}/`) : Promise.reject(new Error(`falta el service binding de ${name}`))
        return [name, await check(probe, waitUntil)] as const
      }),
    ),
  ])

  const checks: Record<string, Check> = { db, auth, ...Object.fromEntries(workerChecks) }
  // En prod y dev, la base y Auth tienen que ser del proyecto de Neon de ese entorno.
  if (env === 'prod' || env === 'dev') {
    for (const result of [db, auth]) {
      if (result.ok && result.env !== env) {
        result.ok = false
        result.error = `es de ${String(result.project ?? 'un proyecto desconocido')}, no de ${env}`
      }
    }
  }
  const ok = Object.values(checks).every((result) => result.ok)
  const meta = c.env.CF_VERSION_METADATA
  const version = { app: APP_VERSION, id: meta?.id ?? null, created: meta?.timestamp || null }
  return c.json({ ok, env, version, checks }, ok ? 200 : 503)
})
