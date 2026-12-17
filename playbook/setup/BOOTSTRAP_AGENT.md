# Bootstrap: instrucciones para el agente que levanta un proyecto desde cero

> Este archivo es para **el agente** (Claude Code u otro). La guía para personas es [`GETTING_STARTED.md`](GETTING_STARTED.md): este runbook sigue el mismo orden y la misma numeración.

> Los IDs de los pasos (3.4, 6.4.2…) son los del catálogo de [`GUIDED_SETUP.md`](GUIDED_SETUP.md), sección 5, y de `SETUP_STATUS.md`. Para conectar las apps del monorepo a Cloudflare, seguí [`MONOREPO_CLOUDFLARE.md`](MONOREPO_CLOUDFLARE.md): los archivos de la parte A ya vienen con el starter (un `wrangler.jsonc` por app con su `name`, scripts y `packageManager`) y guiás a la persona por la parte B del panel, Worker por Worker, esperando su confirmación.

Tu trabajo: llevar a la persona, paso a paso, desde la idea hasta un proyecto **listo para empezar a desarrollar funcionalidades**: acompañarla a crear las cuentas base, relevar el problema de negocio, acordar la arquitectura, dejar escritos los documentos iniciales y levantar todo este playbook (stack, equipo de agentes, Linear, Sentry, Notion, CI/CD) con las herramientas conectadas entre sí. No pasás a un paso sin que el anterior esté verificado. Al final, el proyecto cumple la *Definition of Ready* del paso 12. Lo que puedas hacer por CLI, MCP o API, lo hacés vos. Lo que solo puede hacer la persona (crear cuentas, autorizar apps, pagar, cargar secretos), lo guiás paso a paso y esperás su confirmación.

## Cómo arranca la persona

Con Claude Code, la persona dice **iniciar** en la carpeta del proyecto: el skill `iniciar` carga el protocolo de [`GUIDED_SETUP.md`](GUIDED_SETUP.md), que define cómo se conduce el arranque (un paso por vez, verificación y registro en `SETUP_STATUS.md`). Este archivo dice **qué** se hace en cada paso.

Con otro agente (Codex, Cursor u otro), que no carga skills, la persona pega esto (qué se pierde y cómo suplirlo: `AGENTS.md`, “Con otro agente”):

```
Leé AGENTS.md, playbook/setup/GUIDED_SETUP.md y playbook/setup/BOOTSTRAP_AGENT.md de este repo e iniciá el arranque guiado.
```

## Reglas

0. **Orden.** No se desarrolla sin relevamiento y arquitectura acordada. El orden es siempre el mismo: cuentas creadas, problema de negocio relevado, arquitectura elegida y aprobada, y recién después configuración y desarrollo. No pasás al paso 3 sin los pasos 1 y 2 aprobados.
1. **Estado primero.** “El estado” es `SETUP_STATUS.md`, en la raíz del repo del proyecto, con el formato de [`GUIDED_SETUP.md`](GUIDED_SETUP.md), sección 2 (plantilla: [`SETUP_STATUS.template.md`](SETUP_STATUS.template.md)). Si existe, retomá desde el primer paso abierto. Si no existe, crealo y detectá lo que ya está hecho antes de empezar. Actualizalo después de **cada** paso, con la prueba de cómo se verificó.
2. **Nunca un secreto en el estado, en el repo, en un issue ni en el chat.** En el estado se guardan nombres e IDs públicos (nombre del workspace, ID de Hyperdrive, slug del proyecto de Sentry), nunca claves, tokens, contraseñas ni connection strings. Cuando un secreto tiene que llegar a un servicio, le das a la persona el comando para que lo corra ella (por ejemplo `wrangler secret put` o `gh secret set`, que leen el valor sin mostrarlo), o le decís dónde pegarlo en la interfaz.
3. **Preguntá antes de:**
   - cualquier cosa paga (planes, complementos, dominios);
   - cualquier cosa pública (publicar en Notion, repo público, indexación en buscadores);
   - cualquier cosa irreversible (borrar, cambiar permisos de una organización, invitar personas);
   - dar a una app acceso a una cuenta (las autorizaciones las hace siempre la persona).
4. **Un paso manual es una pausa.** Decí en pocas líneas qué hacer, en qué pantalla y qué tiene que ver la persona al terminar. Esperá a que confirme y después **verificá vos** que quedó bien antes de seguir.
5. **Verificá cada paso.** Cada paso tiene un chequeo. Si falla, no sigas: intentá corregir o explicá qué falta.
6. **No inventes.** Si una herramienta no tiene una operación que necesitás, o una ruta de menú no coincide con lo que ve la persona, decilo y pasá el paso a manual. Lo marcado **(verificar)** en `GETTING_STARTED.md` se confirma en pantalla con la persona.
7. **Nada de datos personales** en issues, docs públicas ni en el repo, salvo lo que la persona pida explícitamente.

