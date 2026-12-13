# packages/db: AGENTS.md

Toda la base vive acá (guidelines, sección 14.8): cliente, esquema, migraciones, repositories, seeds y config de Drizzle y Neon. Solo lo importa código de servidor (`apps/api`, scripts), nunca un frontend.

- `src/client.ts`: `connectDb(url)` con `pg` + Drizzle. Fuera de Cloudflare (seeds, scripts), con la URL de una variable de entorno.
- `src/hono.ts` (`@starter/db/hono`): `withDb`, la conexión por request de los Workers con Hono, desde el binding `HYPERDRIVE` (si falta, error claro; nunca otra URL). Se monta una vez por Worker, después del control de sesión: `app.use('/v1/*', onlyWithSession(withDb))`. Subpath aparte para que scripts y seeds no carguen Hono.
- `src/with-user.ts`: `withUser(db, userId, fn)` abre una transacción con `app.user_id` para RLS. Toda tabla con datos de usuarios se usa a través de él.
- `src/schema/`: una tabla o dominio por archivo, reexportado en `index.ts`. `src/repositories/`: un repository por agregado, sin reglas de negocio.
- `migrations/`: las genera `npm run db:generate`; el SQL a mano (RLS, datos base) va con `npm run db:custom -w @starter/db -- --name <nombre>`. Un archivo ya mergeado no se edita.
- RLS: habilitado y forzado en cada tabla con datos de usuarios, en la misma migración o la siguiente. `test/migraciones.test.ts` aplica las migraciones en PGlite y prueba las políticas.
- `.neon` y `.env.local` son de cada máquina y apuntan a **dev**: nunca hay credenciales de prod en local.

Comandos (desde la raíz): `npm run db:generate`, `npm run db:migrate`, `npm run db:check`, `npm run db:seed`, `npm run db:studio`, `npm run db:env` (`neon env pull`), `npm test -w @starter/db`.
