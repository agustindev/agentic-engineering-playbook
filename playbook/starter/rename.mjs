#!/usr/bin/env node
// Renames the starter once copied into a new project: the package scope (`@starter/*`) and the product
// name (`starter-api`, `starter-prod`…). Works the same on macOS and Linux: it only uses Node.
//
// Usage, from the project root after copying the starter (playbook/starter/STARTER.md):
//   node playbook/starter/rename.mjs <scope> <product>
//   node playbook/starter/rename.mjs acme acme        → @acme/api, acme-api, acme-prod…
//
// Options:
//   --dir <folder>    rename in another folder (default: the current one)
//   --dry-run         show which files would change, without writing
//
// What changes:
//   - `@starter/`                          → `@<scope>/`          (packages, imports, scripts, package-lock.json)
//   - `starter-<something>` (api, site, prod…) → `<product>-<something>` (Workers, Neon projects, Hyperdrive)
//   - `"name": "starter"` in the root package.json and package-lock.json → `"name": "<product>"`
//   - `Starter` in the backoffice title → the product name capitalized
// Mentions of "the starter" in comments stay: they tell where the code came from.
// Never touches playbook/, node_modules/, .git/ or build folders.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAME = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/
const IGNORED_DIRS = new Set(['node_modules', '.git', 'playbook', 'dist', '.wrangler', '.turbo', '.neon'])
const EXTENSIONS = /\.(ts|tsx|js|mjs|cjs|vue|json|jsonc|html|css|md|sql|sh|example|yml|yaml)$/

function usage(message) {
  if (message) console.error(`Error: ${message}\n`)
  console.error('Uso: node playbook/starter/rename.mjs <scope> <producto> [--dir <carpeta>] [--dry-run]')
  console.error('     <scope> y <producto>: minúsculas, números y guiones; empiezan con letra (ej. acme).')
  process.exit(1)
}

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const dirIndex = args.indexOf('--dir')
const dir = resolve(dirIndex >= 0 ? (args[dirIndex + 1] ?? usage('falta la carpeta de --dir')) : process.cwd())
const positionals = args.filter((a, i) => !a.startsWith('--') && (dirIndex < 0 || i !== dirIndex + 1))
const [scope, product] = positionals.map((a) => a.replace(/^@/, ''))

if (!scope || !product) usage('faltan argumentos')
if (!NAME.test(scope)) usage(`scope inválido: ${scope}`)
if (!NAME.test(product)) usage(`producto inválido: ${product}`)

// The playbook's starter is the template: it's never renamed in place.
const template = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '')
if (dir === template || dir.startsWith(`${template}${sep}`)) {
  usage('esta es la plantilla de playbook/starter. Corré el script desde la raíz del proyecto, después de copiar el starter.')
}
try {
  JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
} catch {
  usage(`no hay un package.json en ${dir}: ¿copiaste el starter? (cp -R playbook/starter/. .)`)
}

const ProductName = product.charAt(0).toUpperCase() + product.slice(1)

/** Replacements in order. The scope goes first so the product rule doesn't catch `@starter/api`. */
const replacements = [
  [/@starter\//g, `@${scope}/`],
  [/\bstarter-(?=[a-z])/g, `${product}-`],
  [/"name": "starter"/g, `"name": "${product}"`],
  [/· Starter\b/g, `· ${ProductName}`],
]

function* files(folder) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    const info = statSync(path)
    if (info.isDirectory()) {
      if (!IGNORED_DIRS.has(name)) yield* files(path)
    } else if (EXTENSIONS.test(name) || name.startsWith('.env') || name === '.dev.vars.example') {
      yield path
    }
  }
}

let changed = 0
for (const path of files(dir)) {
  // The starter's script and guide, if copied to the root, are left alone.
  if (relative(dir, path) === 'rename.mjs' || relative(dir, path) === 'STARTER.md') continue
  const before = readFileSync(path, 'utf8')
  const after = replacements.reduce((text, [pattern, value]) => text.replace(pattern, value), before)
  if (after === before) continue
  changed++
  console.log(`${dryRun ? '[dry-run] ' : ''}${relative(dir, path)}`)
  if (!dryRun) writeFileSync(path, after)
}

console.log(`\n${changed} archivo(s) ${dryRun ? 'cambiarían' : 'renombrados'}: @starter → @${scope}, starter-* → ${product}-*.`)
if (!dryRun) console.log('Siguiente: npm install && npm run build && npm test')
