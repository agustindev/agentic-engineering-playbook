# Workers Builds en el monorepo: ficha campo por campo

Esta ficha dice **qué poner en cada campo del panel de Cloudflare** para que cada app del monorepo se construya y despliegue sola desde GitHub, con preview en cada rama. Se completa una vez por cada Worker (`<producto>-site`, `<producto>-backoffice`, `<producto>-api`, …). Es la configuración que funcionó en un proyecto real con npm workspaces y turbo.

En el arranque guiado corresponde a los pasos 6.4 a 6.4.5 de [`ARRANQUE_GUIADO.md`](ARRANQUE_GUIADO.md). El agente le dicta a la persona campo por campo, en este orden, y verifica cada uno antes de seguir.

> **Esto se carga a mano, en el panel. Wrangler no lo hace.** Wrangler no tiene comandos para Workers Builds (Root directory, build, deploy, ramas, previews, watch paths) y el permiso de `wrangler login` no alcanza para la API de Builds. En un proyecto real, todos los campos de esta ficha se cargaron a mano en *Settings → Build*. Lo que sí hace el agente: correr [`scripts/cf-builds.sh`](scripts/README.md), que imprime esta tabla con los valores de cada Worker ya resueltos (desde `infra.properties`, el `wrangler.jsonc` y los `package.json`), dictarla y verificar.
>
> Existe una vía por la API de Cloudflare, solo con un token que crea la persona con permiso de Workers Builds (sección 6 de [`CLOUDFLARE_AUTOMATIZADO.md`](CLOUDFLARE_AUTOMATIZADO.md)). **No está probada en una cuenta real**; aunque se use, la persona confirma después los 13 campos en el panel (paso 6.4.5).

## 1. Tres ideas antes de empezar

1. **Una preview** es una versión de la app construida desde una rama que no es `main`, con su propio link, para probarla sin tocar producción. El estándar del playbook es tener preview en cada rama.
2. **El Root directory es la carpeta de la app** (`apps/<app>`), pero **el lockfile y los workspaces están en la raíz del repo**. Por eso el build command arranca con `cd ../..`: sube a la raíz, instala todo ahí y construye solo esta app. Sin el `cd ../..`, `npm ci` corre dentro de `apps/<app>`, no encuentra `package-lock.json` y el build falla.
3. **El build command es el mismo para producción y para las previews.** Lo único que cambia entre las dos es el **deploy command**: producción despliega (`npx wrangler deploy`) y las otras ramas suben una versión con link sin desplegarla (`npx wrangler versions upload`).

## 2. Dónde está cada cosa en el panel

Todo es dentro del Worker: **Workers & Pages → `<nombre del Worker>`**.

- **Settings → Build**: todo lo del build.
  - **Git repository**: el repo conectado.
  - **Build configuration**: Root directory, Build command, Deploy command y el deploy command de las otras ramas.
  - **Branch control**: Production branch y los builds de las ramas que no son la de producción.
  - **Build watch paths**: qué carpetas disparan el build.
  - **Disable builds**: **no tocar** (sección 5).
- **Settings → Domains & Routes → Preview URLs**: el switch que da link a las previews. Está aparte del build y viene apagado.
- **Deployments**: la lista de versiones, con el link de cada preview.

Al crear el Worker (**Workers & Pages → Create application → Continue with GitHub**) los mismos campos aparecen en un solo formulario; el Root directory está en **Advanced settings → Path**.

## 3. La ficha: copiar y pegar

Reemplazá `<app>` por la carpeta de la app (`site`, `backoffice`, `api`) y `<scope>` por el scope del monorepo (el `name` de `apps/<app>/package.json` es `@<scope>/<app>`).

