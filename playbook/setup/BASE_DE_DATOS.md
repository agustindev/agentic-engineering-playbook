# Base de datos y health check: el ejemplo completo

Esta guía arma, de punta a punta, la base de un proyecto del playbook: dos proyectos de Neon, el rol `app_user`, un Hyperdrive por entorno, el `wrangler.jsonc` con prod en la raíz y las previews contra dev, el paquete `packages/db` y el `GET /health` de la api. Todo lo que dice se probó en un proyecto real (monorepo con npm, api con Hono en Workers, Neon vía Hyperdrive y Drizzle). Lo que no se probó está marcado **(verificar)**.

Las reglas están en las guidelines: health check en la sección 3.10, roles y RLS en la 7.1, entornos en la 8.2 y la 8.3, y el paquete de la base en la 14.8. Los comandos sueltos de Wrangler y de Neon, con sus trampas, están en [`WRANGLER_Y_NEON.md`](WRANGLER_Y_NEON.md). Acá está el ejemplo armado, con el porqué de cada decisión.

## 0. El mapa

| Entorno | Neon (proyecto / rama) | Hyperdrive | Configuración de Wrangler | Cómo se sube | `APP_ENV` |
|---|---|---|---|---|---|
| Prod | `<app>-prod` / `production` | `<app>-db-prod` | raíz del `wrangler.jsonc` | `npx wrangler deploy` (rama `main`) | `prod` |
| Previews de las ramas | `<app>-dev` / `dev` | `<app>-db-dev` | `env.preview` (**mismo Worker**) | `npx wrangler versions upload --env preview` | `dev` |
| Dev con rama `develop` (si el proyecto la usa) | `<app>-dev` / `dev` | `<app>-db-dev` | `env.dev` (Worker `<app>-api-dev`) | `npx wrangler deploy --env dev` | `dev` |
| Local | `<app>-dev` / `dev` (o una rama personal) | ninguno: URL directa | raíz, con la conexión por variable | `npm run dev -w @<scope>/api` | `local` |
| Tests | rama efímera de `dev` | ninguno: URL directa | raíz, en el runtime de Workers | `npm run test:db -w @<scope>/api` | `test` |

Un request en un Worker recorre este camino:

```
Worker api ──binding HYPERDRIVE──▶ Hyperdrive (<app>-db-<entorno>) ──▶ Neon, endpoint directo, rol app_user
                                     guarda la credencial y hace el pool
```

En el repo nunca hay una contraseña: el `wrangler.jsonc` lleva solo el **id** del Hyperdrive, y la credencial de `app_user` vive dentro del Hyperdrive, en Cloudflare.

## 1. Neon: dos proyectos

Un proyecto por entorno, no un proyecto con dos ramas: así las credenciales, los costos y Neon Auth de prod no se mezclan con los de dev (guidelines, sección 8.2).

```bash
neon projects create --name <app>-prod --region-id aws-sa-east-1 --org-id <org> --pg-version 18 --no-secrets
neon projects create --name <app>-dev  --region-id aws-sa-east-1 --org-id <org> --pg-version 18 --no-secrets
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
- **Prod:** lo corre la persona en el *SQL Editor* del panel de Neon, en el proyecto `<app>-prod`. Así la credencial de prod no pasa por la máquina.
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
npx wrangler hyperdrive create <app>-db-dev --connection-string="$URL_APP_USER"
unset URL_APP_USER
npx wrangler hyperdrive list    # en la cuenta del proyecto, sin duplicados
```

- **URL directa**, sin `-pooler` en el host: Hyperdrive hace su propio pool.
- Usa el rol `app_user` del proyecto de ese entorno: el Hyperdrive de dev apunta a `<app>-dev` y el de prod, a `<app>-prod`.
- `CLOUDFLARE_ACCOUNT_ID` exportada y `account_id` en cada `wrangler.jsonc`: Wrangler guarda la última cuenta usada en `node_modules/.cache/wrangler` y, si el login ve dos cuentas, puede crear el Hyperdrive en la equivocada.
- `playbook/setup/scripts/neon-hyperdrive.sh` hace estos pasos, revisa la cuenta y anota los ids en `infra.properties`.

