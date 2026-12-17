# Cloudflare automatizado: que el agente lo haga con Wrangler y la API

Esta guía es para el **modo automatizado** del bloque 6 del arranque guiado. La persona dice algo como “hacelo vos”, carga un token en su terminal, y el agente crea y configura todo con **Wrangler** y, donde Wrangler no llega, con la **API de Cloudflare**. El agente sigue preguntando y verificando de a un paso, y deja cada paso en `SETUP_STATUS.md`.

Si la persona prefiere hacerlo a mano en el panel, la referencia es [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md). Las dos llegan a la misma configuración.

> **Workers Builds no se automatiza con Wrangler.** Wrangler no tiene comandos para el Root directory, el build, el deploy, las ramas, las previews ni los watch paths, y el permiso de `wrangler login` no alcanza para la API de Builds. Probado en campo: esos campos se cargan todos a mano en el panel. En este modo el agente arma la checklist con los valores de cada Worker (`scripts/cf-builds.sh`) y la persona la carga y la confirma (sección 6).

> **Comandos:** qué hace cada comando de Wrangler y del CLI de Neon, cuándo usarlo y las trampas conocidas están en [`WRANGLER_AND_NEON.md`](WRANGLER_AND_NEON.md). Leela antes de empezar.

> **Scripts:** cada paso de esta guía tiene su script en [`scripts/`](scripts/README.md) (`cf-check.sh`, `cf-workers.sh`, `cf-builds.sh`, `neon-hyperdrive.sh`, `cf-secrets.sh`). Leen la cuenta de [`infra.properties`](infra.properties.example), preguntan antes de crear y anotan cada ID que obtienen. Lo que sigue explica qué hacen por dentro y sirve si hay que hacerlo a mano.

> Documentación de Cloudflare consultada en diciembre de 2026: Builds API reference, Workers Builds configuration, Version URLs (`preview_urls`), Hyperdrive con Neon, comandos de Wrangler (`secret bulk`) y Custom Domains. Lo que no se pudo comprobar está marcado **(verificar)**.

## 1. Qué es de la persona y qué hace el agente

| De la persona (el agente le dice dónde y espera) | Lo hace el agente |
|---|---|
| Crear la cuenta de Cloudflare y decidir cuál usar (sección 2) | Crear y desplegar los Workers desde sus `wrangler.jsonc` (con el monorepo del paso 3.4 ya en el repo) |
| Abrir *Workers & Pages* una vez para que se cree el subdominio `workers.dev`, sin crear ningún Worker ahí, y habilitar R2 si el producto lo usa (la API no puede) | Verificar el subdominio (`GET /accounts/<id>/workers/subdomain`) y anotarlo en `cloudflare.workers_subdomain` |
| Crear el token de API y cargarlo en **su** terminal (sección 3) | Armar la checklist de Workers Builds de cada Worker con sus valores (`scripts/cf-builds.sh`) y verificar el resultado |
| Instalar una vez la GitHub App de Cloudflare en la organización | Activar las Preview URLs, Hyperdrive, R2, colas, KV y Smart Placement |
| Crear el proyecto de Neon si no le da una API key al agente | Cargar los secretos desde un archivo local que preparó la persona |
| Escribir los valores de los secretos en ese archivo local | Dominio y DNS por API, si la persona lo pide |
| Cambiar los nameservers del dominio en el registrador | Verificar cada paso y registrarlo |
| Cargar Workers Builds en el panel, campo por campo, y confirmarlo (pasos 6.4 a 6.4.5) | |

Reglas que no cambian en modo automatizado:

- El agente **nunca** pide el token, una contraseña o una connection string en el chat, nunca los escribe en el repo ni en `SETUP_STATUS.md`, y nunca los imprime. Usa las variables de entorno que la persona cargó, por nombre (`"$CLOUDFLARE_API_TOKEN"`).
- Antes de crear algo que cuesta plata (un plan pago, R2 con mucho volumen, un dominio), el agente pregunta.

## 2. Primero: qué cuenta de Cloudflare

