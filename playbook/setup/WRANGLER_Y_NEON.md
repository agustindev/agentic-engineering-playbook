# Wrangler y el CLI de Neon: referencia para el agente

Esta guía le enseña al agente a usar los dos CLI del bloque 6: **Wrangler** (Cloudflare) y **`neon`** (Neon). Para cada comando dice cuándo usarlo y qué mirar en la salida. Al final están las trampas que ya nos pasaron en un proyecto real. Los scripts de [`scripts/`](scripts/README.md) usan estos mismos comandos; la guía del bloque completo es [`CLOUDFLARE_AUTOMATIZADO.md`](CLOUDFLARE_AUTOMATIZADO.md).

> Comandos de Wrangler revisados contra la documentación de Cloudflare en diciembre de 2026. Los de Neon, contra la referencia del CLI de Neon y lo que usó una sesión real; los flags que no figuran en la referencia están marcados **(verificar)**: confirmalos con `--help` antes de usarlos.

## 0. Antes de cualquier comando

1. **¿Cuál es la cuenta?** Leela de `infra.properties` (`cloudflare.account_id`). Si no está, es el paso 6.0: preguntale a la persona.
2. **¿Con qué credencial?** El token lo carga la persona (`CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`) en su terminal o en `.env.local`. El agente nunca lo pide en el chat, nunca lo imprime y nunca lo saca de los archivos de configuración de Wrangler o Neon.
3. **Exportá la cuenta** para que ningún comando la adivine: `export CLOUDFLARE_ACCOUNT_ID=<de infra.properties>`.
4. **Corré Wrangler desde la carpeta de la app** (`apps/<app>`), donde está su `wrangler.jsonc`, o pasale `--cwd apps/<app>` / `-c <archivo>`.
5. Usá siempre `npx wrangler` (la versión del repo), no un Wrangler global.

## 1. Wrangler

### 1.1 Identidad y cuenta

| Comando | Cuándo | Qué mirar |
|---|---|---|
| `npx wrangler whoami` | Siempre al empezar, y si algo cayó en otra cuenta | Que diga que usa un **API Token** y que liste la cuenta del proyecto. Si muestra varias cuentas, fijá `account_id` (ver abajo). |
| `npx wrangler login` | Solo en modo manual, cuando la persona prefiere OAuth en vez de token | Abre el navegador. Ve **todas** las cuentas del usuario: por eso, con login, `account_id` en cada `wrangler.jsonc` es obligatorio. |
| `npx wrangler logout` | Para sacar un login OAuth que tapa al token | Después, `whoami` tiene que decir “API Token”. |

**Fijar la cuenta**, siempre, en cada `wrangler.jsonc`:

```jsonc
{ "name": "<producto>-api", "account_id": "<cloudflare.account_id>" }
```

Con eso, un `deploy`, un `hyperdrive create` o un `secret put` nunca caen en otra cuenta, aunque el login vea varias.

### 1.2 Desplegar y versiones

| Comando | Cuándo | Qué mirar |
|---|---|---|
| `npx wrangler deploy` | Primer deploy (crea el Worker) y deploys a mano de producción | La URL que imprime y el `Version ID`. Crear un Worker nuevo pide permiso de Admin de Workers; desplegar uno existente, Editor. |
| `npx wrangler preview --name dev` | Crear o actualizar el Worker Preview `dev` (el entorno dev), con la configuración del bloque `previews`. Lo corre Workers Builds en cada push a `develop` (`scripts/upload-preview.sh`) | Imprime la URL `dev-<worker>.<subdominio>.workers.dev`. Sin `--name`, el Preview toma el nombre de la rama de git. Necesita `preview_urls: true`. |
| `npx wrangler preview delete <nombre>` | Borrar un Preview que ya no se usa (el de una rama vieja) | Nunca el `dev`. |
| `npx wrangler versions upload` | Subir una versión **sin** ponerla en producción | **No** se usa como comando de las ramas: con Worker Previews el build falla (*“The name in your wrangler.jsonc file must match…”*). |
| `npx wrangler versions list` | Ver las últimas versiones subidas | |
| `npx wrangler deployments list` | Confirmar que el Worker existe, qué versión sirve tráfico y a cuál volver (`npx wrangler rollback <version-id>`, guidelines 8.7) | Si falla con “not found”, el Worker no existe en esa cuenta. |
| `npx wrangler deployments status` | Ver qué está en producción ahora | |
| `npx wrangler tail [<worker>]` | Ver logs en vivo de un Worker desplegado mientras se prueba | Filtros útiles: `--status error`, `--search <texto>`, `--format pretty`. Cortalo con Ctrl+C. |
| `npx wrangler dev` | Correr la app en local | Lee `.dev.vars` o `.env` para secretos locales (ignorados por git). |

