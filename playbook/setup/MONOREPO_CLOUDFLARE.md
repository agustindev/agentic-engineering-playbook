# Monorepo con varios Workers de Cloudflare

Esta guía explica cómo desplegar **varias apps de un mismo repositorio** como Workers de Cloudflare separados, cada una con su build y su deploy automático en cada push. Tiene dos partes:

1. **Lo que va en el repo** (parte A). Lo arma la persona o el agente que crea la app, sin entrar al panel: un `wrangler.jsonc` por app, los scripts de `package.json` y la versión del gestor de paquetes. Un agente que agrega una app nueva **tiene que** dejar estos archivos listos.
2. **Lo que se hace a mano en el panel de Cloudflare** (parte B). Conectar cada app con el repo, una vez por Worker. Esto no se puede dejar en el repo: el agente se lo pide a la persona con esta guía, paso a paso, y espera su confirmación.

Cómo leerla:
- Lo marcado **(verificar)** no se pudo confirmar en la documentación de Cloudflare: revisalo en pantalla antes de darlo por hecho.
- Las rutas de menú se revisaron en la documentación de Cloudflare en diciembre de 2026 y pueden cambiar.
- Los ejemplos usan `<producto>` (nombre corto del producto, en minúsculas), `<scope>` (scope de los paquetes npm) y `<dominio>`: reemplazalos por los tuyos.

## 1. El modelo

Cada pieza desplegable es **un Worker propio**, todos conectados al **mismo repo**. Las webs no usan Cloudflare Pages: son Workers con archivos estáticos (Pages aparece como opción heredada en el panel).

| Carpeta | Qué es | Worker en Cloudflare |
|---|---|---|
| `apps/site` | Web pública (institucional, landing) | `<producto>-site` |
| `apps/backoffice` | Web de gestión, para el equipo | `<producto>-backoffice` |
| `apps/web` | App para usuarios finales, si el producto la tiene | `<producto>-web` |
| `apps/api` | Una sola API con Hono, un router por recurso en `src/routes/<recurso>.ts` | `<producto>-api` |
| `apps/api/src/workers/<tipo>/` | Workers auxiliares: crons, consumidores de colas, webhooks, health, backup. Cada uno con su `wrangler.<tipo>.jsonc` (ej. `wrangler.crons.jsonc`) | `<producto>-<tipo>` (ej. `<producto>-crons`) |

**Nombres:** el ejemplo es `<producto>-<app>`; si la cuenta de Cloudflare es solo del producto, alcanza con `<app>`. Lo elige el proyecto (guidelines, sección 1.2) y queda en `infra.properties`. Dev no lleva Workers propios: es el Worker Preview `dev` de cada uno (sección 5).

**Regla de oro:** el `name` del `wrangler.jsonc` de cada app tiene que ser **igual** al nombre del Worker en Cloudflare. Si no coinciden, el build falla con un error que pide que coincidan (verificado en la documentación de Workers Builds). Si renombrás el Worker en el panel, cambiá también el `name` en el repo, y al revés.

## 2. Parte A: lo que va en el repo (automático)

### 2.1 Estructura

```
/
├─ package.json            → workspaces (apps/*, packages/*, database), scripts raíz y "packageManager" con versión exacta
├─ package-lock.json       → (o pnpm-lock.yaml, si el proyecto usa pnpm) siempre en la raíz
├─ apps/
│  ├─ site/
│  │  ├─ package.json      → scripts dev, build, deploy, upload:preview, test, lint, typecheck
│  │  ├─ wrangler.jsonc    → name "<producto>-site", solo estáticos
│  │  └─ src/ ...
│  ├─ backoffice/
│  │  ├─ package.json
│  │  ├─ wrangler.jsonc    → name "<producto>-backoffice", SPA
│  │  └─ src/ ...
│  └─ api/
│     ├─ package.json
│     ├─ wrangler.jsonc    → name "<producto>-api", Hono
│     ├─ wrangler.crons.jsonc     → name "<producto>-crons"
│     ├─ wrangler.consumers.jsonc → name "<producto>-consumers" (si hay colas)
│     └─ src/
│        ├─ index.ts             → app Hono, monta los routers
│        ├─ routes/<recurso>.ts  → un router por recurso
│        └─ workers/<tipo>/index.ts
├─ packages/
│  └─ ...                  → el código compartido
└─ database/               → la base: cliente, esquema, migraciones, drizzle.config.ts, neon.ts (guidelines, sección 14.8)
```