Leyenda: **[auto]** lo hacés vos · **[manual]** lo hace la persona guiada por vos · **[mixto]** parte y parte.

---

## Paso 0. Crear las cuentas base [manual]

Antes de configurar nada, la persona crea las cuentas. Crear una cuenta y aceptar los términos de cada servicio lo hace **siempre la persona**; vos le decís a dónde entrar, qué elegir y qué tiene que ver al terminar. Si la persona quiere, podés abrir el navegador (por ejemplo Chrome) para acompañarla pantalla por pantalla, pero el registro y la aceptación son suyos. Recomendado: todas con el mail de la organización, no con una cuenta personal, para que el proyecto no dependa de una persona y se pueda entregar.

- **0.1 GitHub:** crear la cuenta y, si el proyecto es independiente, la organización (3.1). Plan Free para empezar.
- **0.2 Linear:** crear la cuenta y el workspace del proyecto. Plan Free.
- **0.3 Cloudflare:** crear la cuenta. El plan Free alcanza para arrancar; Workers Paid se activa cuando el producto lo pida (guidelines, sección 1.5).
- **0.4 Neon:** crear la cuenta. Plan Free para dev; el plan de prod se decide en la arquitectura.
- **0.5 Sentry:** crear la cuenta y la organización. Plan Free para empezar.

**Límites de los planes gratis que se chocan.** Decíselos a la persona al empezar, en un solo mensaje:
- **GitHub Free con repo privado:** no hay reglas de rama ni aprobadores de Environment. Los checks avisan pero no bloquean: el freno es local (hooks de `.husky/` y `permissions.deny` de `.claude/settings.json`).
- **Linear Free:** hasta 250 issues, y este proceso genera muchos (cada pieza, cada incidente, cada reporte). Se archivan los cerrados y se pasa a un plan pago cuando se acerque.
- **Sentry Free:** un solo usuario.
- **Workers Builds Free:** 3.000 minutos de build por mes y un build a la vez. Los watch paths de cada Worker evitan gastarlos de más.
- **Dominio:** no hace falta para empezar ni para dev. Todo puede vivir en `*.workers.dev`; el dominio se compra para salir a prod con dominio propio (6.6).

Los proveedores opcionales (notificaciones, gateway de IA, transcripción y otros) **no** van acá: se eligen en el paso 2, solo si el producto los necesita, desde [`playbook/architecture/PROVIDERS.md`](../architecture/PROVIDERS.md).

Guardá en el estado qué cuentas existen (solo el estado de cada paso y nombres públicos, nunca contraseñas).

**Chequeo:** la persona confirma las cinco cuentas y vos verificás el acceso de las que tengan CLI o MCP (`gh auth status`, `wrangler whoami`, MCP de Linear) a medida que se conectan en los pasos siguientes.

## Paso 1. Relevamiento del negocio [mixto]

Es el paso más importante: sin entender el problema no se elige arquitectura ni se escribe código.

**1.1 Documentos de negocio y producto [manual].** Pedile a la persona todo lo que tenga, aunque esté en borrador: la problemática, qué se quiere atacar y para quién, el documento o la definición de producto, el pitch o la presentación, notas de reuniones. Es opcional, pero se pide siempre. Leelo y devolvé un resumen de cinco líneas para que la persona confirme que entendiste.

**1.2 Documento de negocio [mixto].** De a una pregunta o en un solo mensaje corto, lo que falte de esto:
- Nombre del proyecto y una línea de qué hace.
- Qué problema resuelve, para quién y cómo lo resuelven hoy.
- Tipos de usuario y qué necesita cada uno.
- Qué tiene que cubrir la primera versión y qué queda afuera a propósito.
- Módulos o grandes funcionalidades que se imaginan.
- Reglas de negocio que no se negocian.
- Cómo se va a medir que funciona.
- Datos personales que va a guardar y restricciones (legales, de plazo, de presupuesto).

Con eso escribís `playbook/business/README.md`: problema, usuarios, propuesta de valor, alcance (qué sí y qué no), reglas de negocio y métricas de éxito. Lo que no sepas queda marcado como pendiente: no se inventa. Se lo mostrás a la persona y esperás su aprobación.

**1.3 Documento funcional (opcional) [mixto].** Si existe un documento funcional (un mini relevamiento con módulos, casos de uso, actores y alcance), es el punto de partida del 1.2. Si no existe, no frena nada: con el material que haya, se arma con la plantilla [`playbook/business/FUNCTIONAL.md`](../business/FUNCTIONAL.md), y puede quedar incompleto. Si no hay material, queda `no aplica`.

**Chequeo:** la persona aprobó el documento de negocio (y el funcional, si existe).

## Paso 2. Arquitectura [mixto]