## 4. `wrangler.jsonc`: prod en la raíz, previews contra dev

```jsonc
// apps/api/wrangler.jsonc
{
  "name": "<app>-api",
  "account_id": "<cloudflare.account_id>",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],

  // La raíz es PROD: `npx wrangler deploy` en la rama main.
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de <app>-db-prod>" }],
  "vars": {
    "APP_ENV": "prod",
    "NEON_AUTH_URL": "<URL de Neon Auth de <app>-prod>"   // pública, no es secreto
  },

  "env": {
    // Previews de las ramas: MISMO Worker, bindings de dev. `npx wrangler versions upload --env preview`.
    "preview": {
      "name": "<app>-api",
      "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de <app>-db-dev>" }],
      "vars": {
        "APP_ENV": "dev",
        "NEON_AUTH_URL": "<URL de Neon Auth de <app>-dev>"
      }
    },
    // Solo si el proyecto usa la rama develop: un Worker aparte, desplegado.
    "dev": {
      "name": "<app>-api-dev",
      "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de <app>-db-dev>" }],
      "vars": { "APP_ENV": "dev", "NEON_AUTH_URL": "<URL de Neon Auth de <app>-dev>" }
    }
  },
  "observability": { "enabled": true },
  "workers_dev": true,
  "preview_urls": true
}
```

**En Workers Builds** (ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)), el campo 6 del Worker de la api pasa a ser `npx wrangler versions upload --env preview`. El de producción sigue siendo `npx wrangler deploy`. Este campo se carga a mano en el panel: Wrangler no lo configura.

Reglas de este bloque:

- **`env.preview` lleva `"name"` igual al de la raíz.** Sin `name`, Wrangler sube a un Worker nuevo, `<app>-api-preview`, sin dominio ni Workers Builds.
- **`hyperdrive` y `vars` no se heredan** de la raíz. Cada variable nueva va en la raíz **y** en `env.preview` (y en `env.dev` si existe). Si se olvida en `env.preview`, la preview corre sin esa variable.
- Un `npx wrangler deploy` sin `--env` avisa “Multiple environments are defined…”. Es esperable: la raíz es prod.
- **Una versión de preview nunca se promueve a producción** (`wrangler versions deploy <id>` o *Deploy* desde la lista de versiones del panel): llevaría los bindings de dev a prod. Prod sale solo del deploy de `main`. Para un rollback, `wrangler rollback`, que vuelve al deployment anterior de prod.
- **Los secretos son del Worker, no del entorno.** Una versión de preview hereda los secretos que tiene el Worker, o sea los de prod. Lo que tiene que ser distinto en dev va en `vars` si no es secreto. Si es secreto, el proyecto lo resuelve y lo anota en un ADR antes de sumarlo **(verificar)** (por ejemplo, otro nombre de secreto que el código elige según `APP_ENV`).
- Los frontends sin bindings (sitio estático, backoffice) no necesitan `env.preview`: su campo 6 sigue siendo `npx wrangler versions upload`.
- Los crons y los consumidores de colas no corren en una versión de preview: solo corren en la versión desplegada.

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

**La conexión.** Un middleware que se monta solo en los routers que usan la base, no en toda la app:

```ts
// apps/api/src/lib/db.ts
import { createMiddleware } from "hono/factory";
import { connectDb } from "@<scope>/db";
import type { AppEnv } from "./env.ts";

export const withDb = createMiddleware<AppEnv>(async (c, next) => {
  const { db, close } = await connectDb(c.env.HYPERDRIVE.connectionString);
  c.set("db", db);
  try {
    await next();
  } finally {
    c.executionCtx.waitUntil(close());   // cierra sin demorar la respuesta; Hyperdrive hace el pool
  }
});
```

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
- **La versión que corre** (`version.app` del producto y `version.id` del Worker) se suma con el binding `version_metadata`: [`VERSIONES.md`](VERSIONES.md), sección 3.
- **Cada dependencia nueva suma su chequeo** acá: el R2 con un `head` de un objeto fijo, una API externa con su llamada más liviana, una cola con la hora de su último proceso. Para eso alcanza con otro `check(...)` y `ok = db.ok && r2.ok && …`.