### 1.3 Secretos

| Comando | Cuándo | Qué mirar |
|---|---|---|
| `npx wrangler secret put <NOMBRE>` | Un secreto suelto: la persona escribe el valor cuando Wrangler lo pide | El agente no escribe el valor: lo tipea la persona. |
| `npx wrangler secret bulk <archivo>` | Varios secretos de una vez desde un archivo local (JSON `{"K":"v"}` o `.env`), hasta 100 | El archivo **tiene que estar en `.gitignore`**. Si ya existen, se reemplazan. |
| `npx wrangler secret list` | Verificar | Muestra **solo los nombres**, nunca los valores. Con `--format json` se puede procesar. |
| `npx wrangler secret delete <NOMBRE>` | Sacar uno que ya no se usa | Pide confirmación. |

Esos comandos son de **prod** (la raíz). Dev, el Worker Preview `dev`, tiene sus propios secretos: `npx wrangler preview secret put <NOMBRE> --name dev`, y lo mismo con `list`, `delete` y `bulk`.

### 1.4 Hyperdrive (Postgres de Neon desde los Workers)

| Comando | Cuándo | Qué mirar |
|---|---|---|
| `npx wrangler hyperdrive create <nombre> --connection-string="$URL"` | Una vez por entorno (`<producto>-db-dev`, `<producto>-db-prod`), con la URL directa del rol `app_user` del proyecto de ese entorno | Prueba la conexión antes de crearse; si falla, la URL o la base están mal. Imprime el bloque con el `id` para el `wrangler.jsonc`. Pasale la URL desde una variable, nunca escrita en el comando. |
| `npx wrangler hyperdrive list` | Verificar en **qué cuenta** quedó y que no haya duplicados | Corrélo con `CLOUDFLARE_ACCOUNT_ID` exportada. |
| `npx wrangler hyperdrive get <id>` | Ver la configuración de uno | |
| `npx wrangler hyperdrive delete <id>` | Borrar uno creado en la cuenta equivocada | Se borra desde **esa** cuenta. Preguntá antes. |

### 1.5 R2, colas y KV

| Comando | Cuándo |
|---|---|
| `npx wrangler r2 bucket create <nombre>` / `r2 bucket list` | Bucket para archivos (minúsculas, números y guiones; 3 a 63 caracteres) |
| `npx wrangler r2 object put <bucket>/<ruta> -f <archivo>` | Subir un archivo de prueba |
| `npx wrangler queues create <nombre>` / `queues list` | Colas para trabajo pesado o diferido |
| `npx wrangler kv namespace create <nombre>` / `kv namespace list` | KV para caché o configuración |

Cada `create` imprime el bloque de binding para el `wrangler.jsonc`. Desde wrangler 4.45, si el binding de KV, R2 o D1 está en el `wrangler.jsonc` sin `id`, `wrangler deploy` crea el recurso solo (beta); en el playbook preferimos crearlo explícito y anotar el id en `infra.properties`.

## 2. CLI de Neon (`neon`)

Se instala con npm (`npm i -g neonctl` o `npx neonctl`, **verificar el nombre del paquete con la documentación de Neon**) y el comando es `neon`.