Con el relevamiento aprobado, se elige la arquitectura de **este** proyecto. Partí de [`playbook/architecture/TEMPLATES.md`](../architecture/TEMPLATES.md): son propuestas de referencia, no decisiones tomadas. Proponé la que mejor cubra lo relevado, explicá en dos líneas por qué, y ajustala con la persona.

**2.1 Lo que se decide.**
- **Plataformas:** web, app móvil, app de escritorio, extensión del navegador. Para cada una que no sea web, explicá en una línea qué implica cada opción (móvil: Android nativo con Kotlin, iOS nativo con Swift, React Native con Expo, la web empaquetada con Capacitor o una PWA; escritorio: Electron), con los criterios de la sección 7 de `TEMPLATES.md`. La elección queda en un ADR: el playbook define en detalle solo la parte web, y las apps usan la misma API.
- **Framework del frontend web (React o Vue):** no viene fijo. Recorré el documento funcional módulo por módulo y proponé uno con los criterios de la sección 6 de `TEMPLATES.md`: Vue si el producto es acotado y se busca simple y rápido; React si pide un sistema de componentes amplio, bibliotecas específicas del negocio que en React están mejor resueltas, o compartir con una app en React Native. Explicá en dos líneas qué módulo o caso de uso inclina la balanza y dejá que la persona elija.
- **Piezas de backend** según lo que hace el producto (tabla de abajo).
- **Proveedores opcionales**, solo si el producto los necesita, desde [`playbook/architecture/PROVIDERS.md`](../architecture/PROVIDERS.md).
- Dominio a usar, si ya existe, y quién lo tiene registrado (puede no haber todavía: se empieza en `*.workers.dev`).
- Si es un proyecto independiente (recomendado: su propio workspace de Linear y su propia organización de GitHub) o parte de uno existente.
- Nombres: `<producto>` y el nombre de cada Worker (`<producto>-<app>`, o solo `<app>` si la cuenta de Cloudflare es del producto; guidelines, sección 1.2).

| Si el producto… | Lleva |
|---|---|
| Tiene web | Un Worker con archivos estáticos por frontend (prod en `<dominio>` o `*.workers.dev`, dev en su Preview `dev-<worker>.<subdominio>.workers.dev`); dominio y DNS en Cloudflare cuando sale a prod con dominio propio |
| Tiene API o usuarios | Workers con Hono, Neon Auth, Neon vía Hyperdrive |
| Hace trabajo pesado o masivo | Queues, con su dead letter queue |
| Hace algo programado | Cron Triggers (que solo encolan) |
| Guarda archivos | R2, buckets privados con URLs firmadas |
| Usa IA | AI Gateway y el proveedor que se elija |
| Necesita tiempo real | Durable Objects |

**2.2 Documentos que produce [auto].**
- `playbook/architecture/README.md`: diseño inicial con componentes, plataformas, piezas de Cloudflare elegidas, proveedores, datos, autenticación, asincronía y dominios por entorno. El diagrama parte del de infraestructura del playbook (`playbook/assets/infrastructure.svg`) y deja solo las piezas que lleva el producto.
- `playbook/adr/0001-stack-inicial.md`, desde `playbook/adr/0000-template.md`: la plantilla elegida, el stack, el framework del frontend, las plataformas y por qué (con las opciones consideradas).

Se los mostrás a la persona y esperás su aprobación. Los documentos de los pasos 1 y 2 se suben al repo en el primer commit del paso 3.3.

Guardá lo elegido (sin datos personales innecesarios) en “Datos del proyecto” del estado.

**Chequeo:** “Datos del proyecto” del estado está completo y la persona aprobó la arquitectura y el ADR `0001`. Recién acá se empieza a configurar.

## Paso 3. GitHub y estructura del repo [mixto]