**Los Workers no se mueven entre cuentas.** Si se crean en la cuenta equivocada, hay que borrarlos y crearlos de nuevo en la correcta, con sus secretos, Hyperdrive y conexiones. Por eso el paso 6.0 es decidir la cuenta **antes** de crear nada. La recomendación es **una cuenta por cliente o por producto**, así se puede entregar o dar acceso sin mezclar proyectos.

El agente anota el nombre de la cuenta y su `account_id` (no es secreto) en `infra.properties` como `cloudflare.account_name` y `cloudflare.account_id`.

**Fijá la cuenta en cada `wrangler.jsonc`** con `"account_id": "<account id>"`. Lección de campo: si `wrangler login` ve dos cuentas (la personal y la del proyecto), un recurso puede quedar creado en la personal. Con `account_id` en cada `wrangler.jsonc` y `CLOUDFLARE_ACCOUNT_ID` exportada, ningún comando puede caer en otra cuenta. `scripts/cf-check.sh` lo comprueba.

## 3. Autenticación: el token

Hay dos formas. Para el modo automatizado se usa la segunda.

- **`wrangler login`**: abre el navegador y autoriza Wrangler. Sirve para deployar, pero no tiene permisos finos y **no sirve para la API de Builds**.
- **Token de API** en variables de entorno. Es lo que usa el agente.

### 3.1 Qué token crear

La API de Workers Builds **solo acepta tokens de usuario**, no tokens de cuenta. Por eso se crea un solo token de usuario que sirve para todo: **My Profile → API Tokens → Create Token → Create Custom Token**. Nombre sugerido: `<producto>-agente`.

| Grupo | Permiso | Nivel | Para qué |
|---|---|---|---|
| Account | Workers Scripts | Edit | Crear y desplegar los Workers, secretos |
| Account | Workers Builds Configuration | Edit | Solo para la vía por API de Workers Builds (opcional; probada para reconfigurar Workers ya conectados, sección 6) |
| Account | Account Settings | Read | Que Wrangler lea la cuenta |
| Account | Hyperdrive | Edit | Crear la configuración de Hyperdrive **(verificar el nombre exacto en el panel)** |
| Account | Workers R2 Storage | Edit | Buckets de R2, si hacen falta |
| Account | Queues | Edit | Colas, si hacen falta **(verificar el nombre exacto en el panel)** |
| Account | Workers KV Storage | Edit | KV, si hace falta |
| User | User Details | Read | Que Wrangler identifique al usuario |
| User | Memberships | Read | Que Wrangler liste las cuentas |
| Zone | Workers Routes | Edit | Custom domains, solo si hay dominio |
| Zone | DNS | Edit | Registros DNS, solo si hay dominio |
| Zone | Zone | Read | Leer la zona, solo si hay dominio |

- **Account Resources:** solo la cuenta del proyecto (sección 2). **Zone Resources:** solo la zona del proyecto, si hay.
- Si la persona prefiere no dar todo, puede crear el token sin los permisos de Zone y agregarlos cuando llegue al dominio.

### 3.2 Dónde lo carga la persona

En **su** terminal, nunca en el chat. Dos opciones:

```bash
# Opción A: solo para esta sesión de la terminal
export CLOUDFLARE_API_TOKEN="<el token>"
export CLOUDFLARE_ACCOUNT_ID="<account id>"
```

```bash
# Opción B: archivo .env.local en la raíz del repo (tiene que estar en .gitignore)
CLOUDFLARE_API_TOKEN=<el token>
CLOUDFLARE_ACCOUNT_ID=<account id>
```

Con la opción B, Wrangler lo lee con `--env-file ../../.env.local` desde la carpeta de una app, o la persona hace `set -a; source .env.local; set +a` antes de abrir Claude Code. El agente comprueba que `.env.local` esté en `.gitignore` (`git check-ignore .env.local`) antes de seguir.

### 3.3 Cómo verifica el agente

```bash
npx wrangler whoami                       # muestra la cuenta y que está autenticado con un token
curl -s "https://api.cloudflare.com/client/v4/user/tokens/verify" \
  --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" | jq '.result.status'   # "active"
```

