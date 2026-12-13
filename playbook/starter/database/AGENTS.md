# database: AGENTS.md

Toda la base vive acá (guidelines, sección 14.8): cliente, esquema, migraciones, repositories, seeds y config de Drizzle y Neon. Solo lo importa código de servidor (`apps/api`, scripts), nunca un frontend.

- `src/client.ts`: `connectDb(url)` con `pg` + Drizzle. Fuera de Cloudflare (seeds, scripts), con la URL de una variable de entorno.
- `src/hono.ts` (`@starter/db/hono`): `withDb`, la conexión por request de los Workers con Hono, desde el binding `HYPERDRIVE` (si falta, error claro; nunca otra URL). Se monta una vez por Worker, después del control de sesión: `app.use('/v1/*', onlyWithSession(withDb))`. Subpath aparte para que scripts y seeds no carguen Hono.
- `src/with-user.ts`: `withUser(db, userId, fn)` abre una transacción con `app.user_id` para RLS. Toda tabla con datos de usuarios se usa a través de él.
- `src/schema/`: una tabla o dominio por archivo, reexportado en `index.ts`. `src/repositories/`: un repository por agregado, sin reglas de negocio.
- `migrations/`: las genera `npm run db:generate`; el SQL a mano (RLS, datos base) va con `npm run db:custom -w @starter/db -- --name <nombre>`. Un archivo ya mergeado no se edita.
- RLS: habilitado y forzado en cada tabla con datos de usuarios, en la misma migración o la siguiente. `test/migraciones.test.ts` aplica las migraciones en PGlite y prueba las políticas.
- `src/schema/user-profiles.ts` (`user_profiles`, migración 0002): el perfil de la app de cada usuario, con `must_change_password` (guidelines 5.7). `user_id` es el `sub` del JWT, sin FK. Sin RLS, como las tablas de control de acceso: no tiene datos personales y la API lo lee y lo cambia solo para el usuario del JWT (`UserProfilesRepository`). Si suma datos personales, va RLS y `withUser`.
- El admin por defecto es una migración (guidelines 5.7): `<NNNN>_admin_por_defecto.sql`, con la cuenta en `neon_auth` (hash de Better Auth, nunca la contraseña), el perfil con `must_change_password = true` y el rol `admin`. La escribe `scripts/admin-inicial.ts` (`npm run db:admin-inicial`), que **corre la persona en su terminal, nunca el agente**: genera la contraseña inicial, se la muestra una sola vez y se niega a correr si stdout no es una terminal. Vos no lo corrés, no pedís la contraseña y no editás esa migración. El starter no trae ninguna: cada proyecto genera la suya en el arranque. Si la persona perdió la contraseña antes del primer ingreso: `npm run db:admin-inicial -- --nueva`, que la corre ella también. `test/admin-inicial.test.ts` prueba el hash contra un vector de Better Auth y aplica el SQL dos veces en PGlite.
- Nada de contraseñas en texto plano en migraciones ni en seeds (guidelines 14.8 y 16, regla 15).
- `.neon` y `.env.local` son de cada máquina y apuntan a **dev**: nunca hay credenciales de prod en local.

Comandos (desde la raíz): `npm run db:generate`, `npm run db:migrate`, `npm run db:check`, `npm run db:seed`, `npm run db:studio`, `npm run db:env` (`neon env pull`), `npm test -w @starter/db`.