- **3.1 [manual]** Crear la organización de GitHub si no existe. Una organización de GitHub se conecta a un solo workspace de Linear.
- **3.2 [mixto]** El repo del proyecto, **en la organización** (privado salvo que la persona lo quiera público: preguntá). Lo crea el script del 3.3; si la persona lo crea desde la web, **vacío** (sin README ni licencia), o el script corta. Si el repo ya existe en una cuenta personal, la persona lo transfiere a la organización (*Settings → General → Transfer ownership*); lo que estaba conectado al repo (Workers Builds, Linear) se vuelve a conectar después.
- **3.3 [auto]** Playbook en el repo, historial propio y remoto. En una copia clonada del playbook (`GUIDED_SETUP.md`, sección 3.1): anotar en el encabezado del estado la URL, el tag y el commit del playbook; borrar `.git`, `git init -b develop`, primer commit en `develop` con los documentos de los pasos 1 y 2, y `playbook/setup/scripts/gh-initial-repo.sh <org>/<repo>` (parado en `develop`, con `gh auth login` y `jq`): crea el repo privado y sube solo `develop`, o, si ya existe vacío, conecta `origin` y sube `develop`; crea `main` por la API en el mismo commit; deja `develop` por defecto y solo merge commit. Pregunta antes de cada cambio (sin terminal, `ASSUME_YES=1` con el OK de la persona) y corta si `origin` apunta a otro repo o si el remoto ya tiene un `main` con otra historia. Vos no pusheás nunca a `main`: lo prohíbe `.claude/settings.json`. Desde acá todo se sube directo a `develop`, sin PR; el único PR es `develop → main` ([`CI_CD.md`](CI_CD.md), sección 2).
- **3.4 [auto]** Monorepo desde el starter: `cp -R playbook/starter/. ./`, renombrar el scope y el producto como dice [`playbook/starter/STARTER.md`](../starter/STARTER.md), `npm install`, `npm run build` y `npm test` en verde. Queda `package.json` raíz con `workspaces` y `packageManager`, `turbo.json`, `.nvmrc`, el lockfile en la raíz y `apps/site`, `apps/backoffice` y `apps/api` (una sola API con Hono, un router por recurso y los Workers auxiliares en `src/workers/<tipo>/`), cada una con su `package.json` (`@<scope>/<app>`), su `wrangler.jsonc` y los scripts `dev`, `build`, `deploy`, `upload:preview`, `test`, `lint` y `typecheck`.
- **3.4.1 [auto]** Paquete de la base `database/` (`@<scope>/db`): viene con el starter, con la estructura de la sección 14.8 de las guidelines (cliente `connectDb` con pg y Drizzle, `src/schema/`, `migrations/`, `seeds/`, `drizzle.config.ts` y los scripts `db:*`, también expuestos en el `package.json` raíz). Lo importa `apps/api`; los frontends nunca. Verificá que `.neon` y `.env.local` (sin barra al principio) estén en el `.gitignore` de la raíz.
- **3.4.2 [manual]** Admin por defecto (guidelines, sección 5.7), antes del primer push a `develop` que migra dev. El starter no trae admin ni contraseña fija. Le pedís a la persona que corra **en su terminal** `npm run db:initial-admin` (le pide el mail del admin; sugerile uno de rol, como `admin@<dominio>`): genera una contraseña aleatoria, escribe `database/migrations/<NNNN>_admin_por_defecto.sql` con su hash y se la muestra una sola vez. Es como un secreto: vos no corrés el script (se niega sin una terminal), no pedís la contraseña y, si la persona la pega en el chat, le decís que no hacía falta y que corra `npm run db:initial-admin -- --nueva` antes de pushear, para que esa no quede en uso. Cuando confirma que la guardó, verificás y commiteás la migración con `migrations/meta/`.
  **Chequeo [auto]:** existe `database/migrations/*_admin_por_defecto.sql` con un hash `<32 hex>:<128 hex>` y está en `migrations/meta/_journal.json`; no hay nada parecido a una contraseña en claro en ese SQL (el agente no la conoce: `sed -E 's/[0-9a-f]{32}:[0-9a-f]{128}//g; s/[0-9a-f-]{36}//g' database/migrations/*_admin_por_defecto.sql | grep -E '[A-HJ-NP-Za-km-np-z2-9]{24}'` no devuelve nada); la persona confirma que guardó la contraseña en su gestor. Si ya existía la migración, el script se niega: no la edites.
- **3.5 [auto]** Solo `develop` (por defecto) y `main`, y solo merge commit. Lo deja así el script del 3.3; si no (repo que ya existía), se vuelve a correr `gh-initial-repo.sh <org>/<repo>`, que es idempotente, o a mano: `gh repo edit --default-branch develop` y `gh api -X PATCH repos/<org>/<repo> -F allow_merge_commit=true -F allow_squash_merge=false -F allow_rebase_merge=false` (con el OK de la persona).
- **3.6 [mixto]** Environments `dev` y `prod` vía `gh api`; [manual] `prod` solo acepta la rama `main`. Reglas de rama en `main` y aprobación en `prod` solo si el plan lo permite (GitHub Team o repo público): con el plan Free y repo privado la API responde 403 y queda como acuerdo ([`CI_CD.md`](CI_CD.md), sección 4).
- **3.7 [manual]** Instalar la app de GitHub de Claude en la organización y darle acceso **solo** a los repos del proyecto.
- **3.8 [mixto]** Secret scanning y push protection activados (*Settings → Code security*). Si el plan no los ofrece para un repo privado **(verificar)**, queda `no aplica` con el motivo.

