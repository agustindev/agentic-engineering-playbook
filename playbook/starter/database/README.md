# @starter/db

Base de datos del producto: Drizzle + `pg` sobre Neon (Postgres). Detalle para agentes en `AGENTS.md`.

| Comando                           | Qué hace                                                           |
| --------------------------------- | ------------------------------------------------------------------ |
| `npm run db:generate`             | migración SQL a partir del cambio en `src/schema/`                 |
| `npm run db:custom -- --name <n>` | migración vacía para SQL a mano (RLS, datos)                       |
| `npm run db:migrate`              | aplica las migraciones pendientes (local: la rama de `.env.local`) |
| `npm run db:check`                | revisa que las migraciones sean coherentes                         |
| `npm run db:seed`                 | carga datos de prueba (nunca contra production)                    |
| `npm run db:initial-admin`        | la migración del admin por defecto (una vez; la corre la persona)  |
| `npm run db:studio`               | explorar la base de dev                                            |
| `npm test`                        | migraciones, RLS y admin por defecto contra PGlite, sin red        |