| # | Campo | Dónde | Valor exacto |
|---|---|---|---|
| 1 | Nombre del Worker | Settings → General | el mismo `name` del `apps/<app>/wrangler.jsonc` (ej. `<producto>-<app>`) |
| 2 | Git repository | Settings → Build | el repo del proyecto, en la organización actual |
| 3 | Root directory | Settings → Build → Build configuration (al crear: Advanced settings → Path) | `apps/<app>` (sin barra al principio ni al final) |
| 4 | Build command (npm) | Settings → Build → Build configuration | `cd ../.. && npm ci && npm run build -w @<scope>/<app>` |
| 4b | Build command (pnpm) | ídem | `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/<app> build` |
| 5 | Deploy command (producción) | Settings → Build → Build configuration | `npx wrangler deploy` |
| 6 | Non-production branch deploy command (el deploy de las otras ramas) | Settings → Build → Build configuration | `npx wrangler versions upload --env preview` en los Workers con bindings de datos (la api, sección 3.3); `npx wrangler versions upload` en los frontends sin bindings |
| 7 | Production branch | Settings → Build → Branch control | `main` |
| 8 | Builds for non-production branches (los builds de las otras ramas) | Settings → Build → Branch control | activados, todas las ramas |
| 9 | Build watch paths, Include | Settings → Build → Build watch paths | `apps/<app>/*`, más `packages/<paquete>/*` por cada paquete del monorepo que use la app, más `package.json` y `package-lock.json` de la raíz (sección 3.1) |
| 10 | Build watch paths, Exclude | ídem | vacío |
| 11 | Preview URLs | Settings → Domains & Routes → Preview URLs | **Enable** (por defecto dice “Preview URLs are disabled”) |
| 12 | API token | al conectar el repo | el que crea Cloudflare en ese paso; no se pega ninguno |
| 13 | Cloudflare Access | — | no se activa: la autenticación la hace la app |

### 3.1 Build watch paths: el ejemplo real

Los watch paths dicen qué cambios disparan el build de ese Worker. Van **la carpeta de la app**, **cada paquete compartido que usa** (si cambia `packages/db`, el api se tiene que reconstruir) y **el `package.json` y el lockfile de la raíz** (un cambio de dependencias afecta a todas las apps). Así quedaron en un proyecto real:

| Worker | Include | Exclude |
|---|---|---|
| `<producto>-site` | `apps/site/*`, `package.json`, `package-lock.json` | vacío |
| `<producto>-api` | `apps/api/*`, `packages/db/*`, `package.json`, `package-lock.json` | vacío |

`scripts/cf-builds.sh` los calcula leyendo las dependencias de `apps/<app>/package.json` y los anota en `infra.properties` como `worker.<app>.watch_paths`. Si hace falta otra lista, se cambia ahí y el script la usa.

### 3.2 Workers auxiliares

Workers auxiliares de `apps/api` (cron, colas): mismo Root directory `apps/api`, mismo build command que el api, y los deploy commands con `-c`: `npx wrangler deploy -c wrangler.<tipo>.jsonc` y `npx wrangler versions upload -c wrangler.<tipo>.jsonc`.

### 3.3 Las previews y la base

Sin `--env`, `npx wrangler versions upload` toma la raíz del `wrangler.jsonc`, que es prod: la preview de la api leería y escribiría la base de prod. Por eso el Worker de la api tiene un `env.preview` con el **mismo `name`** y los bindings de dev (Hyperdrive `<producto>-db-dev`, `APP_ENV: "dev"`), y su campo 6 es `npx wrangler versions upload --env preview`. Se probó en un proyecto real: la preview responde `/health` con `"env":"dev"` y producción no cambia. El `wrangler.jsonc` completo, los límites (secretos, no promover una versión de preview) y cómo verificarlo están en [`BASE_DE_DATOS.md`](BASE_DE_DATOS.md), sección 4.

## 4. Checklist de verificación

El agente marca cada línea en `SETUP_STATUS.md` (pasos 6.4 a 6.4.5) con cómo lo comprobó.