## 4. Crear y desplegar los Workers

Cada app tiene su `wrangler.jsonc` con el `name` del Worker (`<producto>-site`, `<producto>-backoffice`, `<producto>-api`). El primer deploy crea el Worker:

```bash
npm ci
npm run build -w @<scope>/site
cd apps/site && npx wrangler deploy && cd ../..
# lo mismo para backoffice y api; los auxiliares de apps/api con -c wrangler.<tipo>.jsonc
```

Verificación: `npx wrangler deployments list` desde cada app responde, y la URL `*.workers.dev` que imprime el deploy abre la app.

**Placeholder:** si una app todavía no tiene código, se puede crear su Worker con un “Hello world” (`workers_dev: false`, `preview_urls: false`) para reservar el nombre y conectarlo a Builds; el primer build real lo reemplaza. Es `scripts/cf-workers.sh --placeholder <app>`.

## 5. Preview URLs, por configuración

En el `wrangler.jsonc` de cada app:

```jsonc
{
  "preview_urls": true
}
```

Y un `npx wrangler deploy`. Es lo mismo que el switch del panel (*Settings → Domains & Routes*, que la documentación ahora llama **Version URLs**). Si `preview_urls` no está en el archivo, Wrangler no toca lo que haya en el panel, así que conviene dejarlo escrito.

## 6. Workers Builds: a mano en el panel, o por la API

**Lo probado es el panel.** Wrangler no configura Workers Builds y el login de Wrangler no tiene permiso para su API. El camino normal:

1. El agente corre `scripts/cf-builds.sh` (sin argumentos hace todas las apps). Imprime, por Worker, la tabla de [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md), sección 3, con los valores resueltos: nombre, repo, Root directory, build command, los dos deploy commands, rama, builds de otras ramas, watch paths Include y Exclude, Preview URLs y API token. No necesita token.
2. La persona carga cada campo en *Settings → Build* y en *Settings → Domains & Routes*, uno por mensaje.
3. El agente hace la prueba de la rama (6.4.4) y la persona confirma, leyendo el panel, que los campos de la ficha coinciden (6.4.5).

**La vía por API** (lo que sigue) sirve solo si la persona crea un token de **usuario** con permiso *Workers Builds Configuration: Edit* y lo carga en su terminal. **Probado en una cuenta real (diciembre de 2026) para reemplazar la configuración de Workers que ya estaban conectados al repo desde el panel** (`PATCH /builds/workers/<tag>`): quedaron con producción en `main`, Root directory `apps/<app>`, el build con `cd ../..` y los watch paths, verificado con `GET /builds/workers/<tag>`. **Trampa:** ese `PATCH` deja `previews_enabled: true` y `previews_base_config` con `npm run upload:preview`, pero **no crea el trigger de las otras ramas**: `GET /builds/workers/<tag>/triggers` lista uno solo (el de `main`) y un push a `develop` no construye nada. El script lo detecta y lo crea con `POST /builds/triggers` (ramas `*` menos `main`, deploy `npm run upload:preview`, el resto copiado del de producción), y verifica que queden dos. La conexión desde cero (`POST /builds/workers`) sigue **sin probar**. Si cada Worker se conectó desde el panel, la cuenta tiene un build token por Worker (“`<worker>` build token”): pasá el de ese Worker con `--build-token <uuid>`; sin terminal, el script no puede preguntar cuál. `scripts/cf-builds.sh <app> --api` la intenta y, si falta el token o el permiso o Cloudflare rechaza el cambio, se detiene y muestra la checklist del panel. Aunque funcione, la persona igual confirma los campos de la ficha en el panel (6.4.5). Necesita que el Worker ya exista (sección 4).

**Lo que sigue siendo del panel, una sola vez por organización de GitHub:** instalar la GitHub App de Cloudflare. *Workers & Pages → cualquier Worker → Settings → Builds → Connect → GitHub*, y autorizarla para la organización del repo. La API no puede hacer esto.

