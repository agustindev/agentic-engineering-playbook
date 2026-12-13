# Base de datos y health check: el ejemplo completo

Esta guía arma, de punta a punta, la base de un proyecto del playbook: dos proyectos de Neon, el rol `app_user`, un Hyperdrive por entorno, el `wrangler.jsonc` con prod en la raíz y dev (Worker Previews) en `previews`, el paquete `packages/db` y el `GET /health` de la api. Todo lo que dice está probado en campo (monorepo con npm, api con Hono en Workers, Neon vía Hyperdrive y Drizzle). Lo que no se probó está marcado **(verificar)**.

Las reglas están en las guidelines: health check en la sección 3.10, roles y RLS en la 7.1, entornos en la 8.2 y la 8.3, y el paquete de la base en la 14.8. Los comandos sueltos de Wrangler y de Neon, con sus trampas, están en [`WRANGLER_Y_NEON.md`](WRANGLER_Y_NEON.md). Acá está el ejemplo armado, con el porqué de cada decisión.

## 0. El mapa

| Entorno | Neon (proyecto / rama) | Hyperdrive | Configuración de Wrangler | Cómo se sube | `APP_ENV` |
|---|---|---|---|---|---|
| Prod | `<producto>-prod` / `production` | `<producto>-db-prod` | raíz del `wrangler.jsonc` | `npx wrangler deploy` (rama `main`) | `prod` |
| Dev (rama `develop`) y las demás ramas | `<producto>-dev` / `dev` | `<producto>-db-dev` | bloque `previews` (**mismo Worker**) | Worker Preview: `npx wrangler preview --name dev` en `develop`, `npx wrangler preview` en otra rama (`npm run upload:preview`) | `dev` |
| Local | `<producto>-dev` / `dev` (o una rama personal) | ninguno: URL directa | raíz, con la conexión por variable | `npm run dev -w @<scope>/api` | `local` |
| Tests | rama efímera de `dev` | ninguno: URL directa | raíz, en el runtime de Workers | `npm run test:db -w @<scope>/api` | `test` |

Un request en un Worker recorre este camino:

```
Worker api ──binding HYPERDRIVE──▶ Hyperdrive (<producto>-db-<entorno>) ──▶ Neon, endpoint directo, rol app_user
                                     guarda la credencial y hace el pool
```

En el repo nunca hay una contraseña: el `wrangler.jsonc` lleva solo el **id** del Hyperdrive, y la credencial de `app_user` vive dentro del Hyperdrive, en Cloudflare.

## 1. Neon: dos proyectos

Un proyecto por entorno, no un proyecto con dos ramas: así las credenciales, los costos y Neon Auth de prod no se mezclan con los de dev (guidelines, sección 8.2).

```bash
neon projects create --name <producto>-prod --region-id aws-sa-east-1 --org-id <org> --pg-version 18 --no-secrets
neon projects create --name <producto>-dev  --region-id aws-sa-east-1 --org-id <org> --pg-version 18 --no-secrets
# Si la rama por defecto del proyecto de dev quedó como "main", se renombra a "dev":
neon branches rename main dev --project-id <id de dev>
```

**El contexto local apunta siempre a dev.** Desde `packages/db`, no desde la raíz:

```bash
cd packages/db
neon init -y --no-agent-setup --org-id <org> --project-id <id de dev> --branch dev --services postgres --package-manager npm
neon env pull        # escribe packages/db/.env.local con las URLs del dueño de la rama dev
```

- `.neon` y `.env.local` quedan en `packages/db` y van en `.gitignore` **antes** de correr el comando. `neon.ts` se commitea.
- `--no-agent-setup`: sin ese flag, `neon init` instala plugins de Neon en los agentes de la máquina (Claude Code, Codex y otros). Eso no es parte del proyecto.
- En la máquina no hay credenciales de prod. Para aplicar `neon.ts` a prod: `neon deploy --project-id <id de prod> --branch production --no-env-pull` (el `--no-env-pull` evita que escriba URLs de prod en `.env.local`).

**`neon.ts`, la política como código:**

```ts
// packages/db/neon.ts
import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // true = Neon Auth activado. Con false, `neon deploy` lo APAGA (no es “no tocar”).
  auth: true,
  branch: (branch) => {
    if (branch.isDefault) return {};            // production y dev no vencen
    if (!branch.exists) return { ttl: "7d" };   // las ramas nuevas (personales, de PR) vencen solas
    return {};
  },
});
```

