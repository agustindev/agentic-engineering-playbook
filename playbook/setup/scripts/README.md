# Scripts de setup (repo de GitHub y bloque 6: Cloudflare, Neon, Hyperdrive)

Scripts bash para que el agente (o la persona) haga la configuración de GitHub, Cloudflare y Neon con comandos, en lugar del panel. Salen de lo que hicieron dos sesiones de Claude Code en un proyecto real, una con Cloudflare y otra con Neon, incluidos los errores que tuvieron. La guía completa es [`../CLOUDFLARE_AUTOMATION.md`](../CLOUDFLARE_AUTOMATION.md) y la referencia de cada comando que usan, con sus trampas, es [`../WRANGLER_AND_NEON.md`](../WRANGLER_AND_NEON.md).

Se corren desde cualquier carpeta del repo del proyecto: `playbook/setup/scripts/<script>.sh`.

| Script | Paso | Qué hace |
|---|---|---|
| `gh-initial-repo.sh <org>/<repo>` | arranque (repo) | Crea el repo **privado** en GitHub y sube `develop` (`gh repo create <org>/<repo> --private --source=. --remote=origin --push`); si ya existe, conecta `origin` y sube `develop` si falta. Crea `main` **por la API** en el mismo commit que `develop` (`gh api repos/<org>/<repo>/git/refs -f ref=refs/heads/main -f sha=<sha>`), sin `git push … main`, que bloquean `.claude/settings.json` y el pre-push. Deja `develop` como rama por defecto y los PR solo con merge commit (sin squash ni rebase). Se corre parado en `develop` con al menos un commit. |
| `cf-check.sh` | 6.0, 6.0.1 | Comprueba que el token esté activo y vea la cuenta del proyecto, que Wrangler lo use, que cada `wrangler.jsonc` fije `account_id` y que `.env.local`, `.neon` y los archivos de secretos estén en `.gitignore`. Anota la cuenta y el subdominio `workers.dev`. No crea nada. |
| `cf-workers.sh [app…]` | 6.3 | Construye (con npm o pnpm, según el lockfile) y despliega cada app que todavía no tiene Worker. Con `--placeholder` crea un Worker "Hello world" sin URL pública para poder conectarlo a Builds antes de que haya código. Si el Worker ya existe, no lo toca (salvo `--deploy`). |
| `cf-builds.sh [app…]` | 6.4 a 6.4.5 | **Wrangler no configura Workers Builds**, así que por defecto imprime la checklist del panel: los campos de cada Worker con sus valores (nombre, repo, Root directory `apps/<app>`, build con `cd ../..`, `wrangler deploy` en `main`, Preview command `npm run upload:preview` en las otras ramas, builds de otras ramas, watch paths Include y Exclude, Preview URLs). Los watch paths los calcula de las dependencias y los anota en `infra.properties`. No necesita token. Con `<app> --api` usa la API de Builds (probado al reconfigurar un Worker ya conectado; conectarlo desde cero, sin probar; necesita un token de usuario con permiso de Workers Builds y, si hay varios build tokens, `--build-token <uuid>`); si falta el token o el permiso, se detiene y muestra la checklist. |
| `cf-secrets.sh <app> <archivo> <dev\|prod>` | 6.9 | Carga los secretos desde un archivo local que escribió la persona. **prod:** los del Worker (`npx wrangler secret bulk <archivo>` desde `apps/<app>`). **dev:** los del Worker Preview `dev` (`npx wrangler preview secret bulk <archivo> --name dev`), que no hereda los de prod; el Preview `dev` tiene que existir (paso 6.4.4). Se niega si el archivo no está en `.gitignore` o si su nombre es del otro entorno (`.secrets.dev.json` con `prod`). Muestra solo los nombres y verifica que aparezcan en la lista. |
| `neon-hyperdrive.sh <dev\|prod>` | 6.8, 6.9 | Crea el Hyperdrive del entorno con la URL del rol `app_user`, **directa**, que la persona exporta en su terminal (`DATABASE_URL_APP_USER_DEV` o `_PROD`); avisa si trae otro rol (y ese aviso no lo contesta `ASSUME_YES`) o el pooler, y corta sin mostrarla si no empieza con `postgres://` o `postgresql://`. Lo crea con la API de Cloudflare, con la URL por stdin (no con `wrangler hyperdrive create --connection-string=…`, que la deja en los argumentos). Lo crea en la cuenta del proyecto y avisa si quedó uno con el mismo nombre en otra cuenta. Lee `database/.neon` (que apunta a dev) y anota `neon.dev.project_id`; avisa si apunta a prod. Comprueba que el id esté en `apps/api/wrangler.jsonc` en su lugar (prod en la raíz, dev en el bloque `previews`) y frena si está en el del otro entorno. |

