#!/usr/bin/env node
// Horas del proyecto a partir de los registros locales de las sesiones de Claude Code
// (~/.claude/projects/*<proyecto>*/*.jsonl). Da las tres cifras del reporte de horas (HOURS.md,
// guidelines 18.3):
//
//   presencia  El tiempo de la persona: los mensajes que escribe (y sus respuestas a las preguntas
//              con opciones), contando LEAD minutos antes de cada uno y uniendo los que están a GAP
//              minutos o menos, aunque sean de sesiones distintas.
//   neto       El tiempo de máquina: la actividad de todas las sesiones (mensajes de la persona y del
//              agente, resultados de herramientas), uniendo lo que está a GAP minutos o menos. Lo que
//              corre en paralelo cuenta una vez.
//   suma       La misma actividad, sesión por sesión, sumada: el trabajo hecho.
//
//   npm run hours                               Por día, todos los días.
//   npm run hours -- --by week                  Por semana (de lunes a domingo); --by month, por mes.
//   npm run hours -- --from 2026-12-14 --to 2026-12-15
//   npm run hours -- --json                     Las tres cifras en minutos, por día, semana y mes.
//   npm run hours -- --md                       El documento "Reporte de horas" de Linear, entero.
//   npm run hours -- --tramo 14:10-14:50        La presencia de un tramo ⏱ de esta sesión (la de
//                                               CLAUDE_CODE_SESSION_ID), hoy. Va en el comentario
//                                               como `presencia: 25m`.
//   npm run hours -- --tramo 14:10-14:50 --date 2026-12-15 --session 07fdf32a
//
// Parámetros (los mismos con los que se calcularon las cifras guardadas; cambiarlos cambia todo):
//   --gap 15       Pausa máxima, en minutos, que todavía cuenta como trabajo seguido.
//   --lead 2       Minutos que se cuentan antes de cada mensaje de la persona (leer y escribir).
//   --tz -03:00    Zona horaria de los días y los tramos (por defecto, la de la máquina).
//   --project <p>  Texto que tienen las carpetas de registros del proyecto (por defecto, el nombre
//                  de la carpeta del repo). Claude Code nombra cada carpeta con la ruta del repo.
//   --person <n>   Cómo se nombra a la persona en el reporte (por defecto, "la persona").
// Las sesiones que no dejan registro local (por ejemplo, las de claude.ai) van, por día y en
// minutos, en scripts/hours-extra.json, y se suman a las tres cifras.
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const fail = (msg) => {
  console.error(`hours: ${msg}`)
  process.exit(1)
}