`APP_ENV` en los tipos del Worker:

```ts
// apps/api/src/lib/env.ts
export type Bindings = {
  HYPERDRIVE: Hyperdrive;
  /** prod (raíz), dev (env.preview / env.dev), local (scripts/dev.mjs) o test (vitest). */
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

- [ ] Los dos proyectos de Neon existen: `<app>-prod` con `production` y `<app>-dev` con `dev`. `packages/db/.neon` apunta a dev.
- [ ] `neon.ts` tiene `auth: true` si el proyecto usa Neon Auth.
- [ ] `app_user` existe en los dos proyectos, sin `BYPASSRLS` y sin ser miembro de `neon_superuser`. `CREATE TABLE` falla con `42501`.
- [ ] `npx wrangler hyperdrive list` (con `CLOUDFLARE_ACCOUNT_ID`) muestra `<app>-db-prod` y `<app>-db-dev` en la cuenta del proyecto, los dos con `app_user` y URL directa.
- [ ] `npx wrangler deploy --dry-run` muestra `env.HYPERDRIVE (<id de prod>)` y `env.APP_ENV ("prod")`. Con `npx wrangler versions upload --env preview --dry-run` se ven el id de dev y `"dev"`.
- [ ] El campo 6 de Workers Builds del Worker de la api es `npx wrangler versions upload --env preview`.
- [ ] `GET https://<app>-api.<subdominio>.workers.dev/health` responde `200` con `"env":"prod"`.
- [ ] Una preview responde `200` con `"env":"dev"`. Para probarla sin esperar un push: desde un worktree limpio, `npx wrangler versions upload --env preview --preview-alias prueba-health` y `GET https://prueba-health-<app>-api.<subdominio>.workers.dev/health`. Sube una versión sin desplegarla: prod no cambia.
- [ ] En local, `/health` responde `"env":"local"`.
- [ ] `npm run test` da `503` en `/health`, y `npm run test:db` da `200`.

## 10. Trampas que ya nos pasaron

| Síntoma | Causa | Arreglo |
|---|---|---|
| El Hyperdrive no aparece en la cuenta del proyecto | Wrangler usó otra cuenta del login (la guarda en `node_modules/.cache/wrangler`) | `account_id` en cada `wrangler.jsonc` y `CLOUDFLARE_ACCOUNT_ID` exportada. Se borra el que quedó mal, desde esa cuenta |
| RLS no filtra nada | `app_user` se creó desde el panel o el CLI y es miembro de `neon_superuser` (`BYPASSRLS`) | Crearlo con SQL (sección 2) y verificar con `pg_has_role` |
| Neon Auth se apagó después de un `neon deploy` | `neon.ts` decía `auth: false`, que es “apagado”, no “no tocar” | `auth: true` |
| `neon init` instaló plugins en los agentes de la máquina | `neon init` sin flags configura agentes | `--no-agent-setup` |
| Hyperdrive apunta al pooler de Neon: dos pools encadenados | Se usó `DATABASE_URL` (host con `-pooler`) | La directa (`DATABASE_URL_UNPOOLED`) |
| La preview escribe en la base de prod | El build de las ramas corre `versions upload` sin `--env` y toma la raíz | `env.preview` (sección 4) y el campo 6 con `--env preview` |
| Apareció un Worker `<app>-api-preview` | `env.preview` sin `name` | `"name"` igual al de la raíz |
| La preview responde, pero sin una variable | `vars` no se hereda de la raíz | Repetirla en `env.preview` |
| `/health` dice `prod` en la máquina | `wrangler dev` toma los `vars` de la raíz | `--var APP_ENV:local` en `scripts/dev.mjs` |

| El handler de health importa `drizzle-orm` | SQL fuera de `packages/db` | `ping()` en el paquete |