### 6.1 Datos que junta el agente

```bash
API=https://api.cloudflare.com/client/v4
# El token va por un archivo de configuración de curl (-K), no en los argumentos:
# así no queda visible en la lista de procesos (bash o zsh). `scripts/cf-builds.sh --api` hace estas llamadas por vos.
cfcurl() { curl -s -K <(printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_API_TOKEN") "$@"; }

# Tag del Worker (la API de Builds usa el tag, no el nombre)
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts" \
  | jq -r '.result[] | select(.id=="<producto>-site") | .tag'

# IDs de GitHub de la organización y del repo
gh api orgs/<org> --jq .id
gh api repos/<org>/<repo> --jq .id

# Build token: el que usa el build para deployar
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/tokens" \
  | jq '.result[] | {build_token_uuid, build_token_name}'
```

Si no hay ningún build token, la persona crea uno al conectar el primer Worker en el panel (*Settings → Builds → API token → Create new token*), o se conecta el primero desde el panel con la ficha y los demás por API.

### 6.2 Conectar el Worker al repo

```bash
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/workers" \
  --header "Content-Type: application/json" \
  --request POST --data '{
    "script_tag": "<tag>",
    "git_repository": {
      "provider_type": "github",
      "provider_account_id": "<id de la org>",
      "provider_account_name": "<org>",
      "repo_id": "<id del repo>",
      "repo_name": "<repo>",
      "branch": "main"
    },
    "production_settings": {
      "build_command": "cd ../.. && npm ci && npm run build -w @<scope>/site",
      "deploy_command": "npx wrangler deploy",
      "root_directory": "apps/site",
      "path_includes": ["apps/site/*", "package.json", "package-lock.json"],
      "build_token_uuid": "<build token>"
    },
    "previews_enabled": true,
    "previews_base_config": {
      "build_command": "cd ../.. && npm ci && npm run build -w @<scope>/site",
      "deploy_command": "npm run upload:preview",
      "root_directory": "apps/site",
      "path_includes": ["apps/site/*", "package.json", "package-lock.json"],
      "build_token_uuid": "<build token>"
    }
  }'
```

- Mismo build command en producción y en los Previews; solo cambia el comando final. `previews_base_config.deploy_command` es el Preview command, `npm run upload:preview` en todas las apps (`scripts/upload-preview.sh`: `wrangler preview --name dev` en `develop`). Los bindings de dev salen del bloque `previews` del `wrangler.jsonc` ([`CI_CD.md`](CI_CD.md), sección 3.3).
- La configuración base se copia solo a los Previews nuevos: para aplicar un cambio a los que ya existen (el `dev`), `PATCH /accounts/<id>/builds/workers/<tag>?patch_existing_previews=true` **(verificar** la ruta completa**)**.
- `previews_enabled: true` es lo mismo que activar los builds de las otras ramas en *Branch control*.
- **(verificar)** El formato exacto de los IDs (número o texto) y de `path_includes` no está en la documentación: probarlo con el primer Worker y corregir esta guía.
- Con **Worker Previews**, el comando de las ramas tiene que crear Previews (`npx wrangler preview`): con `npx wrangler versions upload` el build falla (*“The name in your wrangler.jsonc file must match the name of your Worker”*). Probado en campo.

### 6.3 Verificar y corregir

```bash
# Ver la configuración
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/workers/<tag>" | jq

# Cambiar solo un campo (por ejemplo, el build command de producción)
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/workers/<tag>" \
  --header "Content-Type: application/json" --request PATCH \
  --data '{"production_settings": {"build_command": "cd ../.. && npm ci && npm run build -w @<scope>/site"}}'

# Últimos builds y su log
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/workers/<tag>/builds" | jq '.result[0]'
cfcurl "$API/accounts/$CLOUDFLARE_ACCOUNT_ID/builds/builds/<build_uuid>/logs"
```

Prueba final, igual que en el panel: el agente pushea una rama de prueba, espera el build, comprueba en la lista de builds que terminó bien y que hay link de preview, y después borra la rama.