const GAP = Number(opt('gap', 15)) * 60_000
const LEAD = Number(opt('lead', 2)) * 60_000
/** Zona horaria de la máquina, como `-03:00`. */
const localTz = () => {
  const minutes = -new Date().getTimezoneOffset()
  const abs = Math.abs(minutes)
  return `${minutes < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
}
const TZ = opt('tz', localTz())
const OFFSET = (() => {
  const m = TZ.match(/^([+-])(\d{2}):(\d{2})$/) ?? fail(`--tz inválida: ${TZ}`)
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000
})()
const PROJECTS = opt('projects', join(homedir(), '.claude', 'projects'))
const PROJECT = opt('project', basename(process.cwd())).toLowerCase()
const PERSON = opt('person', 'la persona')

/** Día local (AAAA-MM-DD) y hora local (HH:MM) de un instante. */
const localDay = (ms) => new Date(ms + OFFSET).toISOString().slice(0, 10)
const at = (day, hhmm) => Date.parse(`${day}T${hhmm}:00${TZ}`)
const fmt = (ms) => {
  const m = Math.round(ms / 60_000)
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

/** Bloques que el editor o el sistema le agregan al mensaje de la persona: se sacan antes de mirarlo. */
const WRAPPERS = /<(browser_instruction|ide_opened_file|ide_selection|system-reminder)>[\s\S]*?<\/\1>|<artifact-content-authored-by-others\/>/g

/** Mensajes que escribió la persona: texto propio, texto pegado o un comando; sin avisos del sistema
 *  (tareas terminadas, resúmenes al compactar) ni mensajes de otras sesiones. */
const isHumanText = (text) => {
  const t = text.replace(WRAPPERS, '').trim()
  return (
    t.length > 0 &&
    (!t.startsWith('<') || t.startsWith('<pasted_content') || t.startsWith('<command-name')) &&
    !t.startsWith('[Request interrupted') &&
    !t.startsWith('Another Claude session') &&
    !t.startsWith('Caveat:') &&
    !t.includes('This session is being continued')
  )
}

async function readSession(file) {
  const activity = []
  const human = []
  const asks = new Set()
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity })
  for await (const line of lines) {
    let o
    try {
      o = JSON.parse(line)
    } catch {
      continue
    }
    if ((o.type !== 'user' && o.type !== 'assistant') || o.isSidechain || !o.timestamp) continue
    const ms = Date.parse(o.timestamp)
    activity.push(ms)
    const content = o.message?.content
    if (o.type === 'assistant') {
      if (Array.isArray(content))
        for (const c of content) if (c?.type === 'tool_use' && c.name === 'AskUserQuestion') asks.add(c.id)
      continue
    }
    if (o.isMeta) continue
    if (Array.isArray(content)) {
      const results = content.filter((c) => c?.type === 'tool_result')
      if (results.length) {
        if (results.some((c) => asks.has(c.tool_use_id))) human.push(ms)
        continue
      }
      const text = content.filter((c) => c?.type === 'text').map((c) => c.text).join(' ')
      if (isHumanText(text)) human.push(ms)
    } else if (typeof content === 'string' && isHumanText(content)) human.push(ms)
  }
  return { activity: activity.sort((a, b) => a - b), human: [...new Set(human)].sort((a, b) => a - b) }
}

/** Une puntos en intervalos [inicio, fin]: cada punto arranca `lead` antes y se une si está a ≤ GAP. */
function intervals(points, lead = 0) {
  const out = []
  for (const t of points) {
    const start = t - lead
    const last = out.at(-1)
    if (last && start - last[1] <= GAP) last[1] = Math.max(last[1], t)
    else out.push([start, t])
  }
  return out
}

/** Unión de intervalos (lo que se pisa cuenta una vez). */
function union(list) {
  const out = []
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** Minutos de cada día (por la hora de inicio), recortados a [from, to] si se pasan. */
function perDay(list, from = -Infinity, to = Infinity) {
  const days = new Map()
  for (const [a0, b0] of list) {
    const a = Math.max(a0, from)
    const b = Math.min(b0, to)
    if (b <= a) continue
    days.set(localDay(a), (days.get(localDay(a)) ?? 0) + (b - a))
  }
  return days
}

const sessionFiles = () => {
  if (!existsSync(PROJECTS)) fail(`no existe ${PROJECTS}`)
  const files = readdirSync(PROJECTS)
    .filter((d) => d.toLowerCase().includes(PROJECT))
    .flatMap((d) =>
      readdirSync(join(PROJECTS, d))
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => join(PROJECTS, d, f)),
    )
    .filter((f) => statSync(f).isFile())
  return files.length ? files : fail(`no hay registros de sesiones con "${PROJECT}" en ${PROJECTS} (probá --project)`)
}

const tramo = opt('tramo')
if (tramo) {
  const m = tramo.match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/) ?? fail(`--tramo inválido: ${tramo} (HH:MM-HH:MM)`)
  const pad = (h) => h.padStart(5, '0')
  const day = opt('date', localDay(Date.now()))
  const from = at(day, pad(m[1]))
  const to = at(day, pad(m[2]))
  const id = opt('session', process.env.CLAUDE_CODE_SESSION_ID) ?? fail('falta --session (o CLAUDE_CODE_SESSION_ID)')
  const files = sessionFiles().filter((f) => f.split('/').at(-1).startsWith(id))
  if (files.length !== 1) fail(`--session ${id}: ${files.length} registros coinciden`)
  const { human } = await readSession(files[0])
  // El tramo arranca con el mensaje que lo pidió: se cuentan también los LEAD minutos de antes.
  const present = [...perDay(intervals(human, LEAD), from - LEAD, to).values()].reduce((s, v) => s + v, 0)
  console.log(`presencia: ${fmt(present)}`)
  process.exit(0)
}

const fromDay = opt('from', '0000-01-01')
const toDay = opt('to', '9999-12-31')
const machine = []
const human = []
const summed = new Map()
for (const file of sessionFiles()) {
  const s = await readSession(file)
  const mine = intervals(s.activity)
  machine.push(...mine)
  human.push(...s.human)
  for (const [day, ms] of perDay(mine)) summed.set(day, (summed.get(day) ?? 0) + ms)
}
// Tiempo sin registro local (por ejemplo, sesiones de claude.ai): scripts/hours-extra.json, cuenta en las tres cifras.
const EXTRA = new URL('./hours-extra.json', import.meta.url)
const extra = existsSync(EXTRA) ? JSON.parse(readFileSync(EXTRA, 'utf8')) : []
const net = perDay(union(machine))
const present = perDay(intervals(human.sort((a, b) => a - b), LEAD))
for (const { date, minutes } of extra)
  for (const m of [net, present, summed]) m.set(date, (m.get(date) ?? 0) + minutes * 60_000)

/** Semana (el lunes que la empieza) o mes de un día. */
const periodOf = {
  day: (d) => d,
  week: (d) => {
    const t = new Date(`${d}T00:00:00Z`)
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7))
    return t.toISOString().slice(0, 10)
  },
  month: (d) => d.slice(0, 7),
}
const days = [...new Set([...net.keys(), ...present.keys()])].filter((d) => d >= fromDay && d <= toDay).sort()
if (!days.length) fail('no hay actividad en ese rango')
const group = (by) => {
  const rows = new Map()
  for (const d of days) {
    const k = periodOf[by](d)
    const row = rows.get(k) ?? { period: k, present: 0, net: 0, summed: 0 }
    row.present += present.get(d) ?? 0
    row.net += net.get(d) ?? 0
    row.summed += summed.get(d) ?? 0
    rows.set(k, row)
  }
  return [...rows.values()]
}
const params = { gapMinutes: GAP / 60_000, leadMinutes: LEAD / 60_000, tz: TZ, extra }

if (args.includes('--json')) {
  const minutes = (rows) =>
    rows.map((r) => ({ ...r, present: Math.round(r.present / 60_000), net: Math.round(r.net / 60_000), summed: Math.round(r.summed / 60_000) }))
  const report = { generatedAt: new Date().toISOString(), params, day: minutes(group('day')), week: minutes(group('week')), month: minutes(group('month')) }
  console.log(JSON.stringify(report, null, 2))
  process.exit(0)
}

if (args.includes('--md')) {
  // El documento "Reporte de horas" de Linear: se reemplaza entero con esta salida.
  const now = new Date(Date.now() + OFFSET).toISOString()
  const dmy = (d) => d.split('-').reverse().join('/')
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  const name = { day: dmy, week: (d) => `Semana del ${dmy(d)}`, month: (m) => { const n = months[Number(m.slice(5)) - 1]; return `${n[0].toUpperCase()}${n.slice(1)} ${m.slice(0, 4)}` } }
  const table = (by) => {
    const rows = group(by)
    const sum = rows.reduce((t, r) => ({ present: t.present + r.present, net: t.net + r.net, summed: t.summed + r.summed }), { present: 0, net: 0, summed: 0 })
    return [
      `| ${{ day: 'Día', week: 'Semana', month: 'Mes' }[by]} | Presencia | Neto | Bruto |`,
      '| --- | --: | --: | --: |',
      ...rows.reverse().map((r) => `| ${name[by](r.period)} | ${fmt(r.present)} | ${fmt(r.net)} | ${fmt(r.summed)} |`),
      `| **Total** | **${fmt(sum.present)}** | **${fmt(sum.net)}** | **${fmt(sum.summed)}** |`,
    ].join('\n')
  }
  const total = group('month').reduce((t, r) => ({ present: t.present + r.present, net: t.net + r.net, summed: t.summed + r.summed }), { present: 0, net: 0, summed: 0 })
  console.log(`Actualizado el ${dmy(now.slice(0, 10))} a las ${now.slice(11, 16)}, con \`npm run hours -- --md\`.

Desde el ${dmy(days[0])}: **${fmt(total.summed)}** de trabajo bruto de las sesiones, **${fmt(total.net)}** netas y **${fmt(total.present)}** de presencia de ${PERSON}.

- **Presencia:** el tiempo de ${PERSON}. Cada mensaje que escribe en una sesión cuenta desde ${LEAD / 60_000} minutos antes, y los mensajes a ${GAP / 60_000} minutos o menos, aunque sean de sesiones distintas, se cuentan como tiempo seguido.
- **Neto:** el tiempo de reloj con alguna sesión trabajando, con pausas de hasta ${GAP / 60_000} minutos. Lo que corre en paralelo cuenta una vez.
- **Bruto:** el trabajo de cada sesión, sumado. No es la suma de los ⏱ de los issues, que se cargan a mano.

## Por semana

${table('week')}

## Por mes

${table('month')}

>>> Por día

${table('day')}

>>>

>>> Cómo se calcula

Sale de los registros locales de las sesiones de Claude Code del proyecto, con \`scripts/hours.mjs\` del repo (\`npm run hours\`). Las semanas van de lunes a domingo. Lo que no deja registro local (por ejemplo, las sesiones de claude.ai) está, por día, en \`scripts/hours-extra.json\`${extra.length ? ` (${extra.map((e) => `${fmt(e.minutes * 60_000)} el ${dmy(e.date)}`).join(' y ')})` : ''} y se suma a las tres cifras. Parámetros: pausa máxima ${GAP / 60_000} min, ${LEAD / 60_000} min antes de cada mensaje, zona ${TZ}.

>>>`)
  process.exit(0)
}

const by = opt('by', 'day')
if (!periodOf[by]) fail(`--by inválido: ${by} (day, week o month)`)
const label = { day: 'Día', week: 'Semana del', month: 'Mes' }[by]
const total = { present: 0, net: 0, summed: 0 }
console.log(`Parámetros: pausa máxima ${GAP / 60_000} min, ${LEAD / 60_000} min antes de cada mensaje, zona ${TZ}`)
console.log(`${label.padEnd(12)} Presencia   Neto       Suma`)
for (const row of group(by)) {
  for (const k of Object.keys(total)) total[k] += row[k]
  console.log(`${row.period.padEnd(12)} ${fmt(row.present).padEnd(10)}  ${fmt(row.net).padEnd(9)}  ${fmt(row.summed)}`)
}
console.log(`${'Total'.padEnd(12)} ${fmt(total.present).padEnd(10)}  ${fmt(total.net).padEnd(9)}  ${fmt(total.summed)}`)
if (extra.length) console.log(`Incluye ${extra.length} día(s) sin registro local, de scripts/hours-extra.json.`)