### 2.2 `apps/site/wrangler.jsonc` (web pública, solo estáticos)

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "<producto>-site",            // igual al nombre del Worker en Cloudflare
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",              // salida del build (Vite, Astro, etc.)
    "not_found_handling": "404-page"    // sitio de varias páginas: sirve dist/404.html
  }
}
```

Un Worker que solo sirve estáticos no lleva `main` ni `binding` de assets (verificado).

### 2.3 `apps/backoffice/wrangler.jsonc` (SPA)

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "<producto>-backoffice",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"  // cualquier ruta desconocida devuelve index.html
  }
}
```

Lo mismo sirve para `apps/web`. Si la SPA necesita código de servidor propio, se agrega `"main": "src/worker.ts"` y `"run_worker_first": ["/api/*"]` dentro de `assets` (verificado), pero lo normal es que la API viva en `apps/api`.

### 2.4 `apps/api/wrangler.jsonc` (API con Hono)

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "<producto>-api",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "preview_urls": true,
  "routes": [{ "pattern": "api.<dominio>", "custom_domain": true }],
  "vars": { "APP_ENV": "prod", "NEON_AUTH_URL": "<URL de Neon Auth de prod>", "SENTRY_DSN": "<DSN>" },
  // bindings: hyperdrive, r2_buckets, queues.producers, etc. (guidelines, sección 8.3)
  "previews": {
    // dev: todos los bindings y vars de dev, no hereda nada de la raíz (CI_CD.md, sección 3.3)
    "vars": { "APP_ENV": "dev", "NEON_AUTH_URL": "<URL de Neon Auth de dev>", "SENTRY_DSN": "<DSN>" }
  }
}
```

```ts
// apps/api/src/index.ts
import { Hono } from "hono";
import { tareas } from "./routes/tareas";
import { proyectos } from "./routes/proyectos";

const app = new Hono().basePath("/v1");
app.route("/tareas", tareas);
app.route("/proyectos", proyectos);