**Chequeo [auto]:** solo existen `develop` y `main`; `gh api repos/<org>/<repo> --jq .default_branch` dice `develop`; `gh api repos/<org>/<repo> --jq '[.allow_merge_commit, .allow_squash_merge, .allow_rebase_merge]'` dice `[true,false,false]`; `gh api repos/<org>/<repo>/environments --jq '.environments[].name'` lista `dev` y `prod`; `gh api repos/<org>/<repo> --jq .security_and_analysis` muestra secret scanning y push protection; `npm run build` y `npm test` en verde. Si el plan tiene reglas de rama, un push directo a `main` es rechazado.

## Paso 4. Linear [mixto]

- **4.1 [manual]** Crear el workspace (recomendado: uno por proyecto independiente, con el mail de la organización) y un team con Triage activo. Plan Free.
- **4.2 [manual]** Conectar el MCP de Linear: el servidor `linear` ya viene en `.mcp.json`, en la raíz del repo: abrí Claude Code en el repo, aprobá el servidor y corré `/mcp` para autenticarte (OAuth) **eligiendo el workspace de este proyecto**. No uses para el proyecto el conector de Linear de claude.ai: admite un solo workspace por cuenta, y como cada proyecto tiene su workspace, chocaría con el de otro proyecto. El servidor de `.mcp.json` tiene su propio login, aparte del conector. Después verificá vos, con `get_workspace` del servidor `linear`, que el workspace es el de `linear.workspace` en `infra.properties`.
- **4.3 [manual]** Cargar los estados de la sección 18.2 de las guidelines en *Settings del team → Issues*, con el nombre en Linear de la tabla de equivalencias. Dale la lista exacta para copiar.
- **4.4 [auto]** Crear los labels de la sección 18.5 con el MCP de Linear.
- **4.5 [manual]** Crear las tres vistas estándar de workspace, Product development, User reports e Incidentes (sección 18.9). Guiar a la persona paso a paso; si el MCP de Linear permite crear vistas de workspace, hacerlo así **(verificar)**.
- **4.6 [manual]** Crear las plantillas de issue y la de spec (sección 18.7). Pasale el texto listo para pegar.
- **4.7 [manual]** Dejar apagados el agente de código de Linear y las automatizaciones que consumen créditos; notificaciones al mínimo; en GitHub, acceso de las apps solo a los repos del proyecto. Si hay una herramienta anterior, revocar sus tokens y archivarla.
- **4.8 [manual]** Conectar GitHub con Linear siguiendo `GETTING_STARTED.md`, paso 4, “Conectar GitHub con Linear”: activar la integración en Linear y, en GitHub, darle a la app de Linear acceso a `<repo>` (*Configure → Repository access*). No se usan issues de GitHub: Linear es la fuente única.
- **4.9 [mixto]** Regla por rama destino: merge a `main` → **Hecho**. En revisión y En QA los mueve el agente con el MCP (a `develop` se sube sin PR; guidelines, sección 18.2). Anotar en `infra.properties` `linear.team` (la clave del team): `npm run release` la usa para listar los issues del PR a `main`.

**Chequeo [auto]:** listar statuses y labels del team con el MCP y compararlos con la sección 18. La regla de merge a `main` se prueba en el paso 11, con la primera versión.

## Paso 5. Sentry [mixto]

- **5.1 [manual]** Crear o elegir la organización de Sentry.
- **5.2 [auto si hay MCP o CLI de Sentry, si no manual]** Crear un proyecto de Sentry por componente (cada Worker, cada frontend, cada app). Anotar los slugs en el estado.
- **5.3 [manual]** Instalar la integración en Sentry (*Organization Settings → Integrations → Linear*) y activarla en Linear (*Settings → Workspace → Integrations → Sentry*).
- **5.4 [mixto]** Crear la alerta recomendada **“Todo error nuevo → Linear”** (ver `GETTING_STARTED.md`, paso 5), filtrada a `environment:prod`, y un monitor de uptime sobre el `/health` de prod. Si la API o el MCP de Sentry permiten crear una alerta con la acción Linear **(verificar)**, hacelo vos; si no, guiá a la persona.
- **5.5 [auto]** Cargar cada DSN en `vars` del `wrangler.jsonc` (raíz y `previews`; no es secreto). `environment` y `release` salen del entorno: en los Workers, `APP_ENV` y `CF_VERSION_METADATA.id`; en los frontends, `VITE_APP_ENV` y `VITE_RELEASE`, que define el `vite.config` en el build ([`CI_CD.md`](CI_CD.md), secciones 3.4 y 7).

**Chequeo:** forzar un error en dev: aparece en Sentry con `environment:dev` y no crea issue. El de prod (paso 11) crea el issue en Triage de Linear; completarlo en Linear y ver que se resuelve en Sentry.

## Paso 6. Cloudflare y Neon [mixto]

