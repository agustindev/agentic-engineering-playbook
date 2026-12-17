import { Hono } from 'hono'
import { connectDb, ping } from '@starter/db'
import { hyperdriveConnectionString } from '@starter/db/hono'
import type { AppEnv } from '../lib/env.ts'
import { log } from '../lib/logger.ts'
import { neonProjectByAuthUrl, neonProjectById, type NeonProject } from '../lib/neon.ts'
// Product version (guidelines, section 8.7): written by `npm run release` into the root package.json.
import rootPackage from '../../../../package.json' with { type: 'json' }

const APP_VERSION = (rootPackage as { version?: string }).version ?? null

// Health check controller (guidelines, section 3.10). Mounted at the root (`GET /health`), not under /v1:
// no auth, no sensitive data and no /v1, because the health check cron and people query it.
// Probes each dependency minimally and with a timeout. Responds 200 if all work and 503 with details
// if any fails. Says what's running and against what:
// - `env`: the Worker's environment (prod or dev).
// - `version`: `app` is the product version (GitHub tag vX.Y.Z, section 8.7); `id` and `created`
//   are from the Worker version in Cloudflare (the id is the Sentry release and works with `wrangler rollback`).
// - `checks.db` and `checks.auth`: the Neon project (<producto>-prod or <producto>-dev, lib/neon.ts) of the database and of Neon Auth.
//   The database's is reported by the database itself. If it doesn't match `env`, the check fails: dev against the
//   prod database (or vice versa) counts as down.
// It also probes the `starter-site` and `starter-backoffice` Workers (service bindings SITE and BACKOFFICE) and returns
// each one's HTTP status: that way a single Sentry uptime monitor on /health covers all three apps.
// Locally they aren't probed, because those Workers don't run alongside `wrangler dev`.

const TIMEOUT_MS = 5_000

type Check = { ok: boolean; ms: number; status?: number; error?: string } & Record<string, unknown>

/** Error from a probe that did respond: keeps the HTTP status to show it in the details. */
class HttpCheckError extends Error {
  constructor(readonly status: number) {
    super(`respondió ${status}`)
  }
}

/**
 * Runs a probe with a timeout and measures how long it took. Never throws: if it fails or takes too long, it returns
 * `ok: false`. If the timeout fires, the probe keeps going in `waitUntil` so it can close its connection.
 */
async function check(probe: Promise<number | Record<string, unknown> | void>, waitUntil: (p: Promise<unknown>) => void): Promise<Check> {
  const start = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout de ${TIMEOUT_MS} ms`)), TIMEOUT_MS)
  })
  try {
    const status = await Promise.race([probe, timeout])
    const ms = Date.now() - start
    if (typeof status === 'number') return { ok: true, ms, status }
    return { ok: true, ms, ...status }
  } catch (error) {
    waitUntil(probe.catch(() => {}))
    log.error('health_dependency_down', { error: error instanceof Error ? error.message : String(error) })
    return { ok: false, ms: Date.now() - start, ...(error instanceof HttpCheckError ? { status: error.status } : {}) }
  } finally {
    clearTimeout(timer)
  }
}

/** Neon project data shown by /health (no ids: the name is enough to read it). */
function describeProject(project: NeonProject | undefined) {
  return project ? { project: project.name, env: project.env } : { project: null, env: null }
}

/** Neon Auth answers `GET <url>/ok` without credentials. Without a 2xx, the probe fails. */
async function probeAuth(authUrl: string): Promise<number> {
  const res = await fetch(`${authUrl.replace(/\/+$/, '')}/ok`, { headers: { 'user-agent': 'starter-health' } })
  await res.body?.cancel()
  if (!res.ok) throw new HttpCheckError(res.status)
  return res.status
}

/** Project of the Auth URL; a malformed URL doesn't throw, it just has no project. */
function safeProject(authUrl: string): NeonProject | undefined {
  try {
    return neonProjectByAuthUrl(authUrl)
  } catch {
    return undefined
  }
}

/** Requests another Worker's home page through its service binding. Without a 2xx, the probe fails. */
async function probeWorker(worker: Fetcher, url: string): Promise<number> {
  const res = await worker.fetch(url, { headers: { 'user-agent': 'starter-health' } })
  await res.body?.cancel()
  if (!res.ok) throw new HttpCheckError(res.status)
  return res.status
}

export const healthRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const waitUntil = (p: Promise<unknown>) => c.executionCtx.waitUntil(p)

  const env = c.env.APP_ENV ?? 'local'
  // Locally neither site nor backoffice run: only the database is probed.
  const workers = env === 'local' ? {} : { site: c.env.SITE, backoffice: c.env.BACKOFFICE }

  // All probes in parallel: /health takes as long as the slowest one, not the sum.
  const authUrl = c.env.NEON_AUTH_URL
  const [db, auth, workerChecks] = await Promise.all([
    check(
      (async () => {
        const { db, close } = await connectDb(hyperdriveConnectionString(c.env))
        try {
          const identity = await ping(db)
          const project = neonProjectById(identity.projectId)
          // Branch name if it's the project's branch; otherwise (an ephemeral test branch), its id.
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
  // In prod and dev, the database and Auth must belong to that environment's Neon project.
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