| Comando | Cuándo | Qué mirar |
|---|---|---|
| `neon login` (alias `auth`) | Autenticar con el navegador | Alternativa sin navegador: la persona carga `NEON_API_KEY` en su terminal. El CLI busca en orden `--api-key`, `NEON_API_KEY`, el `credentials.json` del login y por último el navegador. |
| `neon me` | Confirmar con qué usuario y organización estás | |
| `neon orgs list` | Obtener el `org_id` | Va a `infra.properties` como `neon.org_id`. |
| `neon projects list` | Ver los proyectos y su id | Son dos: el de prod va a `neon.project_id` y el de dev a `neon.dev.project_id`. |
| `neon projects create --name <producto>-prod --region-id aws-sa-east-1` (y lo mismo con `<producto>-dev`) | Crear los dos proyectos, uno por entorno (si no los creó la persona en el panel) | **(verificar** el flag de región con `--help`). Región: la más cercana a los usuarios; Argentina → São Paulo. |
| `neon branches list` / `neon branches create --name dev` | Ramas: `production` en el proyecto de prod y `dev` en el de dev | **(verificar** los flags). |
| `neon connection-string [rama]` (alias `cs`) | Obtener la URL de una rama | Por defecto da la **directa**; la del pooler lleva `-pooler` en el host (**verificar** el flag `--pooled`). No la imprimas en el chat: redirigila a `.env.local`. |
| `neon init -y --no-agent-setup --org-id <org> --project-id <proyecto de dev> --branch dev --services postgres --package-manager npm` | Vincular el repo con el proyecto de **dev** (lo usó una sesión real). `--no-agent-setup` evita que instale plugins de Neon en los agentes de la máquina | Se corre **desde `packages/db`** (guidelines, sección 14.8). `.neon` apunta siempre a dev: en la máquina no hay credenciales de prod. Crea `.neon` (**tiene que estar en `.gitignore`**) y, si se acepta, `neon.ts` (se commitea), los dos en esa carpeta. Los flags salen de esa sesión (**verificar** con `neon init --help`). |
| `neon env pull` | Escribir las variables de la rama de dev (incluidas `DATABASE_URL` y `DATABASE_URL_UNPOOLED`) en `.env.local` | Desde `packages/db`: queda en `packages/db/.env.local`, que tiene que estar en `.gitignore`. Lo lee `drizzle.config.ts`. Son URLs del dueño de la base: para migraciones y seeds en local, **no** para Hyperdrive. |
| `neon deploy` | Alias de `config apply`: aplica la política de `neon.ts` | Sin flags, al proyecto de `.neon` (dev). A prod: `neon deploy --project-id <proyecto de prod> --no-env-pull`, para que no escriba URLs de prod en `.env.local` (lo usó una sesión real; **verificar** con `--help`). |
| `neon link` | Reemplaza a `set-context` (deprecado) para fijar el proyecto en la carpeta | |
| `neon api <ruta>` | Llamar cualquier ruta de la API de Neon con la sesión del CLI | `neon api --list` lista las rutas y `neon api <ruta> -X <método> --describe` muestra el body, sin llamar. Así se configura Neon Auth (2.1). |

### 2.1 Neon Auth: configuración por proyecto

Activar Neon Auth (`auth: true` en `neon.ts`) no deja el login listo: los valores por defecto no sirven para una app real. Se revisa y se configura **en los dos proyectos**, con la rama principal de cada uno (`production` en prod, `dev` en dev). Los ids de rama salen de `neon branches list --project-id <proyecto>`.

```bash
A=/projects/<proyecto>/branches/<id de la rama>/auth

neon api $A                        # base_url y jwks_url: la URL pública de Neon Auth (va a vars e infra.properties)
neon api $A/email_and_password     # ¿está activo el método de login? ¿el alta está abierta?
neon api $A/domains                # dominios de confianza
neon api $A/allow_localhost        # ¿acepta orígenes localhost?

# Activar email y contraseña; el alta, cerrada en prod (las cuentas las crea un admin) salvo que el producto pida registro abierto.
neon api $A/email_and_password -X PATCH -F enabled=true -F disable_sign_up=true
# Un dominio de confianza por frontend que hace login (la URL del Worker o el dominio propio).
neon api $A/domains -X POST -f domain=https://<frontend> -f auth_provider=better_auth
# localhost solo en dev.
neon api $A/allow_localhost -X PATCH -F allow_localhost=false
```

| Configuración | Prod | Dev |
|---|---|---|
| Método de login (`email_and_password.enabled`, OAuth…) | activo | activo |
| Alta de usuarios (`disable_sign_up`) | según el producto; en un backoffice, cerrada | según el producto |
| Dominios de confianza | los frontends de prod | los frontends de dev (incluidas las previews que hagan login) |
| `allow_localhost` | `false` | `true` |