Neon Auth guarda sus tablas en el esquema `neon_auth`, cuyo dueño es el rol `neon_auth`. La api no las lee: valida el JWT contra el JWKS (guidelines, sección 5). Por eso las migraciones de Drizzle tocan solo `public` (sección 5 de esta guía).

## 2. El rol `app_user`, creado con SQL

Los Workers se conectan como `app_user`: sin `BYPASSRLS` y sin DDL (guidelines, sección 7.1).

**No se crea desde el panel ni con `neon roles create`.** Neon hace a esos roles miembros de `neon_superuser`, que tiene `BYPASSRLS`, `CREATEROLE` y `CREATEDB`: con ese rol, RLS no protege nada. Se crea con SQL, conectado como el dueño de la base (`neondb_owner`, que hace de `app_owner` hasta que el proyecto los separe):

```sql
-- La contraseña: openssl rand -hex 24. Va directo a la URL del Hyperdrive (sección 3) y no se guarda en ningún otro lado.
CREATE ROLE app_user WITH LOGIN PASSWORD '<contraseña>'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;

GRANT CONNECT ON DATABASE neondb TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- Las tablas que creen las migraciones después también le quedan a app_user.
-- FOR ROLE es el rol que corre las migraciones: si el proyecto migra con otro, va ese.
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;
```

- **Dev:** lo corre el agente con la URL del dueño de `packages/db/.env.local`.
- **Prod:** lo corre la persona en el *SQL Editor* del panel de Neon, en el proyecto `<producto>-prod`. Así la credencial de prod no pasa por la máquina.
- Cada proyecto tiene su `app_user` con **otra** contraseña.

**Verificación**, como el dueño:

```sql
SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
FROM pg_roles WHERE rolname = 'app_user';                -- todo en false
SELECT pg_has_role('app_user', 'neon_superuser', 'member'); -- false
```

Y conectado **como `app_user`**: `CREATE TABLE prueba (id int);` y `SELECT * FROM neon_auth."user" LIMIT 1;` tienen que fallar con `42501` (permiso denegado). Un `SELECT 1` tiene que andar.

## 3. Un Hyperdrive por entorno

```bash
export CLOUDFLARE_ACCOUNT_ID=<cloudflare.account_id de infra.properties>
read -rs URL_APP_USER   # postgresql://app_user:<contraseña>@<endpoint directo>/neondb?sslmode=require
npx wrangler hyperdrive create <producto>-db-dev --connection-string="$URL_APP_USER"
unset URL_APP_USER
npx wrangler hyperdrive list    # en la cuenta del proyecto, sin duplicados
```

- **URL directa**, sin `-pooler` en el host: Hyperdrive hace su propio pool.
- Usa el rol `app_user` del proyecto de ese entorno: el Hyperdrive de dev apunta a `<producto>-dev` y el de prod, a `<producto>-prod`.
- `CLOUDFLARE_ACCOUNT_ID` exportada y `account_id` en cada `wrangler.jsonc`: Wrangler guarda la última cuenta usada en `node_modules/.cache/wrangler` y, si el login ve dos cuentas, puede crear el Hyperdrive en la equivocada.
- `playbook/setup/scripts/neon-hyperdrive.sh` hace estos pasos, revisa la cuenta y anota los ids en `infra.properties`.

## 4. `wrangler.jsonc`: prod en la raíz, dev en `previews`

```jsonc
// apps/api/wrangler.jsonc
{
  "name": "<producto>-api",
  "account_id": "<cloudflare.account_id>",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],

  // La raíz es PROD: `npx wrangler deploy` en la rama main.
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de <producto>-db-prod>" }],
  "vars": {
    "APP_ENV": "prod",
    "NEON_AUTH_URL": "<URL de Neon Auth de <producto>-prod>"   // pública, no es secreto
  },
  "version_metadata": { "binding": "CF_VERSION_METADATA" },
  "observability": { "enabled": true },
  "workers_dev": true,
  "preview_urls": true,

  // DEV: los Worker Previews del MISMO Worker. En develop, el Preview "dev" (dev-<producto>-api.<subdominio>.workers.dev);
  // en otra rama, uno con su nombre. No heredan nada de la raíz: todo se repite con los valores de dev.
  "previews": {
    "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de <producto>-db-dev>" }],
    "vars": {
      "APP_ENV": "dev",
      "NEON_AUTH_URL": "<URL de Neon Auth de <producto>-dev>"
    },
    "version_metadata": { "binding": "CF_VERSION_METADATA" },
    "observability": { "enabled": true }
  }
}
```