## Reglas que cumplen todos

- **Token:** lo carga la persona en su terminal (`export CLOUDFLARE_API_TOKEN=…`) o en `.env.local` (ignorado por git). De `.env.local` se leen solo las claves que hacen falta (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), sin ejecutar el archivo; lo exportado en la terminal gana. Los scripts nunca lo piden, nunca lo imprimen, nunca lo sacan del archivo de configuración de Wrangler y nunca lo pasan como argumento (a `curl` le llega por un descriptor, no se ve en `ps`).
- **Cuenta:** sale de `cloudflare.account_id` en [`infra.properties`](../infra.properties.example), o de `CLOUDFLARE_ACCOUNT_ID`. Si están las dos y no coinciden, frenan. Siempre la pasan explícita: en un proyecto real, `wrangler login` veía dos cuentas y el Hyperdrive quedó creado en la cuenta personal.
- **infra.properties:** lo leen y lo van completando (IDs de Workers, tags, Hyperdrive, repo). Se niegan a guardar ahí algo con pinta de secreto.
- **Preguntan antes de crear** algo. `ASSUME_YES=1` responde que sí, para cuando la persona ya lo aprobó; **no** contesta los avisos de riesgo (por ejemplo, un Hyperdrive con un rol que no es `app_user`): esos los responde la persona en su terminal.
- **Sin terminal** (un agente corre sin TTY), una pregunta no se contesta "no" en silencio: el script corta y dice "si la persona ya aprobó, corré con `ASSUME_YES=1`". Lo que en una terminal se elegiría de una lista va por flag (`cf-builds.sh --build-token <uuid>`).
- **Argumentos:** una opción sin valor o desconocida corta con un mensaje claro. `-h` o `--help` muestra el uso.
- **Gestor de paquetes:** npm por defecto, pnpm si hay `pnpm-lock.yaml` en la raíz (igual que los workflows). Wrangler: el del proyecto (`node_modules/.bin` de la app o de la raíz); solo si no hay, `npx --yes wrangler`.
- **wrangler.jsonc:** se lee como JSONC de verdad (con node: comentarios y comas finales), solo los campos de primer nivel; lo de `previews` se mira aparte.
- **Se pueden correr dos veces:** lo que ya existe se reutiliza o se deja como está.
- **No imprimen secretos** ni connection strings, y paran en el primer error (`set -euo pipefail`).
- Funcionan con el bash 3.2 de macOS. Necesitan `curl`, `jq`, `node` (`npx`) y, para `cf-builds.sh` y `gh-initial-repo.sh`, `gh`.

## Lo que no hacen (es de la persona)

Crear la cuenta de Cloudflare y el token, instalar la GitHub App de Cloudflare, escribir los valores de los secretos, crear el proyecto de Neon (o dar su API key) y cambiar los nameservers del dominio.

## Neon, antes de `neon-hyperdrive.sh`

Así lo hizo la sesión del proyecto real, con el CLI de Neon (`neon`, verificar los flags con `--help` porque cambian):

```bash
cd database          # el CLI de Neon se corre desde el paquete de la base (guidelines, sección 14.8)
# Dos proyectos: <producto>-prod (rama production) y <producto>-dev (rama dev). .neon apunta a DEV.
neon init -y --org-id <org> --project-id <proyecto de dev> --branch dev --services postgres --package-manager npm
neon env pull        # escribe database/.env.local (dev, rol dueño): tiene que estar en .gitignore, igual que .neon
neon deploy          # aplica neon.ts a dev
neon deploy --project-id <proyecto de prod> --no-env-pull   # a prod, sin escribir URLs de prod en .env.local
```

En los dos proyectos se crea el rol `app_user` sin `BYPASSRLS` (guidelines 7.1). Para cada entorno, la persona exporta en su terminal la URL de `app_user`, directa, y corre `neon-hyperdrive.sh dev` o `prod`; después hace `unset`.

La api usa el driver `pg` (node-postgres) con drizzle, a través de Hyperdrive. La prueba final es `npm run dev -w @<scope>/api` y un `GET /health` que llegue a Neon.

## Cómo se probaron

Con `bash -n`, `shellcheck` (también en el CI del repo del playbook) y contra una cuenta simulada (comandos `curl`, `wrangler` y `gh` falsos que responden como Cloudflare y GitHub), incluido correr cada uno dos veces. `gh-initial-repo.sh` se probó contra un remoto git local que hacía de GitHub. La sintaxis de `wrangler preview secret` se revisó con `--help` de wrangler 4.173 (beta abierta). **No se probaron contra una cuenta real de Cloudflare**: el primer uso en un proyecto es la prueba de verdad. Si algo falla, corregí el script y esta tabla en el repo del playbook.