**Chequeo:** un login con credenciales falsas contra `<base_url>/sign-in/email`, con el header `Origin` de cada frontend, responde `401 INVALID_EMAIL_OR_PASSWORD`; con un origen que no está en la lista, `403 INVALID_ORIGIN`. Si responde que el método está deshabilitado, falta el paso de `email_and_password`.

Con el alta cerrada, el primer usuario de prod se crea desde el panel de Neon (Auth → Users) o abriendo el alta un momento.

## 3. Trampas que ya nos pasaron

1. **Cuenta equivocada.** El login de Wrangler veía dos cuentas (la personal y la del proyecto) y un Hyperdrive quedó creado en la personal. Arreglo: `account_id` en cada `wrangler.jsonc`, `CLOUDFLARE_ACCOUNT_ID` exportada desde `infra.properties`, y verificar con `wrangler hyperdrive list` después de crear. `scripts/neon-hyperdrive.sh` avisa si encuentra uno con el mismo nombre en otra cuenta.
2. **URL con pooler en Hyperdrive.** Neon da dos URL: la del pooler (host con `-pooler`, en `DATABASE_URL`) y la directa (`DATABASE_URL_UNPOOLED`). Hyperdrive hace su propio pooling, así que va la **directa**. La del pooler es para conectarse desde afuera de Cloudflare.
3. **Secretos en el repo.** `.env.local`, `.neon`, `.dev.vars` y los archivos de secretos van en `.gitignore` **antes** de crearlos. Los scripts se niegan a seguir si no lo están. En `infra.properties` solo van IDs.
4. **Token sacado de la configuración de Wrangler.** Una sesión usó el token OAuth guardado por `wrangler login` para llamar a la API. No se hace: la API se llama con el `CLOUDFLARE_API_TOKEN` que cargó la persona, con los permisos que ella eligió.
5. **Workers placeholder.** Para conectar Workers Builds a una app que todavía no tiene código, se crea el Worker con un “Hello world” (`workers_dev: false`, `preview_urls: false`). El primer build real lo reemplaza. `scripts/cf-workers.sh --placeholder <app>`.
6. **Driver.** La api usa `pg` (node-postgres) con drizzle a través del binding de Hyperdrive; la prueba es `npm run dev -w @<scope>/api` y un `GET /health` que llegue a Neon.
7. **Workers Builds no se configura con Wrangler.** Una sesión intentó dejar los builds listos con Wrangler: no hay comandos para el Root directory, el build, las ramas, las previews ni los watch paths, y el permiso de `wrangler login` no alcanza para la API de Builds. Se cargaron los 13 campos a mano en el panel. Arreglo: `scripts/cf-builds.sh` imprime la checklist con los valores de cada Worker; la vía por API necesita un token de usuario con permiso de Workers Builds y está sin probar.
8. **Un solo proyecto de Neon.** Las guidelines piden dos proyectos (prod y dev) pero la primera versión de los scripts suponía uno, y buscaba `.neon` en la raíz. Ahora: `neon.project_id` es prod, `neon.dev.project_id` es dev, `.neon` vive en `packages/db` y apunta a dev. `scripts/neon-hyperdrive.sh` avisa si `.neon` apunta a prod o si los dos ids son el mismo.
9. **Las previews usaban el Hyperdrive de prod, y después el build de las ramas dejó de andar.** Primero el build de las ramas corría `npx wrangler versions upload` sin `--env` y tomaba la raíz, que es prod; se arregló con un `env.preview`. Cuando Cloudflare pasó los builds de las ramas a **Worker Previews**, `versions upload` empezó a fallar (*“The name in your wrangler.jsonc file must match the name of your Worker”*) y los push a `develop` no llegaban a dev. Arreglo, probado: el bloque `previews` del `wrangler.jsonc` con todos los bindings y `vars` de dev (no hereda nada de la raíz) y Preview command `npm run upload:preview` (`wrangler preview --name dev` en `develop`). Ver [`BASE_DE_DATOS.md`](BASE_DE_DATOS.md), sección 4, y [`CI_CD.md`](CI_CD.md).
10. **`app_user` con `BYPASSRLS`.** Un rol creado desde el panel de Neon o con `neon roles create` es miembro de `neon_superuser`, que tiene `BYPASSRLS`, `CREATEROLE` y `CREATEDB`: con él, RLS no filtra nada. Arreglo: crearlo con SQL y verificar con `pg_has_role('app_user', 'neon_superuser', 'member')` (`BASE_DE_DATOS.md`, sección 2).
11. **`auth: false` en `neon.ts` apaga Neon Auth.** No quiere decir “no tocar”: el próximo `neon deploy` lo desactiva. Si el proyecto usa Neon Auth, `auth: true`.
12. **`neon init` configuró los agentes de la máquina.** Sin `--no-agent-setup`, instala plugins de Neon en Claude Code, Codex y otros. No es parte del proyecto.
13. **`/health` decía `prod` en la máquina.** `wrangler dev` toma los `vars` de la raíz, que es prod. Arreglo: el script de dev pasa `--var APP_ENV:local` (`BASE_DE_DATOS.md`, sección 7).
14. **Cambiar la configuración de builds de los Previews.** Workers Builds la copia solo a los Previews nuevos: el Preview `dev`, que ya existía, siguió con la vieja. Arreglo: aplicarla también a los existentes (API de Builds, `PATCH /builds/workers/<tag>?patch_existing_previews=true`) o a mano. Prod sale solo del deploy de `main`; el rollback es `wrangler rollback`.