**En Workers Builds** (ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)), el Preview command (campo 6) es `npm run upload:preview` en todas las apps (`scripts/upload-preview.sh`, [`CI_CD.md`](CI_CD.md)). El de producción sigue siendo `npx wrangler deploy`. Estos campos se cargan a mano en el panel: Wrangler no los configura.

Reglas de este bloque:

- **`previews` no hereda nada** de la raíz: `hyperdrive`, `vars`, `version_metadata`, `services`, `ratelimits`… Cada variable o binding nuevo va en la raíz **y** en `previews`. Si se olvida en `previews`, dev corre sin eso.
- **Los Previews tienen sus propios secretos:** `npx wrangler preview secret put <NOMBRE> --name dev` (la persona). Prod: `npx wrangler secret put <NOMBRE>`. Dev nunca ve los secretos de prod.
- Un **service binding** desde un Preview llama a la versión desplegada (prod) del otro Worker, no a su Preview.
- Los frontends sin bindings (sitio estático, backoffice) llevan `"previews": {}` y `"preview_urls": true`.
- Los crons y los consumidores de colas no corren en un Preview: solo en la versión desplegada (guidelines, sección 8.3).
- Prod sale solo del deploy de `main`. Para volver atrás, `npx wrangler rollback <version-id>` (guidelines, sección 8.7).

## 5. `packages/db`: el cliente y `ping`

El cliente es el de la guidelines, sección 14.8 (`connectDb` con `pg` y Drizzle). El health check suma una función del paquete, así el SQL no queda en el handler:

```ts
// packages/db/src/health.ts
import { sql } from "drizzle-orm";
import type { Db } from "./client.ts";

/** Prueba mínima para el health check: un `select 1`. Tira si la base no responde. */
export async function ping(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
```

```ts
// packages/db/src/index.ts
export { connectDb, type Db } from "./client.ts";
export { ping } from "./health.ts";
export * as schema from "./schema/index.ts";
// …y los repositories
```

`drizzle.config.ts` deja escrito que solo mira el esquema `public`. Es el valor por defecto de `drizzle-kit`, pero escrito evita que alguien lo amplíe y termine migrando `neon_auth`, que es de Neon Auth:

```ts
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  schemaFilter: ["public"],   // neon_auth es de Neon Auth: no se migra
  dbCredentials: { url: process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL_UNPOOLED ?? "" },
  migrations: { table: "__drizzle_migrations", schema: "drizzle" },
  strict: true,
});
```

## 6. La api: conexión por request y `GET /health`

**La conexión.** La resuelve el módulo compartido de la base, según el patrón de la sección 14.8 de las guidelines: toma el binding `HYPERDRIVE`, abre una conexión por request y la cierra sin demorar la respuesta. La app no arma conexiones ni lee credenciales. Con la implementación de referencia (`playbook/referencias/conexion-a-la-base/`, Hono en monorepo) es `withDb` de `@<scope>/db/hono`, y se monta en los routers que usan la base:

```ts
// apps/api/src/routes/tareas.ts: el router que usa la base la monta
import { withDb } from "@<scope>/db/hono";

export const tareasRoutes = new Hono<AppEnv>().use("*", withDb) /* .get(...), .post(...) */;
```

Las credenciales no están en el Worker: viven en la configuración de Hyperdrive de cada entorno, en Cloudflare (sección 3 de esta guía). El Worker solo tiene el binding.

**El health check**, en su propio router:

```ts
// apps/api/src/routes/health.ts
import { Hono } from "hono";
import { connectDb, ping } from "@<scope>/db";
import type { AppEnv } from "../lib/env.ts";

const TIMEOUT_MS = 5_000;

type Check = { ok: boolean; ms: number };

/** Corre una prueba con timeout. Nunca tira: si falla o tarda de más, devuelve ok: false. */
async function check(probe: Promise<void>, waitUntil: (p: Promise<unknown>) => void): Promise<Check> {
  const inicio = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout de ${TIMEOUT_MS} ms`)), TIMEOUT_MS);
  });
  try {
    await Promise.race([probe, timeout]);
    return { ok: true, ms: Date.now() - inicio };
  } catch (error) {
    waitUntil(probe.catch(() => {}));   // si venció el timeout, la prueba sigue hasta cerrar su conexión
    console.error("health: una dependencia no responde", error);
    return { ok: false, ms: Date.now() - inicio };
  } finally {
    clearTimeout(timer);
  }
}

export const healthRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const waitUntil = (p: Promise<unknown>) => c.executionCtx.waitUntil(p);

  const db = await check(
    (async () => {
      const { db, close } = await connectDb(c.env.HYPERDRIVE.connectionString);
      try {
        await ping(db);
      } finally {
        waitUntil(close());
      }
    })(),
    waitUntil,
  );

  const ok = db.ok;
  return c.json({ ok, env: c.env.APP_ENV ?? "local", checks: { db } }, ok ? 200 : 503);
});
```

```ts
// apps/api/src/index.ts
import { healthRoutes } from "./routes/health.ts";

app.route("/health", healthRoutes);          // en la raíz, fuera de /v1
app.route("/v1/tareas", tareasRoutes);       // los routers de datos usan withDb
```

Respuestas:

```json
200  {"ok":true,"env":"prod","checks":{"db":{"ok":true,"ms":12}}}
503  {"ok":false,"env":"dev","checks":{"db":{"ok":false,"ms":5001}}}
```

Por qué está armado así:

- **Router propio en la raíz**, no en `/v1`: no tiene versión, auth ni datos sensibles. Lo llaman el Worker de health check (guidelines, sección 3.10) y las personas.
- **El SQL vive en `packages/db`** (`ping`), como el resto del acceso a datos: el handler no importa `drizzle-orm` ni escribe SQL.
- **Una prueba por dependencia, con timeout.** Si una tarda, la respuesta no se cuelga. El error va al log y la respuesta solo dice qué falló, sin el mensaje de error.
- **`env` en la respuesta.** Con mirar `/health` se sabe contra qué base corre cada deploy: prod en prod, dev en una preview, `local` en la máquina. Si una preview dice `prod`, la configuración está mal.
- **Cada dependencia nueva suma su chequeo** acá: el R2 con un `head` de un objeto fijo, una API externa con su llamada más liviana, una cola con la hora de su último proceso. Para eso alcanza con otro `check(...)` y `ok = db.ok && r2.ok && …`.

`APP_ENV` en los tipos del Worker:

```ts
// apps/api/src/lib/env.ts
export type Bindings = {
  HYPERDRIVE: Hyperdrive;
  /** prod (raíz), dev (bloque previews), local (scripts/dev.mjs) o test (vitest). */
  APP_ENV?: string;
  NEON_AUTH_URL?: string;
};
```

## 7. En local

`wrangler dev` no usa el Hyperdrive real: toma la conexión de la variable `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_<BINDING>`. Con el binding `HYPERDRIVE`, la variable es `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`. Un script chico la arma sin escribirla en ningún archivo:

```js
// apps/api/scripts/dev.mjs → "dev": "node scripts/dev.mjs"
import { spawn } from "node:child_process";
import { urlDirecta } from "@<scope>/db/local-env";   // lee packages/db/.env.local (DATABASE_URL_UNPOOLED)

const url = urlDirecta();
// APP_ENV=local siempre: si no, wrangler dev toma el "prod" de la raíz y /health dice prod en la máquina.
const vars = ["--var", "APP_ENV:local"];

spawn("npx", ["--no-install", "wrangler", "dev", ...vars, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: url },
}).on("exit", (code) => process.exit(code ?? 0));
```

`curl localhost:8787/health` tiene que responder `200` con `"env":"local"`. La base es la de `packages/db/.env.local`, o sea dev.

## 8. Tests

Con `@cloudflare/vitest-plugin`, los tests corren en el runtime real de Workers. La conexión llega por la misma variable que en local:

```ts
// apps/api/vitest.config.ts (lo relevante)
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
// Sin base de test: un destino que no responde. Los tests de base se saltean y /health da 503.
process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE =
  testDatabaseUrl ?? "postgres://test:test@127.0.0.1:9/test";