## 7. Secretos

Prod y dev tienen secretos **separados**: los de prod son del Worker; los de dev, del Worker Preview `dev` (no hereda los de prod, ver [`CI_CD.md`](CI_CD.md), sección 3.3). No hay Worker `-dev` ni `env.dev`: `wrangler secret bulk --env dev` no carga dev.

La persona escribe los valores en un archivo local por entorno **que no se commitea**, por ejemplo `apps/api/.secrets.dev.json` y `apps/api/.secrets.prod.json`, con este formato:

```json
{ "NOMBRE_DEL_SECRETO": "valor" }
```

El agente los carga con el script, que comprueba que el archivo esté ignorado, muestra solo los nombres, pregunta y verifica:

```bash
playbook/setup/scripts/cf-secrets.sh api apps/api/.secrets.prod.json prod   # Worker de prod
playbook/setup/scripts/cf-secrets.sh api apps/api/.secrets.dev.json dev     # Worker Preview "dev"
```

Lo que corre por debajo, desde `apps/api`:

```bash
# prod
npx wrangler secret bulk .secrets.prod.json        # o: npx wrangler secret put NOMBRE (la persona escribe el valor)
npx wrangler secret list                           # verificación: aparecen los nombres, nunca los valores
# dev (el Preview "dev" tiene que existir: paso 6.4.4; cargar secretos crea un deployment nuevo del Preview)
npx wrangler preview secret bulk .secrets.dev.json --name dev   # o: npx wrangler preview secret put NOMBRE --name dev
npx wrangler preview secret list --name dev
```

`secret bulk` acepta JSON o formato `.env` y hasta 100 secretos por comando. `wrangler preview secret` está en beta abierta (sintaxis revisada con `--help` de wrangler 4.173). Después de cargarlos, el archivo se puede borrar.

## 8. Neon y Hyperdrive

### 8.1 Neon

- **Región:** la más cercana a los usuarios. Para Argentina, **AWS São Paulo (`aws-sa-east-1`)**, no US East: la latencia a la base se nota en cada consulta.
- **Dos proyectos, uno por entorno** (guidelines 8.2): `<producto>-prod`, con la rama `production`, y `<producto>-dev`, con la rama `dev`. Los crea la persona en el panel de Neon, o el agente con la CLI de Neon si la persona cargó `NEON_API_KEY` en su terminal: `npx neonctl projects create --name <producto>-prod --region-id aws-sa-east-1` y lo mismo con `<producto>-dev` **(verificar los flags con `npx neonctl projects create --help`)**. Sus ids van a `infra.properties` como `neon.project_id` (prod) y `neon.dev.project_id` (dev). Neon Auth se activa en cada uno si la app lo usa, y se configura (método de login, dominios de confianza, `localhost` solo en dev) como dice la sección 2.1 de [`WRANGLER_AND_NEON.md`](WRANGLER_AND_NEON.md).
- En los dos se crea el rol `app_user` **sin `BYPASSRLS`** (guidelines 7.1): Hyperdrive se conecta con ese rol.
- `database/.neon` apunta al proyecto de **dev**. Para aplicar `neon.ts` a prod: `neon deploy --project-id <proyecto de prod> --no-env-pull` (probado en campo; verificar con `--help`).
- La URL de `app_user` de cada proyecto, directa y sin pooler, la exporta la persona en **su** terminal como `DATABASE_URL_APP_USER_DEV` o `DATABASE_URL_APP_USER_PROD` solo para crear el Hyperdrive, y después hace `unset`. Nunca al chat ni a un archivo.

### 8.2 Hyperdrive

```bash
npx wrangler hyperdrive create <producto>-db-dev --connection-string="$DATABASE_URL_APP_USER_DEV"
npx wrangler hyperdrive create <producto>-db-prod --connection-string="$DATABASE_URL_APP_USER_PROD"
```

