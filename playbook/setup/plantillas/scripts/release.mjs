#!/usr/bin/env node
// Versiones del producto (guidelines, sección 8.7). Una versión es un pase a prod: el PR `develop → main`.
//
//   npm run release        (o `pnpm release`) En develop: calcula la versión nueva, la escribe en el package.json
//                          de la raíz y en CHANGELOG.md, commitea `chore(release): vX.Y.Z`, pushea develop y abre
//                          (o actualiza) el PR develop → main con el changelog y los issues de Linear que lleva.
//   node scripts/release.mjs --check   CI del PR a main: la versión de package.json es mayor que el último tag
//                                      y CHANGELOG.md tiene su sección.
//   node scripts/release.mjs --notes   Imprime la sección del CHANGELOG de la versión actual (el workflow
//                                      `release` la usa para el Release de GitHub).
//
// Cuánto sube (Conventional Commits, mirando los commits de develop que no están en main):
// `!` o BREAKING CHANGE → major; algún `feat` → minor; si no → patch. La primera versión es 1.0.0.
// Solo usa node, git y gh: funciona igual con npm y con pnpm.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const run = (cmd, args) =>
  execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const fail = (msg) => {
  console.error(`release: ${msg}`)
  process.exit(1)
}

const FIRST_VERSION = '1.0.0'
const CHANGELOG = `${root}/CHANGELOG.md`
const PACKAGE = `${root}/package.json`
const LOCKFILE = `${root}/package-lock.json`
const HEADER =
  '# Changelog\n\nCada versión es un pase a prod (PR `develop → main`, guidelines, sección 8.7). Lo escribe `npm run release` (o `pnpm release`).\n'

// El comando para correr esto en el proyecto, según el gestor (lo decide el lockfile, como los workflows).
const RELEASE_CMD = existsSync(`${root}/pnpm-lock.yaml`) ? 'pnpm release' : 'npm run release'