// …y en miniflare.bindings: APP_ENV: "test"
```

- **Sin base** (`npm run test`): `/health` responde `503` con `checks.db.ok: false`. Así se prueba el camino de falla.
- **Con base** (`npm run test:db`): un script crea una rama efímera **desde dev, nunca desde production**, con vencimiento de una hora (`neon branches create --parent dev --expires-at …`). Después aplica las migraciones, corre los tests y borra la rama. `/health` responde `200`.
- `/v1/health` responde `404`: el health check no está bajo la versión.

## 9. Checklist de verificación

- [ ] Los dos proyectos de Neon existen: `<producto>-prod` con `production` y `<producto>-dev` con `dev`. `packages/db/.neon` apunta a dev.
- [ ] `neon.ts` tiene `auth: true` si el proyecto usa Neon Auth.
- [ ] `app_user` existe en los dos proyectos, sin `BYPASSRLS` y sin ser miembro de `neon_superuser`. `CREATE TABLE` falla con `42501`.
- [ ] `npx wrangler hyperdrive list` (con `CLOUDFLARE_ACCOUNT_ID`) muestra `<producto>-db-prod` y `<producto>-db-dev` en la cuenta del proyecto, los dos con `app_user` y URL directa.
- [ ] `npx wrangler deploy --dry-run` muestra `env.HYPERDRIVE (<id de prod>)` y `env.APP_ENV ("prod")`; el bloque `previews` tiene el id de `<producto>-db-dev` y `"dev"`.
- [ ] El Preview command de Workers Builds del Worker de la api es `npm run upload:preview`.
- [ ] `GET https://<producto>-api.<subdominio>.workers.dev/health` responde `200` con `"env":"prod"`.
- [ ] El Preview `dev` responde `200` con `"env":"dev"` y la base `<producto>-dev`: `GET https://dev-<producto>-api.<subdominio>.workers.dev/health` (o `node scripts/verify-deploy.mjs dev`). Para probar sin pushear: `npx wrangler preview --name prueba-health` desde `apps/api` y `GET https://prueba-health-<producto>-api.<subdominio>.workers.dev/health`; prod no cambia. Después, `npx wrangler preview delete prueba-health` **(verificar** la sintaxis con `--help`**)**.
- [ ] En local, `/health` responde `"env":"local"`.
- [ ] `npm run test` da `503` en `/health`, y `npm run test:db` da `200`.

## 10. Lecciones de campo

| Síntoma | Causa | Arreglo |
|---|---|---|
| El Hyperdrive no aparece en la cuenta del proyecto | Wrangler usó otra cuenta del login (la guarda en `node_modules/.cache/wrangler`) | `account_id` en cada `wrangler.jsonc` y `CLOUDFLARE_ACCOUNT_ID` exportada. Se borra el que quedó mal, desde esa cuenta |
| RLS no filtra nada | `app_user` se creó desde el panel o el CLI y es miembro de `neon_superuser` (`BYPASSRLS`) | Crearlo con SQL (sección 2) y verificar con `pg_has_role` |
| Neon Auth se apagó después de un `neon deploy` | `neon.ts` decía `auth: false`, que es “apagado”, no “no tocar” | `auth: true` |
| `neon init` instaló plugins en los agentes de la máquina | `neon init` sin flags configura agentes | `--no-agent-setup` |
| Hyperdrive apunta al pooler de Neon: dos pools encadenados | Se usó `DATABASE_URL` (host con `-pooler`) | La directa (`DATABASE_URL_UNPOOLED`) |
| Dev escribe en la base de prod | Falta el bloque `previews`, o no tiene `hyperdrive` | `previews` completo (sección 4) |
| El build de las ramas falla con *“The name in your wrangler.jsonc file must match the name of your Worker”* | El Preview command es `npx wrangler versions upload` (modelo anterior a Worker Previews) | `npm run upload:preview` |
| Dev responde, pero sin una variable | `previews` no hereda de la raíz | Repetirla en `previews` |
| `/health` dice `prod` en la máquina | `wrangler dev` toma los `vars` de la raíz | `--var APP_ENV:local` en `scripts/dev.mjs` |
| El handler de health importa `drizzle-orm` | SQL fuera de `packages/db` | `ping()` en el paquete |