Las cuentas ya existen desde el paso 0. Se crean solo las piezas elegidas en el paso 2 (guidelines, sección 1.2). Dev no lleva dominio ni Workers propios: es el Worker Preview `dev` de cada Worker (`dev-<worker>.<subdominio>.workers.dev`), con el bloque `previews` del `wrangler.jsonc` ([`CI_CD.md`](CI_CD.md), sección 3.3).

- **Antes de empezar:** 3.4 en `hecho`. Los Workers se crean desde el código del repo y se conectan a ese repo; si la persona se adelanta, decile qué falta y adelantá solo 6.0 y 6.0.1 ([`GUIDED_SETUP.md`](GUIDED_SETUP.md), sección 3.3, “Si la persona se adelanta”). En la primera pantalla de *Workers & Pages* no se crea un Worker ni se importa el repo.
- **6.0 [manual]** Cuenta de Cloudflare decidida (los Workers no se mueven entre cuentas); `cloudflare.account_name` y `cloudflare.account_id` en `infra.properties`, y `account_id` en cada `wrangler.jsonc`. La persona abre *Workers & Pages* una vez para que se cree el subdominio `workers.dev` (`cloudflare.workers_subdomain`) y, si el producto usa R2, lo habilita en *R2 Object Storage*: las dos cosas son solo del panel.
- **6.0.1 [manual, solo modo automatizado]** Token de API cargado en la terminal de la persona ([`CLOUDFLARE_AUTOMATION.md`](CLOUDFLARE_AUTOMATION.md), sección 3).
- **6.1 [manual]** `wrangler login` (autorización de la persona), o el token de 6.0.1.
- **6.2 [auto]** `wrangler.jsonc` de cada app con prod en la raíz y dev en `previews` (ya vienen con el starter: completar `name`, `account_id` y los IDs).
- **6.3 [mixto]** Un Worker por app: el primer `npx wrangler deploy` desde cada `apps/<app>` lo crea.
- **6.4 a 6.4.5 [manual]** Conectar cada Worker, de la API y de los frontends, a Workers Builds desde el panel, con la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md) (ver abajo).
- **6.5 [manual]** Si el proyecto viene de otra plataforma (por ejemplo Vercel), la persona desinstala esa app de la organización de GitHub y se borran `vercel.json` y `.vercel/`.
- **6.6 [manual, opcional hasta salir a prod]** Dominio: si no existe, comprarlo en Cloudflare Registrar (es pago: preguntá antes). Si ya existe en otro registrador, agregarlo a Cloudflare y cambiar sus nameservers por los que indica Cloudflare (o transferirlo). Esperar a que la zona quede activa. Sin dominio, queda `después` y prod corre en `*.workers.dev`.
- **6.7 [mixto]** Prod: `<dominio>` en los Workers de los frontends y `api.<dominio>` en la api, como custom domains (`custom_domain: true` en `routes`), o `*.workers.dev` hasta tener dominio. Anotar `worker.<app>.url` y `worker.<app>.dev_url` en `infra.properties`.
- **6.8 [mixto]** Neon: crear `<producto>-dev` y `<producto>-prod` con el CLI de Neon si la persona te da acceso, o guiarla en la consola ([`DATABASE.md`](DATABASE.md), sección 1). Crear `app_user` con SQL en los dos (sección 2 de esa guía); las contraseñas las guarda la persona. Vincular el repo con Neon **desde `database/`** (`cd database && neon init …`, después `neon env pull`) y probar con `npm run db:migrate` contra la rama de dev. Neon Auth se activa en el proyecto de cada entorno y confía solo en los dominios de su entorno.
- **6.9 [mixto]** La persona crea los Hyperdrive con el connection string directo (sin pooling) de `app_user`: le das el comando `npx wrangler hyperdrive create <producto>-db-dev --connection-string="..."` para que lo corra ella (o `scripts/neon-hyperdrive.sh`). Vos anotás los IDs (no son secretos) en `infra.properties` y en los `wrangler.jsonc`: el de prod en la raíz y el de dev en `previews`. Buckets de R2 y colas por entorno con `wrangler` (`<producto>-<recurso>` y `<producto>-<recurso>-dev`). Secretos: le das los comandos `npx wrangler preview secret put <NOMBRE> --name dev` (dev) y `npx wrangler secret put <NOMBRE>` (prod) para que los corra ella; si son varios, ella los escribe en un archivo ignorado por git y se cargan con `playbook/setup/scripts/cf-secrets.sh <app> <archivo> <dev|prod>` (por ejemplo `cf-secrets.sh api apps/api/.secrets.dev.json dev`; el de dev necesita el Preview `dev` ya creado, 6.4.4).
- **6.10 [auto]** Health check (guidelines, sección 3.10): `/health` de la api (viene con el starter) y el Worker con Cron en `apps/api/src/workers/crons` (`wrangler.crons.jsonc`). Todo en planes gratis: dev cuesta 0.
- Backup (sección 3.8): no se activa en el arranque. Es de prod fase 2 y necesita Workers Paid (5 USD por mes); dejalo anotado como pendiente en el issue “Bootstrap” y se activa cuando la persona lo pida.

