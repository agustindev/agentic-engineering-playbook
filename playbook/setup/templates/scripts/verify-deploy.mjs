#!/usr/bin/env node
// Checks that an environment is healthy after a deploy (guidelines, sections 3.10 and 8.7).
//
//   node scripts/verify-deploy.mjs <dev|prod> [--version X.Y.Z] [--minutes N]
//
// Reads the URLs from infra.properties: `worker.<app>.url` (prod) or `worker.<app>.dev_url` (dev, the `dev`
// Worker Preview). The api must answer `GET /health` with ok, the requested `env` and, if --version is given,
// `version.app` equal to that version. Every other app must answer 200 on `/`. Workers Builds deploys in parallel
// with CI, so it retries every 15 seconds for up to N minutes (10 by default). Exits with 1 if it never succeeds.
// Used by the CI `release-checks` job (dev runs the version going to prod) and the `release` workflow (prod is fine).
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const env = args[0]
const option = (name) => {
  const i = args.indexOf(name)
  return i === -1 ? undefined : args[i + 1]
}
const version = option('--version')
const minutes = Number(option('--minutes') ?? 10)
const fail = (msg) => {
  console.error(`::error::verify-deploy: ${msg}`)
  process.exit(1)
}

if (env !== 'dev' && env !== 'prod') fail('uso: node scripts/verify-deploy.mjs <dev|prod> [--version X.Y.Z] [--minutes N]')
const file = `${root}/infra.properties`
if (!existsSync(file)) fail('falta infra.properties en la raíz del repo.')

const props = Object.fromEntries(
  readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const key = env === 'prod' ? 'url' : 'dev_url'
const apps = Object.entries(props)
  .map(([k, v]) => [k.match(new RegExp(`^worker\\.([\\w-]+)\\.${key}$`))?.[1], v.replace(/\/+$/, '')])
  .filter(([app, url]) => app && url)
if (!apps.some(([app]) => app === 'api')) fail(`infra.properties no tiene worker.api.${key}.`)
// A URL with placeholders (`<producto>`, `<subdominio>`…) hasn't been filled in yet: no point in waiting.
const unfilled = apps.filter(([, url]) => url.includes('<') || url.includes('>'))
if (unfilled.length) {
  fail(
    `infra.properties tiene URLs sin completar: ${unfilled.map(([app]) => `worker.${app}.${key}`).join(', ')}. ` +
      'Reemplazá los <…> por los valores reales.',
  )
}

const get = async (url) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'verify-deploy' } })
    const text = await res.text()
    return { status: res.status, text }
  } catch (error) {
    return { status: 0, text: String(error) }
  }
}

let last = ''
const deadline = Date.now() + minutes * 60_000
while (true) {
  const problems = []
  for (const [app, url] of apps) {
    if (app === 'api') {
      const { status, text } = await get(`${url}/health`)
      last = text.slice(0, 500)
      let health
      try {
        health = JSON.parse(text)
      } catch {
        problems.push(`api /health respondió ${status} sin JSON`)
        continue
      }
      if (!health.ok) problems.push(`api /health no está ok (${status})`)
      if (health.env !== env) problems.push(`api /health dice env "${health.env}", no "${env}"`)
      if (version && health.version?.app !== version) problems.push(`api corre ${health.version?.app ?? '?'}, no ${version}`)
    } else {
      const { status } = await get(`${url}/`)
      if (status < 200 || status >= 300) problems.push(`${app} respondió ${status}`)
    }
  }
  if (problems.length === 0) {
    console.log(`verify-deploy: ${env} sano${version ? ` en v${version}` : ''} (${apps.map(([a]) => a).join(', ')}). /health: ${last}`)
    process.exit(0)
  }
  if (Date.now() > deadline) fail(`${env} no quedó sano en ${minutes} minutos: ${problems.join('; ')}. Último /health: ${last}`)
  console.log(`verify-deploy: esperando a ${env}: ${problems.join('; ')}`)
  await new Promise((r) => setTimeout(r, 15_000))
}
