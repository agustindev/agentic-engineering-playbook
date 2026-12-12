# Monorepo con varios Workers de Cloudflare

Esta guía explica cómo desplegar **varias apps de un mismo repositorio** como Workers de Cloudflare separados, cada una con su build y su deploy automático en cada push. Tiene dos partes:

1. **Lo que va en el repo** (parte A). Lo arma la persona o el agente que crea la app, sin entrar al panel: un `wrangler.jsonc` por app, los scripts de `package.json` y la versión del gestor de paquetes. Un agente que agrega una app nueva **tiene que** dejar estos archivos listos.
2. **Lo que se hace a mano en el panel de Cloudflare** (parte B). Conectar cada app con el repo, una vez por Worker. Esto no se puede dejar en el repo: el agente se lo pide a la persona con esta guía, paso a paso, y espera su confirmación.

Cómo leerla:
- Lo marcado **(verificar)** no se pudo confirmar en la documentación de Cloudflare: revisalo en pantalla antes de darlo por hecho.
- Las rutas de menú se revisaron en la documentación de Cloudflare en diciembre de 2026 y pueden cambiar.
- El ejemplo usa el producto Med Center (repo `medcenter`). Reemplazá `medcenter` por el nombre de tu producto.

## 1. El modelo

Cada pieza desplegable es **un Worker propio**, todos conectados al **mismo repo**. Las webs no usan Cloudflare Pages: son Workers con archivos estáticos (Pages aparece como opción heredada en el panel).

| Carpeta | Qué es | Worker en Cloudflare |
|---|---|---|
| `apps/site` | Web pública (institucional, landing) | `medcenter-site` |
| `apps/backoffice` | Web de gestión, para el equipo | `medcenter-backoffice` |
| `apps/web` | App para usuarios finales, si el producto la tiene | `medcenter-web` |
| `apps/api` | Una sola API con Hono, un router por recurso en `src/routes/<recurso>.ts` | `medcenter-api` |
| `apps/api/src/workers/<tipo>/` | Workers auxiliares: crons, consumidores de colas, webhooks, health, backup. Cada uno con su `wrangler.<tipo>.jsonc` | `medcenter-<tipo>` (ej. `medcenter-cron`) |

**Convención de nombres:** `<producto>-<parte>`. Si el proyecto tiene entorno de dev separado, el Worker de dev es `<producto>-<parte>-dev` (sección 5).

**Regla de oro:** el `name` del `wrangler.jsonc` de cada app tiene que ser **igual** al nombre del Worker en Cloudflare. Si no coinciden, el build falla con un error que pide que coincidan (verificado en la documentación de Workers Builds). Si renombrás el Worker en el panel, cambiá también el `name` en el repo, y al revés.

## 2. Parte A: lo que va en el repo (automático)

### 2.1 Estructura

```
/
├─ package.json            → scripts raíz y "packageManager" con versión exacta
├─ pnpm-lock.yaml          → (o package-lock.json) siempre en la raíz
├─ apps/
│  ├─ site/
│  │  ├─ package.json      → scripts build, deploy, preview
│  │  ├─ wrangler.jsonc    → name "medcenter-site", solo estáticos
│  │  └─ src/ ...
│  ├─ backoffice/
│  │  ├─ package.json
│  │  ├─ wrangler.jsonc    → name "medcenter-backoffice", SPA
│  │  └─ src/ ...
│  └─ api/
│     ├─ package.json
│     ├─ wrangler.jsonc    → name "medcenter-api", Hono
│     ├─ wrangler.cron.jsonc     → name "medcenter-cron"
│     ├─ wrangler.consumer.jsonc → name "medcenter-consumer" (si hay colas)
│     └─ src/
│        ├─ index.ts             → app Hono, monta los routers
│        ├─ routes/<recurso>.ts  → un router por recurso
│        └─ workers/<tipo>/index.ts
└─ packages/
   ├─ db/                  → la base: cliente, esquema, migraciones, drizzle.config.ts, neon.ts (guidelines, sección 14.8)
   └─ ...                  → el resto del código compartido
```