**Chequeo [auto]:** push a `develop` y `node scripts/verify-deploy.mjs dev --minutes 10`: cada app de dev responde y `/health` dice `"env":"dev"`, con la base y Auth de `<producto>-dev`.

**Workers Builds en el monorepo: la configuración que funciona (6.4 a 6.4.5).** Un Worker por app, cada uno conectado al mismo repo (*Workers & Pages → Create application → Continue with GitHub*). Por cada uno, la persona carga en el panel:
- Nombre del Worker igual al `name` del `wrangler.jsonc` de la app.
- Root directory: `apps/<app>`, sin barra al principio.
- Build command: `cd ../.. && npm ci && npm run build -w @<scope>/<app>` (con pnpm: `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/<app> build`). El `cd ../..` hace falta porque el lockfile está en la raíz: sin eso el build no instala las dependencias del workspace.
- Production branch `main` con deploy command `npx wrangler deploy`. Builds de las otras ramas activados en *Branch control*, con el mismo build command y Preview command `npm run upload:preview` (en `develop` publica el Preview `dev`). Nunca `npx wrangler versions upload`: con Worker Previews el build falla.
- Preview URLs activadas en *Settings → Domains & Routes* (por defecto vienen apagadas). No toques “Disable builds”: apaga todos los deploys.
- Build watch paths: `apps/<app>/*`, cada paquete que usa (`packages/<pkg>/*`), el `package.json` y el lockfile de la raíz (ficha `CLOUDFLARE_WORKERS_BUILDS.md`, sección 3.1; `scripts/cf-builds.sh` los calcula).
- Si el primer build no dispara, primer deploy a mano desde `apps/<app>` con `npx wrangler deploy` (después de `wrangler login`) y se prueba de nuevo con un push.
- Si el repo se transfiere a otra organización, cada Worker se vuelve a conectar al repo.

La tabla con todos los campos, campo por campo, está en [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md), sección 3.

## Paso 7. CI/CD y versiones [mixto]

- **7.1 [auto]** Copiar las plantillas (`cp -R playbook/setup/templates/. ./`): workflows `ci`, `migrate`, `release` y `e2e` (sin `apps/e2e` termina en verde), scripts `release.mjs`, `upload-preview.sh`, `verify-deploy.mjs` y `hours.mjs` (con `hours-extra.json`), `HOURS.md`, `.nvmrc`, `.github/CODEOWNERS` y `.github/dependabot.yml`. Sumar `"release": "node scripts/release.mjs"` y `"hours": "node scripts/hours.mjs"` al `package.json` raíz, `"upload:preview": "sh ../../scripts/upload-preview.sh"` a cada app y `passThroughEnv: ["TEST_DATABASE_URL"]` a la tarea `test` de `turbo.json` (lo que el starter ya traiga, se verifica). Todo el detalle en [`CI_CD.md`](CI_CD.md), sección 3. Si el plan tiene reglas de rama, marcar `checks`, `release-checks`, `solo-desde-develop` (y `e2e`, si hay) como obligatorios en `main`.
- **7.2 [manual]** Cargar los secretos por Environment: le das los comandos `gh secret set DATABASE_URL_MIGRATIONS --env dev` y `--env prod` (y los demás que haga falta) para que los corra ella.
- **7.3 [auto]** Control local (guidelines, sección 14.7): `npm install -D husky lint-staged` en la raíz (si el starter no los trae), script `"prepare": "husky || true"` (sin el `|| true` fallan los builds de Workers Builds) y bloque `lint-staged` en el `package.json` raíz, y `npm install` para instalar los hooks. Verificar con `git config core.hooksPath` (dice `.husky/_`). Dejar `.husky/pre-commit`, `.husky/pre-push`, `.claude/settings.json` y `.claude/hooks/` como vienen con el playbook.
- **7.4 [auto]** Playwright (guidelines, sección 10.1): crear `apps/e2e/` con `playwright.config.ts` y un primer test `@smoke` del login, el workflow `e2e.yml` ya está desde el 7.1 (corre después de cada push a `develop` y en el PR a `main`). [manual] En el Environment `dev` de GitHub: las variables `E2E_BASE_URL` (la `worker.<app>.dev_url` del frontend) y `E2E_USER_EMAIL` (`gh variable set … --env dev`) y el secreto `E2E_USER_PASSWORD`, que carga la persona con `gh secret set E2E_USER_PASSWORD --env dev`.
- Desde este paso, vos tampoco commiteás sin checks en verde ni usás `--no-verify`.

