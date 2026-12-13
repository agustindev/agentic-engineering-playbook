# Scripts de setup (bloque 6: Cloudflare, Neon, Hyperdrive)

Scripts bash para que el agente (o la persona) haga la configuración de Cloudflare y Neon con comandos, en lugar del panel. Salen de lo que hicieron dos sesiones de Claude Code en un proyecto real, una con Cloudflare y otra con Neon, incluidos los errores que tuvieron. La guía completa es [`../CLOUDFLARE_AUTOMATIZADO.md`](../CLOUDFLARE_AUTOMATIZADO.md) y la referencia de cada comando que usan, con sus trampas, es [`../WRANGLER_Y_NEON.md`](../WRANGLER_Y_NEON.md).

Se corren desde cualquier carpeta del repo del proyecto: `playbook/setup/scripts/<script>.sh`.

| Script | Paso | Qué hace |
|---|---|---|
| `cf-check.sh` | 6.0, 6.0.1 | Comprueba que el token esté activo y vea la cuenta del proyecto, que Wrangler lo use, que cada `wrangler.jsonc` fije `account_id` y que `.env.local`, `.neon` y los archivos de secretos estén en `.gitignore`. Anota la cuenta y el subdominio `workers.dev`. No crea nada. |
| `cf-workers.sh [app…]` | 6.3 | Construye y despliega cada app que todavía no tiene Worker. Con `--placeholder` crea un Worker "Hello world" sin URL pública para poder conectarlo a Builds antes de que haya código. Si el Worker ya existe, no lo toca (salvo `--deploy`). |
| `cf-builds.sh [app…]` | 6.4 a 6.4.5 | **Wrangler no configura Workers Builds**, así que por defecto imprime la checklist del panel: los 13 campos de cada Worker con sus valores (nombre, repo, Root directory `apps/<app>`, build con `cd ../..`, `wrangler deploy` en `main`, Preview command `npm run upload:preview` en las otras ramas, builds de otras ramas, watch paths Include y Exclude, Preview URLs). Los watch paths los calcula de las dependencias y los anota en `infra.properties`. No necesita token. Con `<app> --api` intenta la API de Builds (**sin probar**, necesita un token de usuario con permiso de Workers Builds); si falta el token o el permiso, se detiene y muestra la checklist. |
| `cf-secrets.sh <app> <archivo>` | 6.9 | Carga los secretos de un Worker con `wrangler secret bulk` desde un archivo local que escribió la persona. Se niega si el archivo no está en `.gitignore`. Muestra solo los nombres. |
| `neon-hyperdrive.sh <dev\|prod>` | 6.8, 6.9 | Crea el Hyperdrive del entorno con la URL del rol `app_user`, **directa**, que la persona exporta en su terminal (`DATABASE_URL_APP_USER_DEV` o `_PROD`); avisa si trae otro rol o el pooler. Lo crea en la cuenta del proyecto y avisa si quedó uno con el mismo nombre en otra cuenta. Lee `packages/db/.neon` (que apunta a dev) y anota `neon.dev.project_id`; avisa si apunta a prod. Comprueba que el id esté en `apps/api/wrangler.jsonc` (prod en la raíz, dev en el bloque `previews`). |

## Reglas que cumplen todos

- **Token:** lo carga la persona en su terminal (`export CLOUDFLARE_API_TOKEN=…`) o en `.env.local` (ignorado por git). Los scripts nunca lo piden, nunca lo imprimen y nunca lo sacan del archivo de configuración de Wrangler.
- **Cuenta:** sale de `cloudflare.account_id` en [`infra.properties`](../infra.properties.example), o de `CLOUDFLARE_ACCOUNT_ID`. Si están las dos y no coinciden, frenan. Siempre la pasan explícita: en un proyecto real, `wrangler login` veía dos cuentas y el Hyperdrive quedó creado en la cuenta personal.
- **infra.properties:** lo leen y lo van completando (IDs de Workers, tags, Hyperdrive, repo). Se niegan a guardar ahí algo con pinta de secreto.
- **Preguntan antes de crear** algo. `ASSUME_YES=1` responde que sí a todo, para cuando la persona ya lo aprobó.
- **Se pueden correr dos veces:** lo que ya existe se reutiliza o se deja como está.
- **No imprimen secretos** ni connection strings, y paran en el primer error (`set -euo pipefail`).
- Funcionan con el bash 3.2 de macOS. Necesitan `curl`, `jq`, `node` (`npx`) y, para `cf-builds.sh`, `gh`.

## Lo que no hacen (es de la persona)

Crear la cuenta de Cloudflare y el token, instalar la GitHub App de Cloudflare, escribir los valores de los secretos, crear el proyecto de Neon (o dar su API key) y cambiar los nameservers del dominio.

## Neon, antes de `neon-hyperdrive.sh`

Así lo hizo la sesión del proyecto real, con el CLI de Neon (`neon`, verificar los flags con `--help` porque cambian):

```bash
cd packages/db      # el CLI de Neon se corre desde el paquete de la base (guidelines, sección 14.8)
# Dos proyectos: <producto>-prod (rama production) y <producto>-dev (rama dev). .neon apunta a DEV.
neon init -y --org-id <org> --project-id <proyecto de dev> --branch dev --services postgres --package-manager npm
neon env pull        # escribe packages/db/.env.local (dev, rol dueño): tiene que estar en .gitignore, igual que .neon
neon deploy          # aplica neon.ts a dev
neon deploy --project-id <proyecto de prod> --no-env-pull   # a prod, sin escribir URLs de prod en .env.local
```

En los dos proyectos se crea el rol `app_user` sin `BYPASSRLS` (guidelines 7.1). Para cada entorno, la persona exporta en su terminal la URL de `app_user`, directa, y corre `neon-hyperdrive.sh dev` o `prod`; después hace `unset`.

La api usa el driver `pg` (node-postgres) con drizzle, a través de Hyperdrive. La prueba final es `npm run dev -w @<scope>/api` y un `GET /health` que llegue a Neon.

## Cómo se probaron

Con `bash -n`, `shellcheck` y contra una cuenta simulada (comandos `curl`, `npx` y `gh` falsos que responden como Cloudflare y GitHub), incluido correr cada uno dos veces. **No se probaron contra una cuenta real de Cloudflare**: el primer uso en un proyecto es la prueba de verdad. Si algo falla, corregí el script y esta tabla en el repo del playbook.