### 2.2 `apps/site/wrangler.jsonc` (web pública, solo estáticos)

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "medcenter-site",            // igual al nombre del Worker en Cloudflare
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
  "name": "medcenter-backoffice",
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
  "name": "medcenter-api",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "routes": [{ "pattern": "api.medcenter.com", "custom_domain": true }],
  "vars": { "APP_ENV": "prod" }
  // bindings: hyperdrive, r2_buckets, queues.producers, etc. (guidelines, sección 8.3)
}
```

```ts
// apps/api/src/index.ts
import { Hono } from "hono";
import { pacientes } from "./routes/pacientes";
import { turnos } from "./routes/turnos";

const app = new Hono().basePath("/v1");
app.route("/pacientes", pacientes);
app.route("/turnos", turnos);

export default app;
```

### 2.5 Workers auxiliares dentro de `apps/api`

Cada uno tiene su archivo de config en la raíz de `apps/api` y su propio Worker en Cloudflare. Comparten el código de `apps/api/src` y de `packages/`.

```jsonc
// apps/api/wrangler.cron.jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "medcenter-cron",
  "main": "src/workers/cron/index.ts",
  "compatibility_date": "2026-12-01",
  "triggers": { "crons": ["*/15 * * * *"] }
}
```

Se despliega con `npx wrangler deploy -c wrangler.cron.jsonc` desde `apps/api`. Que Workers Builds respete el `name` de un archivo pasado con `-c` al validar el nombre del Worker está **(verificar)**: probalo con el primer Worker auxiliar.

### 2.6 Scripts

`package.json` de cada app:

```jsonc
{
  "name": "@medcenter/site",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "deploy": "wrangler deploy",
    "preview": "wrangler versions upload"
  },
  "devDependencies": { "wrangler": "^4" }
}
```

En `apps/api` se agregan los de cada Worker auxiliar, por ejemplo `"deploy:cron": "wrangler deploy -c wrangler.cron.jsonc"`.

`package.json` de la raíz: declara el gestor con versión exacta (Workers Builds lo lee de la raíz del repo y de la carpeta raíz de la app; verificado), por ejemplo `"packageManager": "pnpm@10.x.y"`. El lockfile define qué gestor usa el build. Workers Builds usa la versión de Wrangler del `package.json`.

### 2.7 Checklist para quien agrega una app (persona o agente)

- [ ] Carpeta `apps/<parte>` con `package.json`, `wrangler.jsonc`, `README.md` y `AGENTS.md`.
- [ ] `name` en `wrangler.jsonc` = `<producto>-<parte>`.
- [ ] Scripts `build`, `deploy` y `preview` en el `package.json` de la app.
- [ ] El build de la raíz (`pnpm build` o `npm run build`) incluye la app nueva.
- [ ] Ningún secreto en el `wrangler.jsonc`: los secretos van por el panel o `wrangler secret put` (guidelines, sección 9).
- [ ] Avisarle a la persona que falta **conectar el Worker en el panel** (parte B), con la tabla de la sección 4 completa para esa app.

## 3. Parte B: conectar cada app en el panel de Cloudflare (manual)

> **Para configurar sin pensar, usá la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)**: campo por campo, dónde está, valor exacto, checklist y errores típicos. Esta sección explica el porqué.

Se repite **una vez por cada Worker** de la tabla de la sección 4. Así se configuró `medcenter-site` en diciembre de 2026.

### 3.1 Crear el Worker desde el repo

1. En el panel: **Workers & Pages** → **Create application** → **Continue with GitHub** (importar un repositorio). No uses la opción de Pages: aparece como heredada.
2. Elegí la cuenta de GitHub y el repo (ej. `agustindev/medcenter`). Si el repo no aparece, autorizá la app de GitHub de Cloudflare para ese repo.
3. **Project name:** `<producto>-<parte>` (ej. `medcenter-site`). Si el panel no te deja elegirlo, lo renombrás después (paso 3.3).
4. Comandos (la configuración que funciona en el monorepo, probada en un proyecto real):
   - **Build command:** `cd ../.. && npm ci && npm run build -w @<scope>/site`. El build corre en la carpeta de la app, pero el lockfile y los workspaces están en la raíz: por eso sube dos niveles, instala ahí y construye solo esta app. Con pnpm: `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/site build`.
   - **Deploy command:** `npx wrangler deploy`. Si el panel trae otro valor por defecto, como `npx wrangler preview`, corregilo.
   - **Deploy command de las ramas que no son la de producción** (*non-production branch deploy command*): `npx wrangler versions upload`. Sube una versión con su link de preview sin desplegarla a producción. El build command de esas ramas es el mismo de producción.
5. **Advanced settings → Path** (directorio raíz): `apps/site`, **sin barra al principio**. Es donde está el `wrangler.jsonc` de esa app y donde corren el deploy y el preview.
6. **API token:** dejá que Cloudflare cree uno nuevo en este paso. No pegues ningún token.
7. **Variables:** vacías por ahora. Las de la app se cargan después (paso 3.5).
8. **Create and deploy.** El primer build despliega la rama de producción.

> **Por qué no alcanza con `npm run build`:** con Path `apps/site` el build corre dentro de la app, donde no está el lockfile, y no encuentra los paquetes del workspace. El `cd ../.. && npm ci` del build command de arriba lo resuelve. Si Workers Builds no dispara el primer build (pasa después de transferir el repo a otra org), reconectá el repo en **Settings → Build** y hacé el primer deploy a mano con `npx wrangler deploy` desde la carpeta de la app.

### 3.2 Ramas y previews

Una **preview** es una versión de la app construida desde una rama que no es `main`, con su propio link, para probarla sin tocar producción. El estándar del playbook es tener preview en cada rama.

Todo lo del build está en el Worker, en **Settings → Build**: *Build configuration* tiene los comandos y *Branch control* las ramas. Las Preview URLs están aparte.

1. **Settings → Build → Branch control:**
   - **Production branch:** `main`. Un push a `main` despliega a producción con el deploy command (`npx wrangler deploy`).
   - **Builds para ramas que no son la de producción:** activados. Cada push a otra rama, y cada PR, corre el build y el deploy command de esas ramas (`npx wrangler versions upload`), y el resultado aparece como check en GitHub.
2. **Settings → Build → Build configuration:** el build command es el mismo para producción y para las otras ramas; los deploy commands son los del paso 3.1.
3. **Settings → Domains & Routes → Preview URLs → Enable.** Por defecto dice “Preview URLs are disabled”: sin esto las versiones de las ramas se suben pero no tienen link.
4. **Probalo:** pusheá una rama de prueba con un cambio chico en la app. En **Deployments** aparece la versión con su link de preview; abrilo y comprobá que muestra el cambio y que producción sigue igual. Después borrá la rama.

> **No toques “Disable builds”** en Settings → Build: apaga todos los deploys del Worker, también los de producción.

Para que el preview tenga URL propia, el Worker tiene que estar en el modelo de Worker Previews. Los Workers nuevos ya vienen así. Un Worker viejo se pasa una sola vez y el cambio no se puede deshacer (verificado).

### 3.3 Nombre del Worker

En **Settings → General**, el nombre del Worker tiene que ser `<producto>-<parte>` y coincidir con el `name` del `wrangler.jsonc`. Si lo cambiás acá, cambialo en el repo en el mismo momento: si no coinciden, el próximo build falla (o crea otro Worker).

### 3.4 Rutas a vigilar (build watch paths)

En **Settings → Build → Build watch paths**:
- **Include:** `apps/site/**` (y `packages/**` si la app usa paquetes compartidos).
- **Exclude:** vacío.

Así un cambio en `apps/backoffice` no dispara el build del site. El `*` del final incluye las subcarpetas: según la documentación de Cloudflare, `*` coincide con cero o más caracteres, también con `/` (verificado en la documentación de Pages; la de Workers lo describe igual). `apps/site/**` también sirve y tiene el mismo efecto (verificar).

Para los Workers que comparten `apps/api` (api, cron, consumer), el include es `apps/api/**` (y `packages/**`) en todos.

Si un push trae 3.000 archivos o más, o 20 commits o más, Cloudflare ignora las rutas y construye igual (verificado).

### 3.5 Variables, secretos y dominio

- **Variables y secretos de la app:** **Settings → Variables and Secrets**, o `npx wrangler secret put <NOMBRE>` desde la carpeta de la app. Las variables no secretas pueden ir en `vars` del `wrangler.jsonc`. Ojo: un deploy reemplaza las variables cargadas en el panel por las del `wrangler.jsonc`, salvo que el archivo tenga `"keep_vars": true` (verificar).
- **Variables del build** (por ejemplo `VITE_API_URL`): **Settings → Build → Variables and secrets**. Son distintas de las de la app (verificar el nombre exacto del menú).
- **Dominio:** **Settings → Domains & Routes → Add → Custom domain** (ej. `medcenter.com` para el site, `admin.medcenter.com` para el backoffice), o como `routes` con `custom_domain: true` en el `wrangler.jsonc` (sección 2.4).
- **Acceso:** el site es público, no lleva Cloudflare Access. El backoffice es de uso interno: conviene protegerlo con Cloudflare Access o con el login de la app (decisión de cada producto).

### 3.6 Comprobar

- [ ] El primer build terminó en verde y la URL `*.workers.dev` (o el dominio) muestra la app.
- [ ] Preview URLs activas en Settings → Domains & Routes.
- [ ] Un PR con un cambio en `apps/site` genera un preview solo del site, con su check en GitHub y su link en Deployments.
- [ ] Un push a `main` que solo toca `apps/backoffice` no construye el site.

## 4. Tabla de Workers a crear

| Worker | Path (raíz) | Build | Deploy | Preview | Include |
|---|---|---|---|---|---|
| `<producto>-site` | `apps/site` | `cd ../.. && npm ci && npm run build -w @<scope>/site` | `npx wrangler deploy` | `npx wrangler versions upload` | `apps/site/**` |
| `<producto>-backoffice` | `apps/backoffice` | `cd ../.. && npm ci && npm run build -w @<scope>/backoffice` | `npx wrangler deploy` | `npx wrangler versions upload` | `apps/backoffice/**` |
| `<producto>-api` | `apps/api` | `cd ../.. && npm ci && npm run build -w @<scope>/api` | `npx wrangler deploy` | `npx wrangler versions upload` | `apps/api/**` |
| `<producto>-cron` | `apps/api` | `cd ../.. && npm ci && npm run build -w @<scope>/api` | `npx wrangler deploy -c wrangler.cron.jsonc` | `npx wrangler versions upload -c wrangler.cron.jsonc` | `apps/api/**` |
| `<producto>-<tipo>` | `apps/api` | igual que el api | `npx wrangler deploy -c wrangler.<tipo>.jsonc` | igual, con `-c` | `apps/api/**` |

Sumá `packages/**` al include de las apps que usan paquetes compartidos. Sin Cloudflare Access en ningún Worker: la autenticación la hace la app.

Si el build no tiene nada que compilar (una API sin paso de build), el build command puede quedar vacío y Wrangler empaqueta en el deploy.

## 5. Entorno de dev separado (opcional)

El playbook usa `develop` → dev y `main` → prod (guidelines, sección 1.2). Con Workers Builds se arma con los entornos de Wrangler (verificado):

1. En el `wrangler.jsonc` de la app, la config de arriba es prod y se agrega `"env": { "dev": { ... } }` con sus propios dominios y bindings. Wrangler le pone al Worker de dev el nombre `<name>-dev` (ej. `medcenter-site-dev`).
2. Desplegá el entorno dev una vez a mano (`npx wrangler deploy --env dev`) para que exista el Worker `medcenter-site-dev`.
3. Conectá el repo **también** a ese Worker (parte B completa), con:
   - Production branch: `develop`.
   - Deploy: `npx wrangler deploy --env dev`.
   - Preview: `npx wrangler versions upload --env dev`.
4. En el Worker de prod, la production branch es `main` y el deploy `npx wrangler deploy`. Activá los previews en uno solo de los dos (normalmente dev) para no construir dos veces cada rama.

Así cada parte tiene dos Workers (prod y dev) y la tabla de la sección 4 se duplica con el sufijo `-dev`.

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
