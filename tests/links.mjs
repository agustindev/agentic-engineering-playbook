#!/usr/bin/env node
// Links relativos de los markdown del repo: todo `](ruta)` que no es una URL ni un ancla tiene que existir.
// Ignora los bloques de código y el código en línea, los placeholders (`<…>`) y lo que está en .git y node_modules.
//
//   node tests/links.mjs
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ignorar = new Set(['.git', 'node_modules'])

function* markdowns(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (ignorar.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* markdowns(path)
    else if (entry.name.endsWith('.md')) yield path
  }
}

const rotos = []
let total = 0
for (const file of markdowns(root)) {
  const texto = readFileSync(file, 'utf8')
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '') // bloques de código
    .replace(/`[^`\n]*`/g, '') // código en línea
  for (const [, destino] of texto.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(destino) || destino.startsWith('#') || destino.includes('<')) continue
    const ruta = decodeURIComponent(destino.split('#')[0].split('?')[0])
    if (!ruta) continue
    total++
    const absoluta = ruta.startsWith('/') ? join(root, ruta) : resolve(dirname(file), ruta)
    if (!existsSync(absoluta) || (ruta.endsWith('/') && !statSync(absoluta).isDirectory())) {
      rotos.push(`${relative(root, file)}: ${destino}`)
    }
  }
}

if (rotos.length) {
  console.error(`Links rotos (${rotos.length}):\n${rotos.map((r) => `  ${r}`).join('\n')}`)
  process.exit(1)
}
console.log(`links: ${total} links relativos OK.`)