export default app;
```

### 2.5 Workers auxiliares dentro de `apps/api`

Cada uno tiene su archivo de config en la raíz de `apps/api` y su propio Worker en Cloudflare. Comparten el código de `apps/api/src` y de `packages/`.

```jsonc
// apps/api/wrangler.crons.jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "<producto>-crons",
  "main": "src/workers/crons/index.ts",
  "compatibility_date": "2026-12-01",
  "triggers": { "crons": ["*/15 * * * *"] }
}
```

Se despliega con `npx wrangler deploy -c wrangler.crons.jsonc` desde `apps/api`. Que Workers Builds respete el `name` de un archivo pasado con `-c` al validar el nombre del Worker está **(verificar)**: probalo con el primer Worker auxiliar.

### 2.6 Scripts

`package.json` de cada app:

```jsonc
{
  "name": "@<scope>/site",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "deploy": "wrangler deploy",
    "upload:preview": "sh ../../scripts/upload-preview.sh",  // Preview command de Workers Builds (CI_CD.md)
    "test": "vitest run",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": { "wrangler": "^4" }
}
```

En `apps/api` se agregan los de cada Worker auxiliar, por ejemplo `"deploy:crons": "wrangler deploy -c wrangler.crons.jsonc"`.

`package.json` de la raíz: declara el gestor con versión exacta (Workers Builds lo lee de la raíz del repo y de la carpeta raíz de la app; verificado), por ejemplo `"packageManager": "npm@11.x.y"` (o `pnpm@…` si el proyecto usa pnpm). El lockfile define qué gestor usa el build. Workers Builds usa la versión de Wrangler del `package.json`.

### 2.7 Checklist para quien agrega una app (persona o agente)

- [ ] Carpeta `apps/<parte>` con `package.json`, `wrangler.jsonc`, `README.md` y `AGENTS.md`.
- [ ] `name` en `wrangler.jsonc` = el nombre del Worker que eligió el proyecto (`<producto>-<app>` o `<app>`), anotado en `worker.<app>.name` de `infra.properties`.
- [ ] Scripts `dev`, `build`, `deploy`, `upload:preview`, `test`, `lint` y `typecheck` en el `package.json` de la app.
- [ ] El build de la raíz (`npm run build`, o `pnpm build` con pnpm) incluye la app nueva.
- [ ] Ningún secreto en el `wrangler.jsonc`: los secretos van con `wrangler secret put` (prod) y `wrangler preview secret put … --name dev` (dev) (guidelines, sección 9).
- [ ] Avisarle a la persona que falta **conectar el Worker en el panel** (parte B), con la tabla de la sección 4 completa para esa app.

## 3. Parte B: conectar cada app en el panel de Cloudflare (manual)

> **Para configurar sin pensar, usá la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)**: campo por campo, dónde está, valor exacto, checklist y errores típicos. Esta sección explica el porqué.

Se repite **una vez por cada Worker** de la tabla de la sección 4.

### 3.1 Crear el Worker desde el repo

1. En el panel: **Workers & Pages** → **Create application** → **Continue with GitHub** (importar un repositorio). No uses la opción de Pages: aparece como heredada.
2. Elegí la cuenta de GitHub y el repo (ej. `<org>/<repo>`). Si el repo no aparece, autorizá la app de GitHub de Cloudflare para ese repo.
3. **Project name:** el nombre del Worker (ej. `<producto>-site`). Si el panel no te deja elegirlo, lo renombrás después (paso 3.3).
4. Comandos (la configuración que funciona en el monorepo, probada en campo):
   - **Build command:** `cd ../.. && npm ci && npm run build -w @<scope>/site`. El build corre en la carpeta de la app, pero el lockfile y los workspaces están en la raíz: por eso sube dos niveles, instala ahí y construye solo esta app. Con pnpm: `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/site build`.
   - **Deploy command:** `npx wrangler deploy`. Si el panel trae otro valor por defecto, como `npx wrangler preview`, corregilo.
   - **Preview command** (el de las ramas que no son la de producción): `npm run upload:preview`. Crea o actualiza el Worker Preview de la rama con el bloque `previews` del `wrangler.jsonc`; en `develop` se llama `dev` y es el entorno dev. El build command de esas ramas es el mismo de producción. Nunca `npx wrangler versions upload`: con Worker Previews el build falla.
5. **Advanced settings → Path** (directorio raíz): `apps/site`, **sin barra al principio**. Es donde está el `wrangler.jsonc` de esa app y donde corren el deploy y el preview.
6. **API token:** dejá que Cloudflare cree uno nuevo en este paso. No pegues ningún token.
7. **Variables:** vacías por ahora. Las de la app se cargan después (paso 3.5).
8. **Create and deploy.** El primer build despliega la rama de producción.

> **Por qué no alcanza con `npm run build`:** con Path `apps/site` el build corre dentro de la app, donde no está el lockfile, y no encuentra los paquetes del workspace. El `cd ../.. && npm ci` del build command de arriba lo resuelve. Si Workers Builds no dispara el primer build (pasa después de transferir el repo a otra org), reconectá el repo en **Settings → Build** y hacé el primer deploy a mano con `npx wrangler deploy` desde la carpeta de la app.

### 3.2 Ramas y previews

Un **Worker Preview** es la app construida desde una rama que no es `main`, con su propio link y los bindings de dev (bloque `previews`), sin tocar producción. El de `develop` se llama `dev` y **es el entorno dev** (`dev-<worker>.<subdominio>.workers.dev`); cualquier otra rama tiene el suyo. Circuito completo: [`CI_CD.md`](CI_CD.md).

Todo lo del build está en el Worker, en **Settings → Build**: *Build configuration* tiene los comandos y *Branch control* las ramas. Las Preview URLs están aparte.

1. **Settings → Build → Branch control:**
   - **Production branch:** `main`. Un push a `main` despliega a producción con el deploy command (`npx wrangler deploy`).
   - **Builds para ramas que no son la de producción:** activados. Cada push a otra rama (`develop` incluida) corre el build y el Preview command (`npm run upload:preview`), y el resultado aparece como check en GitHub.
2. **Settings → Build → Build configuration:** el build command es el mismo para producción y para las otras ramas; el deploy y el Preview command son los del paso 3.1.
3. **Settings → Domains & Routes → Preview URLs → Enable** (y `"preview_urls": true` en el `wrangler.jsonc`). Por defecto dice “Preview URLs are disabled”: sin esto los Previews no tienen link.
4. **Probalo:** pusheá a `develop` un cambio chico en la app. `https://dev-<worker>.<subdominio>.workers.dev` muestra el cambio y producción sigue igual.