Usá la URL **directa, sin pooler**, del rol `app_user`: el pooling lo hace Hyperdrive. La que deja `neon env pull` en `database/.env.local` no sirve: es del dueño de la base y es para las migraciones en local. `scripts/neon-hyperdrive.sh` avisa si la URL trae otro rol o el pooler. Hyperdrive prueba la conexión antes de crearse, así que si el comando termina bien, la base responde. El comando imprime el `id`, que va en `apps/api/wrangler.jsonc` (el id no es secreto):

```jsonc
{
  "compatibility_flags": ["nodejs_compat"],
  "preview_urls": true,
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de prod>" }],
  "previews": {
    "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<id de dev>" }]
  }
}
```

Verificación: `npx wrangler hyperdrive list` muestra las dos, y el health check de la api llega a la base.

**Dev (los Worker Previews de la api) usa el Hyperdrive de dev** a través del bloque `previews` del `wrangler.jsonc`, con `npm run upload:preview` como Preview command en Workers Builds. Receta completa y verificación: [`DATABASE.md`](DATABASE.md), sección 4.

### 8.3 Smart Placement (opcional, en la api)

Hace que el Worker de la api corra cerca de la base en lugar de cerca del usuario, útil cuando hace varias consultas por pedido:

```jsonc
{ "placement": { "mode": "smart" } }
```

**(verificar)** que siga siendo esta la forma en la documentación de Workers al activarlo.

## 9. R2, colas y KV (si hacen falta)

Uno por entorno: `<producto>-<recurso>` para prod y `<producto>-<recurso>-dev` para dev (guidelines, sección 1.2).

```bash
npx wrangler r2 bucket create <producto>-archivos
npx wrangler r2 bucket create <producto>-archivos-dev
npx wrangler queues create <producto>-eventos
npx wrangler queues create <producto>-eventos-dev
npx wrangler kv namespace create <producto>-cache
npx wrangler kv namespace create <producto>-cache-dev
```

Cada comando imprime el bloque que va en el `wrangler.jsonc` de la app que lo usa: el de prod en la raíz y el de dev en `previews`. Los nombres van a `infra.properties` (`r2.bucket.prod` / `.dev`, `queue.<nombre>.prod` / `.dev`). Verificación: `npx wrangler r2 bucket list`, `npx wrangler queues list`, `npx wrangler kv namespace list`.

## 10. Dominio y DNS (opcional)

1. **Zona:** si el dominio todavía no está en Cloudflare, el agente puede crearla por API (`POST /zones` con `account.id`, `name` y `type: "full"`), pero **cambiar los nameservers en el registrador es de la persona**. La zona queda activa cuando el registrador los toma.
2. **Custom domains de los Workers:** en el `wrangler.jsonc` de cada app, y `npx wrangler deploy`. Cloudflare crea el DNS y el certificado:

   ```jsonc
   { "routes": [{ "pattern": "app.<dominio>", "custom_domain": true }] }
   ```

   No funciona si ya hay un registro CNAME con ese nombre: hay que borrarlo antes.
3. **Otros registros DNS** (mail, verificaciones): por API, `POST /zones/<zone_id>/dns_records`.

Verificación: `curl -sI https://app.<dominio>` responde con TLS.

## 11. Lo que no se pudo automatizar o comprobar

- **Configurar Workers Builds con Wrangler:** no se puede. Wrangler no tiene comandos para eso y su login no tiene permiso para la API de Builds. Se carga en el panel con la checklist de `scripts/cf-builds.sh` (sección 6).
- **Workers Builds por API:** reconfigurar un Worker ya conectado (`PATCH`) quedó probado en una cuenta real; conectarlo desde cero (`POST`) sigue **sin probar**. Necesita un token de usuario con permiso de Workers Builds que crea la persona.
- **Instalar la GitHub App de Cloudflare:** solo desde el panel, una vez por organización.
- **Crear la cuenta y el token:** son de la persona.
- **Crear el primer build token** si no existe ninguno: desde el panel **(verificar si la API lo permite)**.
- **(verificar)** el formato exacto del cuerpo de `POST /builds/workers` con el primer Worker real.
- **(verificar)** los nombres exactos de los permisos de Hyperdrive y Queues en el formulario del token.