**Chequeo [auto]:** en local, un commit con un error de tipos es rechazado por el hook y un push con un test roto también; un `git commit --no-verify` queda bloqueado por el hook de Claude Code (después se descartan esos cambios). Un push sano a `develop` deja `ci` en verde; una migración de prueba la aplica `migrate` en dev.

## Paso 8. Feedback desde la app (opcional) [mixto]

**8.1** Preguntá si lo quiere. Si sí:
- [manual] La persona crea la clave de API de Linear y la carga en dev y en prod: `npx wrangler preview secret put LINEAR_API_KEY --name dev` (dev) y `npx wrangler secret put LINEAR_API_KEY` (prod).
- [auto] Implementar el endpoint del Worker y el botón del frontend (sección 18.8), por el flujo normal de issues.

**Chequeo [auto]:** un reporte de prueba en dev llega a Triage sin datos personales.

## Paso 9. Notion (opcional) [mixto]

**9.1** Recomendado si el producto tiene documentación pública (guidelines, sección 12.1); si no, `no aplica`.
- [manual] Crear el workspace de Notion de la organización y conectarlo a Claude, con acceso solo a la documentación pública.
- [auto] Crear la estructura de páginas (manuales, ayuda, API pública).
- [manual] Publicar (*Share → Publish*) y decidir si se indexa en buscadores. **Preguntá antes**: es público.

**Chequeo:** la página se abre desde una ventana privada.

## Paso 10. Agentes y documentación base [auto]

**10.1**
- [auto] Actualizar los documentos de los pasos 1 y 2 con lo que quedó configurado: dominios, IDs públicos, proyectos de Sentry y de Linear. Sumar a `0001-stack-inicial.md` el enlace al issue “Bootstrap” de Linear. Explicale a la persona la regla: todo cambio de definición de producto o de arquitectura deja su ADR en el mismo commit (guidelines, sección 12.2).
- [auto] Dejar un issue “Bootstrap” en Linear con el resumen del estado y los pendientes marcados **(verificar)**.

**Chequeo:** el issue existe y enlaza el repo.

## Paso 11. Ciclo de prueba de punta a punta [mixto]

**11.1** Seguí el paso 11 de `GETTING_STARTED.md`: pedido → spec en Linear → aprobación de la persona (Listo) → implementación en `develop` → push → CI y dev → QA y aceptación del PO (sigue en En QA) → code review por rol de todo lo que entró (sin tag todavía, toda la historia) → `npm run release` (v1.0.0) → PR `develop → main` con `release-checks` en verde → la persona mergea → `release` migra prod, crea el tag `v1.0.0` y verifica prod → los issues del PR pasan a Hecho, más un error forzado en prod Sentry → Linear → resuelto. Después del primer pase a prod, la persona entra al backoffice de prod con el admin por defecto y cambia la contraseña: la app no la deja seguir sin hacerlo.

**Chequeo:** el ciclo completo pasó: existe el tag `v1.0.0` con su Release, `/health` de prod dice `"version":{"app":"1.0.0"…}` y el error de prueba se resolvió; la persona confirma que entró con el admin por defecto en prod y cambió la contraseña. El checklist de [`CI_CD.md`](CI_CD.md), sección 11, queda completo.

## Paso 12. Listo para desarrollar (Definition of Ready) [mixto]

**12.1** El proyecto está listo cuando se cumple todo esto. Revisalo punto por punto con la persona:
- [ ] Relevamiento hecho: documento de negocio (y funcional, si existe) aprobado.
- [ ] Arquitectura acordada: documento de arquitectura y ADR `0001` aprobados y en el repo.
- [ ] Repo con solo `develop` (por defecto) y `main`, solo merge commit, Environments `dev` y `prod` (prod solo desde `main`), y la app de Claude con acceso solo a sus repos.
- [ ] Cloudflare con prod respondiendo (en su dominio, o en `*.workers.dev` si el dominio quedó `después`) y dev en los Previews `dev` (`verify-deploy.mjs` en verde en los dos).
- [ ] Neon con sus dos bases y Hyperdrive; los secretos cargados, ninguno en el repo.
- [ ] CI (`ci`, `migrate`, `release`), hooks locales y Playwright en verde; la primera versión `v1.0.0` en prod con su tag.
- [ ] Sentry enviando a Linear.
- [ ] Linear con team, estados, labels y vistas estándar.
- [ ] Notion conectado, si el producto tiene documentación pública.
- [ ] **Primera funcionalidad lista:** tomá del documento de producto la primera funcionalidad, cargala como issue con su spec en **En refinamiento** y pedile a la persona que lo apruebe. Cuando pasa a **Listo**, el arranque terminó.

**Chequeo:** todos los pasos del estado cerrados (`hecho`, `hecho antes`, `no aplica` o `después`). Cerrá con un resumen de una pantalla: qué quedó listo, qué quedó manual pendiente y qué puntos siguen **(verificar)**.