15. **Neon Auth "activado" pero sin poder loguearse.** El proyecto de prod tenía Neon Auth activo con el login por email y contraseña apagado, y ninguno de los dos proyectos tenía dominios de confianza: todo login desde el frontend volvía `INVALID_ORIGIN`. Además prod aceptaba orígenes `localhost`. Arreglo: la configuración de la sección 2.1 en los dos proyectos, con su chequeo.
16. **URL de Neon Auth con `neon env pull` de prod.** Para leer la URL de Neon Auth de prod se pensó en `neon env pull --branch production`, que escribe las credenciales de la base de prod en `.env.local`. No hace falta: `neon api /projects/<proyecto>/branches/<rama>/auth` la devuelve sin credenciales. La URL es pública y va en `vars`, no en `wrangler secret`.
17. **`infra.properties` desactualizado.** La URL de Neon Auth de dev anotada a mano quedó vieja (su JWKS daba 404) y la app de verdad usaba otra. Arreglo: en local, la URL sale del mismo `packages/db/.env.local` que la base (`NEON_AUTH_BASE_URL`, que escribe `neon env pull`), y la de `infra.properties` se verifica con `neon api …/auth`.
18. **`pg` en Workers: error al cerrar.** Con `pg` sobre Hyperdrive, `client.end()` dejaba un error no manejado ("This socket has been closed") en cada request: pg-cloudflare emite `error` y el `Client` no tenía listener. Arreglo: `client.on("error", …)` en `connectDb` (guidelines, sección 14.8). Lo destaparon los tests contra la base real.
19. **`@cloudflare/vitest-pool-workers` deprecado.** Pide Vitest 4 y no recibe más actualizaciones. Se usa `@cloudflare/vitest-plugin` (guidelines, sección 10), que soporta Vitest 5.

## 4. Qué va en cada lugar

| Dato | Dónde |
|---|---|
| Token de Cloudflare, API key de Neon | Terminal de la persona o `.env.local` (ignorado) |
| Connection strings de Neon | Las de dev del dueño: `packages/db/.env.local` (ignorado). Las de `app_user` para Hyperdrive: exportadas en la terminal de la persona solo mientras lo crea. Las de migración: secretos de GitHub. En Cloudflare, dentro de Hyperdrive |
| Secretos de la app | `wrangler secret` (y `.dev.vars` local, ignorado) |
| IDs: cuenta, Workers, Hyperdrive, Neon, Linear, Sentry | `infra.properties` (se commitea) |
| URL de Neon Auth de cada proyecto (pública) | `vars` del `wrangler.jsonc` y `infra.properties`; en local, `packages/db/.env.local` |
| IDs de bindings (Hyperdrive, KV, R2) | `wrangler.jsonc` de la app y `infra.properties` |