const parse = (v) => v.replace(/^v/, '').split('.').map(Number)
const greater = (a, b) => {
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
const currentVersion = () => readJson(PACKAGE).version

/** Último tag de versión (`vX.Y.Z`) del repo, o null si todavía no hay ninguno. */
function lastTag() {
  const tags = git('tag', '--list', 'v*', '--sort=-v:refname')
    .split('\n')
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
  return tags[0] ?? null
}

/** Secciones `## vX.Y.Z (fecha)` del CHANGELOG, en orden, sin el encabezado. */
function changelogSections() {
  if (!existsSync(CHANGELOG)) return []
  const text = readFileSync(CHANGELOG, 'utf8')
  const start = text.search(/^## v\d/m)
  if (start === -1) return []
  return text
    .slice(start)
    .split(/^(?=## v\d)/m)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({ version: s.match(/^## v(\d+\.\d+\.\d+)/)?.[1], text: s }))
}

/** Cuerpo de la sección de una versión, sin el título; null si no está. */
function changelogSection(version) {
  const section = changelogSections().find((s) => s.version === version)
  return section ? section.text.slice(section.text.indexOf('\n') + 1).trim() : null
}

/** Clave del team de Linear (`linear.team` de infra.properties), para listar los issues que van a prod. */
function linearTeamKey() {
  const file = `${root}/infra.properties`
  if (!existsSync(file)) return null
  const line = readFileSync(file, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('linear.team='))
  const key = line?.slice('linear.team='.length).trim()
  return key && /^[A-Z][A-Z0-9]*$/.test(key) ? key : null
}

if (process.argv.includes('--notes')) {
  const notes = changelogSection(currentVersion())
  if (!notes) fail(`CHANGELOG.md no tiene la sección de v${currentVersion()}`)
  console.log(notes)
  process.exit(0)
}

if (process.argv.includes('--check')) {
  const version = currentVersion()
  const tag = lastTag()
  if (!version) fail(`package.json no tiene "version": corré \`${RELEASE_CMD}\` en develop.`)
  if (tag && !greater(version, tag)) {
    fail(`la versión ${version} no es mayor que la última (${tag}). Corré \`${RELEASE_CMD}\` en develop.`)
  }
  if (!changelogSection(version)) fail(`CHANGELOG.md no tiene la sección "## v${version}". Corré \`${RELEASE_CMD}\` en develop.`)
  console.log(`release: v${version} (última: ${tag ?? 'ninguna'}) ✔`)
  process.exit(0)
}

// ── npm run release (o pnpm release) ──

if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'develop') fail('se corre en la rama develop.')
if (git('status', '--porcelain')) fail('hay cambios sin commitear.')
git('fetch', '--quiet', '--tags', 'origin', 'develop', 'main')
if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/develop')) {
  fail('develop no está igual a origin/develop: hacé pull o push primero.')
}

/**
 * Desde dónde contar lo nuevo: el último commit `chore(release): vX.Y.Z` de develop cuya versión ya tiene
 * tag (salió a prod). No alcanza con `origin/main..HEAD`: si un PR a main se mergeó con squash o rebase, los
 * commits de develop nunca quedan en la historia de main y se volverían a contar. Sin versión publicada,
 * origin/main. Lo que ya está en main se excluye igual (`^origin/main`).
 */
function releasedBase() {
  const tags = new Set(git('tag', '--list', 'v*').split('\n'))
  const releases = git('log', '--first-parent', '--format=%H %s', '--grep=^chore(release): v', 'HEAD').split('\n')
  for (const line of releases.filter(Boolean)) {
    const [hash, , version] = line.split(' ')
    if (tags.has(version)) return hash
  }
  return 'origin/main'
}

// Commits que van a prod: los de develop desde la última versión publicada que no están en main, sin
// merges ni releases anteriores.
const SEP = '\u001f'
const commits = git('log', '--no-merges', `--format=%s${SEP}%b${SEP}%h%x1e`, `${releasedBase()}..HEAD`, '^origin/main')
  .split('\u001e')
  .map((c) => c.trim())
  .filter(Boolean)
  .map((c) => {
    const [subject, body, hash] = c.split(SEP)
    return { subject: subject.trim(), body: body.trim(), hash: hash.trim() }
  })
  .filter((c) => !c.subject.startsWith('chore(release)'))
if (commits.length === 0) fail('develop no tiene nada nuevo respecto de main.')

const tag = lastTag()
let version
if (!tag) {
  version = FIRST_VERSION
} else {
  const [major, minor, patch] = parse(tag)
  const breaking = commits.some((c) => /^\w+(\(.+\))?!:/.test(c.subject) || /BREAKING CHANGE/.test(c.body))
  const feat = commits.some((c) => /^feat(\(.+\))?!?:/.test(c.subject))
  version = breaking ? `${major + 1}.0.0` : feat ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`
}

const groups = [
  ['Nuevo', (s) => /^feat/.test(s)],
  ['Arreglos', (s) => /^fix/.test(s)],
  ['Otros cambios', () => true],
]
const used = new Set()
const sections = groups
  .map(([title, match]) => {
    const items = commits.filter((c) => !used.has(c) && match(c.subject))
    items.forEach((c) => used.add(c))
    return items.length ? `### ${title}\n\n${items.map((c) => `- ${c.subject} (${c.hash})`).join('\n')}` : ''
  })
  .filter(Boolean)
  .join('\n\n')

// Issues de Linear que nombran los commits (ej. ABC-123). En el PR van con `Fixes`, para que Linear los
// pase a Hecho cuando el PR se mergea a main (guidelines, sección 18.2).
const team = linearTeamKey()
const issues = team
  ? [...new Set(commits.flatMap((c) => `${c.subject}\n${c.body}`.match(new RegExp(`\\b${team}-\\d+\\b`, 'g')) ?? []))]
  : []

// Fecha local, no UTC.
const d = new Date()
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const entry = `## v${version} (${today})\n\n${sections}`
// Las secciones de versiones que nunca salieron (un release anterior sin mergear) se reemplazan.
const released = changelogSections().filter((s) => tag && s.version && !greater(s.version, tag))
writeFileSync(CHANGELOG, `${HEADER}\n${[entry, ...released.map((s) => s.text)].join('\n\n')}\n`)

const pkg = readJson(PACKAGE)
pkg.version = version
writeJson(PACKAGE, pkg)
const files = ['package.json', 'CHANGELOG.md']
if (existsSync(LOCKFILE)) {
  const lock = readJson(LOCKFILE)
  lock.version = version
  if (lock.packages?.['']) lock.packages[''].version = version
  writeJson(LOCKFILE, lock)
  files.push('package-lock.json')
}

git('add', ...files)
if (git('diff', '--cached', '--name-only')) {
  git('commit', '--quiet', '-m', `chore(release): v${version}`)
  git('push', '--quiet', 'origin', 'develop')
}

const title = `release: v${version}`
const issuesText = issues.length ? `\n\n### Issues\n\n${issues.map((id) => `Fixes ${id}`).join('\n')}` : ''
const body = `Pase a prod de **v${version}**. Al mergear, el workflow \`release\` crea el tag \`v${version}\` y su Release en GitHub.\n\n${sections}${issuesText}`
const open = run('gh', ['pr', 'list', '--base', 'main', '--head', 'develop', '--state', 'open', '--json', 'number', '--jq', '.[0].number'])
if (open) {
  run('gh', ['pr', 'edit', open, '--title', title, '--body', body])
  console.log(`release: v${version} lista; PR #${open} actualizado.`)
} else {
  const url = run('gh', ['pr', 'create', '--base', 'main', '--head', 'develop', '--title', title, '--body', body])
  console.log(`release: v${version} lista; PR ${url}`)
}