> **No toques “Disable builds”** en Settings → Build: apaga todos los deploys del Worker, también los de producción.

Para que el preview tenga URL propia, el Worker tiene que estar en el modelo de Worker Previews. Los Workers nuevos ya vienen así. Un Worker viejo se pasa una sola vez y el cambio no se puede deshacer (verificado).

### 3.3 Nombre del Worker

En **Settings → General**, el nombre del Worker tiene que coincidir con el `name` del `wrangler.jsonc`. Si lo cambiás acá, cambialo en el repo en el mismo momento: si no coinciden, el próximo build falla (o crea otro Worker).

### 3.4 Rutas a vigilar (build watch paths)

En **Settings → Build → Build watch paths**:
- **Include:** `apps/<app>/*`, cada paquete que usa la app (`packages/<paquete>/*`), y `package.json` y `package-lock.json` de la raíz. Es la lista de la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md), sección 3.1; `scripts/cf-builds.sh` la calcula.
- **Exclude:** vacío.

Así un cambio en `apps/backoffice` no dispara el build del site. El `*` del final incluye las subcarpetas: según la documentación de Cloudflare, `*` coincide con cero o más caracteres, también con `/` (verificado en la documentación de Pages; la de Workers lo describe igual).

Para los Workers que comparten `apps/api` (api, crons, consumers), el include es el mismo que el de la api.

Si un push trae 3.000 archivos o más, o 20 commits o más, Cloudflare ignora las rutas y construye igual (verificado).

### 3.5 Variables, secretos y dominio

- **Variables y secretos de la app:** `npx wrangler secret put <NOMBRE>` (prod) y `npx wrangler preview secret put <NOMBRE> --name dev` (dev) desde la carpeta de la app, o **Settings → Variables and Secrets**. Las variables no secretas pueden ir en `vars` del `wrangler.jsonc`. Ojo: un deploy reemplaza las variables cargadas en el panel por las del `wrangler.jsonc`, salvo que el archivo tenga `"keep_vars": true` (verificar).
- **Variables del build** (`VITE_*`): las define el `vite.config` de la app según la rama (guidelines, sección 4.5). Si hiciera falta una en el panel, va en **Settings → Build → Variables and secrets**, que son distintas de las de la app (verificar el nombre exacto del menú).
- **Dominio:** **Settings → Domains & Routes → Add → Custom domain** (ej. `<dominio>` para el site, `admin.<dominio>` para el backoffice), o como `routes` con `custom_domain: true` en el `wrangler.jsonc` (sección 2.4).
- **Acceso:** el site es público. El backoffice es de uso interno y pide login con Neon Auth en la app. No se usa Cloudflare Access: la autenticación es Neon Auth.

### 3.6 Comprobar

- [ ] El primer build terminó en verde y la URL `*.workers.dev` (o el dominio) muestra la app.
- [ ] Preview URLs activas en Settings → Domains & Routes.
- [ ] Un push a una rama con un cambio en `apps/site` genera un preview solo del site, con su check en GitHub y su link en Deployments.
- [ ] Un push a `main` que solo toca `apps/backoffice` no construye el site.

## 4. Tabla de Workers a crear

