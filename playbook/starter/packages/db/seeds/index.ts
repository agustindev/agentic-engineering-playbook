// Seeds: datos de prueba deterministas, solo para dev y ramas personales (guidelines, sección 15.4).
// Nunca contra la rama de producción. Se corre con `npm run db:seed` desde la raíz.
//
// Importa client.ts, with-user.ts y el esquema, no index.ts: Node corre este archivo con type stripping
// y los repositories usan sintaxis de TypeScript que Node no saca (parameter properties).
import { eq } from 'drizzle-orm'
import { connectDb } from '../src/client.ts'
import { cargarEnvLocal, urlDirecta } from '../src/local-env.js'
import { tareas } from '../src/schema/tareas.ts'
import { withUser } from '../src/with-user.ts'

cargarEnvLocal()
if (/production/i.test(process.env.NEON_BRANCH ?? '')) {
  console.error('db:seed no corre contra la rama production de Neon. Apuntá .neon a la rama de dev.')
  process.exit(1)
}

// Usuario dueño de las tareas de ejemplo: el `sub` de tu usuario de Neon Auth en dev (lo devuelve GET /v1/auth/me).
const ownerId = process.env.SEED_USER_ID ?? 'usuario-demo'

const TAREAS_DEMO = [
  { titulo: 'Leer el AGENTS.md del repo', estado: 'hecha' },
  { titulo: 'Definir el primer recurso real del producto', estado: 'en_curso' },
  { titulo: 'Borrar el recurso de ejemplo tareas', estado: 'pendiente' },
] as const

const { db, close } = await connectDb(urlDirecta())
try {
  // RLS está forzado en tareas: hasta el dueño de la base necesita el contexto de usuario.
  await withUser(db, ownerId, async (tx) => {
    await tx.delete(tareas).where(eq(tareas.ownerId, ownerId))
    await tx.insert(tareas).values(TAREAS_DEMO.map((t) => ({ ...t, ownerId })))
  })
  console.log(`Seeds cargados: ${TAREAS_DEMO.length} tareas de ${ownerId}.`)
} finally {
  await close()
}
