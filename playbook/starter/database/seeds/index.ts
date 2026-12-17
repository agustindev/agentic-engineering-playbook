// Seeds: deterministic test data, only for dev and personal branches (guidelines, section 15.4).
// Never against the production branch. Run with `npm run db:seed` from the root.
//
// Imports client.ts, with-user.ts and the schema, not index.ts: Node runs this file with type stripping
// and the repositories use TypeScript syntax that Node doesn't strip (parameter properties).
import { eq } from 'drizzle-orm'
import { connectDb } from '../src/client.ts'
import { loadLocalEnv, directUrl } from '../src/local-env.js'
import { tasks } from '../src/schema/tasks.ts'
import { withUser } from '../src/with-user.ts'

loadLocalEnv()
if (/production/i.test(process.env.NEON_BRANCH ?? '')) {
  console.error('db:seed no corre contra la rama production de Neon. Apuntá .neon a la rama de dev.')
  process.exit(1)
}

// Owner of the example tasks: the `sub` of your Neon Auth user in dev (returned by GET /v1/auth/me).
const ownerId = process.env.SEED_USER_ID ?? 'usuario-demo'

const DEMO_TASKS = [
  { title: 'Leer el AGENTS.md del repo', status: 'hecha' },
  { title: 'Definir el primer recurso real del producto', status: 'en_curso' },
  { title: 'Borrar el recurso de ejemplo tareas', status: 'pendiente' },
] as const

const { db, close } = await connectDb(directUrl())
try {
  // RLS is forced on the tasks table: even the database owner needs the user context.
  await withUser(db, ownerId, async (tx) => {
    await tx.delete(tasks).where(eq(tasks.ownerId, ownerId))
    await tx.insert(tasks).values(DEMO_TASKS.map((t) => ({ ...t, ownerId })))
  })
  console.log(`Seeds cargados: ${DEMO_TASKS.length} tareas de ${ownerId}.`)
} finally {
  await close()
}