- [ ] El nombre del Worker es igual al `name` del `wrangler.jsonc` (`npx wrangler deployments list` desde `apps/<app>` responde).
- [ ] Root directory `apps/<app>` y el build command arranca con `cd ../..` (la persona lo confirma leyendo el panel).
- [ ] El deploy de producción es `npx wrangler deploy`, no `npx wrangler preview` ni otro valor por defecto.
- [ ] Builds de otras ramas activados y su deploy es `npx wrangler versions upload` (con `--env preview` en la api).
- [ ] La preview de la api responde `/health` con `"env":"dev"` (sección 3.3).
- [ ] Preview URLs en Enable.
- [ ] Build watch paths: Include con la carpeta de la app, sus paquetes, `package.json` y el lockfile; Exclude vacío.
- [ ] La persona leyó en el panel los 13 campos de la tabla de `scripts/cf-builds.sh` para ese Worker y dijo que coinciden (paso 6.4.5).
- [ ] Un push a `main` que toca `apps/<app>` termina en verde y la URL de producción muestra el cambio.
- [ ] Un push a una rama de prueba termina en verde, aparece en **Deployments** con su link de preview, el link muestra el cambio y producción sigue igual. Después se borra la rama.
- [ ] Un push que solo toca otra app no dispara el build de esta.

## 5. Lo que no hay que tocar

- **Disable builds** (Settings → Build): apaga **todos** los deploys del Worker, también los de producción. Si alguien lo apretó, el arreglo es volver a activarlos en el mismo lugar.
- **No pases un Worker viejo al modelo de previews sin pensarlo**: el cambio no se puede deshacer. Los Workers nuevos ya vienen así.

## 6. Errores típicos y cómo se ven

| Lo que ves | Causa | Arreglo |
|---|---|---|
| El log del build dice *“The `npm ci` command can only install with an existing package-lock.json…”* | Falta el `cd ../..`: `npm ci` corre dentro de `apps/<app>`, donde no hay lockfile | Build command `cd ../.. && npm ci && npm run build -w @<scope>/<app>` |
| *“No workspaces found: --workspace=@<scope>/<app>”* | El nombre después de `-w` no es el `name` del `package.json` de la app | Copiar el `name` exacto de `apps/<app>/package.json` |
| El build no encuentra la configuración de Wrangler o el directorio | Root directory mal escrito, con barra al principio, o apuntando a la raíz | Root directory `apps/<app>` |
| El build falla pidiendo que el nombre coincida | El nombre del Worker no es igual al `name` del `wrangler.jsonc` | Igualarlos (fila 1) |
| El build termina en verde pero producción no cambia | El deploy command de producción no es `npx wrangler deploy` | Fila 5 |
| Se intentó configurar con Wrangler o con el login de Wrangler y no cambió nada | Wrangler no tiene comandos para Workers Builds y su login no tiene permiso para esa API | Cargarlo en el panel con la tabla de `scripts/cf-builds.sh` |
| Un cambio en `packages/<paquete>` o en las dependencias no reconstruye la app | Faltan esos caminos en los watch paths | Fila 9 y sección 3.1 |
| Un push a una rama no dispara ningún build | Builds de otras ramas apagados, o el cambio está fuera de los watch paths | Filas 8 y 9 |
| La rama construye en verde pero no hay link de preview | Preview URLs apagadas | Fila 11 |
| Las ramas despliegan a producción | Se puso `npx wrangler deploy` también en el deploy de las otras ramas | Fila 6 |
| No se construye nada, ni siquiera `main` | Alguien apretó Disable builds | Sección 5 |
| Después de transferir el repo a otra organización no dispara nada | La conexión con GitHub quedó en la organización vieja | Reconectar el repo (fila 2) y hacer el primer deploy a mano con `npx wrangler deploy` desde `apps/<app>` |
| Aparece un Worker nuevo que nadie creó | Se desplegó con un `name` distinto | Borrar el sobrante y corregir el `name` |

Los nombres de los menús del panel cambian con el tiempo: si alguno no está donde dice esta ficha, buscá el campo por su nombre dentro de Settings del Worker y actualizá la ficha.
