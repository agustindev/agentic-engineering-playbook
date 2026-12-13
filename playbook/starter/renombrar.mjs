#!/usr/bin/env node
// Renombra el starter copiado en un proyecto nuevo: el scope de los paquetes (`@starter/*`) y el nombre del
// producto (`starter-api`, `starter-prod`…). Funciona igual en macOS y Linux: solo usa Node.
//
// Uso, desde la raíz del proyecto y después de copiar el starter (playbook/starter/STARTER.md):
//   node playbook/starter/renombrar.mjs <scope> <producto>
//   node playbook/starter/renombrar.mjs acme acme        → @acme/api, acme-api, acme-prod…
//
// Opciones:
//   --dir <carpeta>   renombra en otra carpeta (por defecto, la actual)
//   --dry-run         muestra qué archivos cambiaría, sin escribir
//
// Qué cambia:
//   - `@starter/`                       → `@<scope>/`        (paquetes, imports, scripts, package-lock.json)
//   - `starter-<algo>` (api, site, prod…) → `<producto>-<algo>` (Workers, proyectos de Neon, Hyperdrive)
//   - `"name": "starter"` del package.json y del package-lock.json de la raíz → `"name": "<producto>"`
//   - `Starter` en el título del backoffice → el producto con mayúscula inicial
// Las menciones de “el starter” en los comentarios quedan: cuentan de dónde salió el código.
// Nunca toca playbook/, node_modules/, .git/ ni las carpetas de build.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const NOMBRE = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/
const IGNORADAS = new Set(['node_modules', '.git', 'playbook', 'dist', '.wrangler', '.turbo', '.neon'])
const EXTENSIONES = /\.(ts|tsx|js|mjs|cjs|vue|json|jsonc|html|css|md|sql|sh|example|yml|yaml)$/

function uso(mensaje) {
  if (mensaje) console.error(`Error: ${mensaje}\n`)
  console.error('Uso: node playbook/starter/renombrar.mjs <scope> <producto> [--dir <carpeta>] [--dry-run]')
  console.error('     <scope> y <producto>: minúsculas, números y guiones; empiezan con letra (ej. acme).')
  process.exit(1)
}

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const dirIndex = args.indexOf('--dir')
const dir = resolve(dirIndex >= 0 ? (args[dirIndex + 1] ?? uso('falta la carpeta de --dir')) : process.cwd())
const posicionales = args.filter((a, i) => !a.startsWith('--') && (dirIndex < 0 || i !== dirIndex + 1))
const [scope, producto] = posicionales.map((a) => a.replace(/^@/, ''))

if (!scope || !producto) uso('faltan argumentos')
if (!NOMBRE.test(scope)) uso(`scope inválido: ${scope}`)
if (!NOMBRE.test(producto)) uso(`producto inválido: ${producto}`)

// El starter del playbook es la plantilla: no se renombra en su lugar.
const plantilla = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '')
if (dir === plantilla || dir.startsWith(`${plantilla}${sep}`)) {
  uso('esta es la plantilla de playbook/starter. Corré el script desde la raíz del proyecto, después de copiar el starter.')
}
try {
  JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
} catch {
  uso(`no hay un package.json en ${dir}: ¿copiaste el starter? (cp -R playbook/starter/. .)`)
}

const Producto = producto.charAt(0).toUpperCase() + producto.slice(1)

/** Reemplazos en orden. El scope va primero para que `@starter/api` no lo tome la regla del producto. */
const reemplazos = [
  [/@starter\//g, `@${scope}/`],
  [/\bstarter-(?=[a-z])/g, `${producto}-`],
  [/"name": "starter"/g, `"name": "${producto}"`],
  [/· Starter\b/g, `· ${Producto}`],
]

function* archivos(carpeta) {
  for (const nombre of readdirSync(carpeta)) {
    const ruta = join(carpeta, nombre)
    const info = statSync(ruta)
    if (info.isDirectory()) {
      if (!IGNORADAS.has(nombre)) yield* archivos(ruta)
    } else if (EXTENSIONES.test(nombre) || nombre.startsWith('.env') || nombre === '.dev.vars.example') {
      yield ruta
    }
  }
}

let cambiados = 0
for (const ruta of archivos(dir)) {
  // El script y la guía del starter, si se copiaron a la raíz, no se tocan.
  if (relative(dir, ruta) === 'renombrar.mjs' || relative(dir, ruta) === 'STARTER.md') continue
  const antes = readFileSync(ruta, 'utf8')
  const despues = reemplazos.reduce((texto, [patron, valor]) => texto.replace(patron, valor), antes)
  if (despues === antes) continue
  cambiados++
  console.log(`${dryRun ? '[dry-run] ' : ''}${relative(dir, ruta)}`)
  if (!dryRun) writeFileSync(ruta, despues)
}

console.log(`\n${cambiados} archivo(s) ${dryRun ? 'cambiarían' : 'renombrados'}: @starter → @${scope}, starter-* → ${producto}-*.`)
if (!dryRun) console.log('Siguiente: npm install && npm run build && npm test')