| Worker | Path (raíz) | Build | Deploy | Preview | Include |
|---|---|---|---|---|---|
| `<producto>-site` | `apps/site` | `cd ../.. && npm ci && npm run build -w @<scope>/site` | `npx wrangler deploy` | `npm run upload:preview` | `apps/site/*`, `package.json`, `package-lock.json` |
| `<producto>-backoffice` | `apps/backoffice` | `cd ../.. && npm ci && npm run build -w @<scope>/backoffice` | `npx wrangler deploy` | `npm run upload:preview` | `apps/backoffice/*`, sus paquetes, `package.json`, `package-lock.json` |
| `<producto>-api` | `apps/api` | `cd ../.. && npm ci && npm run build -w @<scope>/api` | `npx wrangler deploy` | `npm run upload:preview` | `apps/api/*`, `database/*`, `package.json`, `package-lock.json` |
| `<producto>-crons` | `apps/api` | igual que el api | `npx wrangler deploy -c wrangler.crons.jsonc` | `npm run upload:preview -- -c wrangler.crons.jsonc` | igual que el api |
| `<producto>-<tipo>` | `apps/api` | igual que el api | `npx wrangler deploy -c wrangler.<tipo>.jsonc` | igual, con `-c` | igual que el api |

Los nombres son el ejemplo `<producto>-<app>`: usá los que eligió el proyecto. No se usa Cloudflare Access: la autenticación es Neon Auth.

Si el build no tiene nada que compilar (una API sin paso de build), el build command puede quedar vacío y Wrangler empaqueta en el deploy.

## 5. El entorno dev

El playbook usa `develop` → dev y `main` → prod (guidelines, sección 1.2), y dev **no son Workers aparte**: es el Worker Preview `dev` de cada Worker, que publica el Preview command en cada push a `develop` (`scripts/upload-preview.sh` hace `npx wrangler preview --name dev`). La configuración de dev va en el bloque `previews` del `wrangler.jsonc` de cada app: vacío en los frontends, con todos los bindings y `vars` de dev en la api. Así no hay Workers `-dev` ni conexiones de Workers Builds duplicadas.

Los Previews no corren crons ni consumen colas: si un cron o un consumer tiene que correr de verdad en dev, cómo se hace se decide con un ADR. Detalle y archivos listos para copiar: [`CI_CD.md`](CI_CD.md).

## 6. Límites y costos (verificado, diciembre de 2026)

- **Plan gratis:** 3.000 minutos de build por mes, 1 build a la vez, 20 minutos de tiempo máximo por build.
- **Workers Paid:** 6.000 minutos por mes incluidos, después 0,005 USD por minuto, y 6 builds a la vez.
- Con varios Workers en un repo, cada push puede disparar varios builds: las rutas a vigilar (paso 3.4) evitan gastar minutos de más.

## 7. Problemas comunes

La lista completa, con cómo se ve cada error en el log, está en [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md), sección 6.

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El build falla pidiendo que el nombre coincida | El `name` del `wrangler.jsonc` no es igual al nombre del Worker | Igualarlos (paso 3.3) |
| Aparece un Worker nuevo que nadie creó | Se desplegó desde otro lugar con un `name` distinto | Borrar el Worker sobrante y corregir el `name` |
| El build no encuentra paquetes del workspace | El build command no sube a la raíz | Usar `cd ../.. && npm ci && npm run build -w @<scope>/<app>` (paso 3.1) |
| Workers Builds no dispara después de transferir el repo | La conexión con GitHub quedó en la org vieja | Reconectar en Settings → Build y hacer el primer deploy a mano |
| Una ruta de la SPA da 404 al recargar | Falta `not_found_handling: "single-page-application"` | Agregarlo en `assets` |
| Página en blanco | `assets.directory` no apunta a la salida real del build | Revisar la carpeta de salida (`dist`, `build`) |
| Un cambio en una app construye todas | No hay rutas a vigilar | Configurar el include (paso 3.4) |

## Fuentes

Documentación de Cloudflare consultada en diciembre de 2026: Workers Builds (configuración, monorepos y entornos de Wrangler, build watch paths, build branches, imagen de build, límites) y Workers Static Assets.
