# Primeros pasos: dejar un proyecto listo para trabajar

Esta guía se sigue **una vez por proyecto nuevo**, antes de pedir el primer spec. Empieza por crear las cuentas, relevar el negocio y acordar la arquitectura, deja todas las herramientas del playbook creadas y conectadas entre sí, y termina cuando el proyecto está **listo para desarrollar funcionalidades** (paso 12). Así se conectan las herramientas:

```
Pedido ──► Spec (doc de Linear) ──► Issues en Linear ──► Commits en develop ──► CI (Actions)
                                         ▲                        │
                                         │                        ▼
          Feedback desde la app ─────────┤          dev (Worker Preview) ──► PR develop → main ──► prod
          Errores (Sentry) ──────────────┘          Cloudflare Workers + Neon vía Hyperdrive
                                                                  │
                                                                  ▼
                                                    Notion (documentación pública, opcional)
```

¿Querés que lo haga un agente? En Claude Code decí **iniciar** (o `start`): el agente sigue estos mismos pasos con [`GUIDED_SETUP.md`](GUIDED_SETUP.md) y [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md), hace lo que puede por CLI y MCP y te guía en lo manual. ¿Solo querés probarlo? Decí **modo rápido**: en unos 30 minutos tenés el starter andando en `*.workers.dev`.

¿Vas a desplegar varias apps del repo (site, backoffice, api) como Workers de Cloudflare? El paso a paso del panel y lo que va en el repo está en [`MONOREPO_CLOUDFLARE.md`](MONOREPO_CLOUDFLARE.md). Seguilo en el paso de Cloudflare, una vez por cada Worker.

> **Regla: no se desarrolla sin relevamiento y arquitectura acordada.** El orden es siempre el mismo: cuentas creadas, problema de negocio relevado, arquitectura elegida y aprobada, y recién después configuración y desarrollo.

Cómo leerla:
- Seguí los pasos en orden: cada uno usa algo del anterior.
- Cada paso dice **qué hacer**, **dónde** y **cómo comprobar** que funciona.
- Lo marcado **(verificar)** no se pudo confirmar en la documentación del proveedor: revisalo en pantalla antes de dar el paso por hecho.
- Nunca pegues claves, tokens ni connection strings en el repo, en issues ni en docs: van como secretos (sección 9 de las guidelines).

Las rutas de menú se revisaron en la documentación de cada proveedor en diciembre de 2026 y pueden cambiar.

> **Límites de los planes gratis que vas a encontrar.**
> - **GitHub Free con repo privado:** no hay reglas de rama ni aprobadores de Environment. Los checks avisan pero no bloquean: el freno es local (hooks de `.husky/` y de `.claude/`).
> - **Linear Free:** hasta 250 issues. Se archivan los cerrados y se pasa a un plan pago cuando se acerque.
> - **Sentry Free:** un solo usuario.
> - **Workers Builds Free:** 3.000 minutos de build por mes y un build a la vez; los watch paths evitan gastarlos de más.
> - **Dominio:** no hace falta para empezar ni para dev. Todo puede vivir en `*.workers.dev` hasta salir a prod con dominio propio.

---

## 0. Crear las cuentas (antes de configurar nada)

Las cuentas las crea la persona: registrarse y aceptar los términos de cada servicio no lo hace un agente. Si usás el agente, te guía pantalla por pantalla y puede abrir el navegador para acompañarte. Después él conecta lo demás.

- [ ] Definir si es un **proyecto independiente** (producto propio, cliente, emprendimiento aparte). Si lo es, se recomienda su propio workspace de Linear, su propia organización de GitHub, su organización o proyecto de Sentry y, si hay documentación pública, su espacio en Notion: así se entrega o se da acceso sin mezclar proyectos.
- [ ] Recomendado: crear o elegir el **mail de la organización** (dominio de la empresa) para las cuentas, así el proyecto no queda a nombre de una persona.
- [ ] Tener a mano un gestor de contraseñas para guardar las claves que se generan en el camino.
- [ ] **GitHub:** crear la cuenta y, si es independiente, la organización.
- [ ] **Linear:** crear la cuenta y el workspace del proyecto.
- [ ] **Cloudflare:** crear la cuenta.
- [ ] **Neon:** crear la cuenta.
- [ ] **Sentry:** crear la cuenta y la organización.

Los proveedores opcionales (notificaciones, gateway de IA, transcripción) no van acá: se eligen en el paso 2, solo si hacen falta ([`PROVIDERS.md`](../architecture/PROVIDERS.md)).

## 1. Relevamiento del negocio

Antes de hablar de tecnología: qué problema resuelve, para quién y qué tiene que cubrir.

- [ ] Juntar los **documentos de negocio y producto** que haya, aunque estén en borrador: la problemática, qué se quiere atacar y para quién, la definición de producto, el pitch o la presentación.
- [ ] **Documento funcional (opcional):** si ya hay un mini relevamiento con módulos, casos de uso, actores y alcance, es el punto de partida. Si no, se arma durante el relevamiento con la plantilla [`playbook/business/FUNCTIONAL.md`](../business/FUNCTIONAL.md).
- [ ] Responder lo que falte: problema y cómo se resuelve hoy, tipos de usuario, qué cubre la primera versión y qué no, módulos, reglas de negocio, métricas de éxito, datos personales y restricciones.
- [ ] Escribir `playbook/business/README.md` (problema, usuarios, propuesta, alcance, reglas, métricas). Lo que no se sabe queda como pendiente.

**Cómo comprobar**
- [ ] El documento de negocio está aprobado por quien decide el producto.

## 2. Arquitectura

Recién con el relevamiento aprobado se elige la arquitectura, partiendo de las propuestas de [`playbook/architecture/TEMPLATES.md`](../architecture/TEMPLATES.md).

- [ ] Elegir la plantilla que mejor cubre lo relevado y ajustarla.
- [ ] Decidir las **plataformas**: web, app móvil (Android nativo, iOS nativo, React Native, la web empaquetada con Capacitor o una PWA), app de escritorio (Electron), extensión. Criterios en la sección 7 de [`TEMPLATES.md`](../architecture/TEMPLATES.md). El playbook define en detalle solo la web; lo demás queda en un ADR.
- [ ] Elegir el **framework del frontend web**, React o Vue, recorriendo el documento funcional con los criterios de la sección 6 de [`TEMPLATES.md`](../architecture/TEMPLATES.md). No hay uno fijo.
- [ ] Decidir qué **piezas de Cloudflare** lleva el producto: Workers con archivos estáticos si tiene web; Workers, auth y Neon si tiene API o usuarios; Queues, Cron Triggers, R2, AI Gateway o Durable Objects según lo que haga (tabla del paso 2 de [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md)).
- [ ] Elegir los **proveedores opcionales** que haga falta, solo si el producto los usa ([`PROVIDERS.md`](../architecture/PROVIDERS.md)).
- [ ] Escribir `playbook/architecture/README.md` (diseño inicial, partiendo del diagrama de infraestructura del README) y `playbook/adr/0001-stack-inicial.md`.

**Cómo comprobar**
- [ ] La arquitectura y el ADR `0001` están aprobados. Recién ahí se pasa a configurar.

## 3. GitHub

**Qué hacer**
- [ ] Crear la organización de GitHub del proyecto, si no existe. Una organización de GitHub se puede conectar a **un solo** workspace de Linear (verificado en la ayuda de Linear), así que dos proyectos independientes no comparten organización. Si se usa una cuenta personal de GitHub en lugar de una organización **(verificar)** cómo aplica ese límite.
- [ ] Tener el playbook en la carpeta del proyecto con su propio historial: si se clonó el playbook, se borra su `.git` y se hace `git init -b develop` con un primer commit (paso 3.3 de [`GUIDED_SETUP.md`](GUIDED_SETUP.md)). Los archivos que son del playbook están en la tabla 7.1 de ese documento.
- [ ] Crear el repo y las ramas con `playbook/setup/scripts/gh-initial-repo.sh <org>/<repo>`, parado en `develop`: crea el repo privado (o usa uno que exista **vacío**), sube `develop`, crea `main` en el mismo commit, deja `develop` por defecto y solo merge commit (squash y rebase apagados). Son las dos únicas ramas largas: a `develop` se sube directo, sin PR, y el único PR es `develop → main` (guía completa: [`CI_CD.md`](CI_CD.md)).
- [ ] Copiar el starter (`cp -R playbook/starter/. ./`), renombrarlo como dice [`playbook/starter/STARTER.md`](../starter/STARTER.md) y comprobar `npm install`, `npm run build` y `npm test` en verde.
- [ ] **Admin por defecto** (guidelines, sección 5.7; paso 3.4.2 de [`GUIDED_SETUP.md`](GUIDED_SETUP.md)): correr **vos, en tu terminal**, `npm run db:initial-admin`. Te pide el mail del admin (mejor uno de rol, como `admin@<dominio>`), genera una contraseña aleatoria, escribe la migración `database/migrations/<NNNN>_admin_por_defecto.sql` con su hash y te muestra la contraseña **una sola vez**: guardala en tu gestor de contraseñas y no la pegues en el chat del agente. Va antes del primer push a `develop`: con ese push, `migrate` crea el admin en dev, y con el primer pase a prod, en prod. Si la perdés antes de entrar: `npm run db:initial-admin -- --nueva`.
- [ ] *Settings → Environments*: crear `dev` y `prod`; en `prod`, *Deployment branches* = solo `main` (y aprobación requerida, si el plan lo permite).
- [ ] Si el plan lo permite (GitHub Team o repo público): *Settings → Rules* con una regla en `main` (PR obligatorio, checks `checks`, `release-checks`, `solo-desde-develop` y `e2e`, si hay, en verde) y otra en `develop` que impida borrarla y el force push. Con el plan Free y repo privado no hay reglas de rama: queda como acuerdo.
- [ ] *Settings → Code security*: secret scanning y push protection activados. Se comprueba con `gh api repos/<org>/<repo> --jq .security_and_analysis`. Si el plan no los ofrece para un repo privado **(verificar)**, queda anotado.
- [ ] Dar acceso a Claude al repo: instalar la app de GitHub de Claude en la organización y elegir **solo** los repos del proyecto. Para agregar un repo después, se vuelve a la configuración de la app y se suma a la lista.

**Cómo comprobar**
- [ ] Solo existen `develop` (por defecto) y `main`; solo se permite merge commit; los Environments `dev` y `prod` existen.
- [ ] Claude puede leer el repo y pushear a `develop`. Si hay reglas de rama, un push directo a `main` es rechazado.

## 4. Linear

Ver la sección 18 de las guidelines para el porqué de cada decisión.

**Qué hacer**
- [ ] Crear el workspace (recomendado: uno por proyecto independiente, con el mail de la organización). El plan Free alcanza para arrancar (miembros ilimitados, 2 teams, hasta 250 issues). La facturación es por workspace.
- [ ] Crear **un solo team** dentro del workspace y activar **Triage** en el team.
- [ ] *Settings del team → Issues*: configurar los estados de la sección 18.2 con el nombre en Linear de su tabla de equivalencias (`Triage`, `Backlog`, `Refinement`, `Todo`, `In Progress`, `In Review`, `In QA`, `Done`, `Canceled`). En estos documentos se llaman Triage, Idea, En refinamiento, Listo, En curso, En revisión, En QA, Hecho y Descartado.
- [ ] Crear los labels de la sección 18.5 a nivel workspace: `rol:*`, `tipo:*`, `origen:*`, `area:*`, `entorno:*`, `modelo:*`, `necesita:*`, `docs:publica` y `producto:*` si hace falta.
- [ ] Crear las plantillas de issue (Idea, Historia, Bug, Tarea técnica) y la **plantilla de documento** para specs (sección 18.7).
- [ ] Crear las tres vistas estándar de workspace, **Product development**, **User reports** e **Incidentes** (guidelines, sección 18.9): *Views › New view*, con la descripción de cada vista que da la tabla de 18.9, filtro por los labels `origen:usuario` y `origen:sentry`, Board, *Save to: Workspace*.
- [ ] Opcional: vistas por `rol:*`, Triage y “espera aprobación”.
- [ ] Dejar **apagados** el agente de código de Linear y las automatizaciones que consumen créditos de IA (sección 18.3): los estados los mueven los agentes con el MCP y la integración con GitHub.
- [ ] Notificaciones de Linear al mínimo (*Settings › Notifications*): solo lo asignado, las menciones y lo que espera aprobación.
- [ ] Al instalar apps en GitHub (Linear, Sentry, CI), dar acceso solo a los repos del proyecto y no aceptar permisos de más.
- [ ] Si se migra desde otra herramienta (por ejemplo Jira): importar lo que siga vivo, revocar los tokens e integraciones viejos y archivar el proyecto anterior.

**Conectar GitHub con Linear (dos lados)**

Linear es la fuente única del trabajo: los specs y los issues viven en Linear, y **no se usan issues de GitHub**. Esta conexión sirve solo para vincular commits y el PR `develop → main` con los issues de Linear y pasarlos a Hecho al llegar a prod. Se hace en este orden.

1. [ ] **Lado Linear.** *Settings → Features → Integrations → GitHub → Enable* (verificado) y conectar la organización (o la cuenta) de GitHub del paso 3. Un workspace de Linear puede conectar varias organizaciones de GitHub, pero una organización de GitHub se conecta a **un solo** workspace de Linear (verificado en la ayuda de Linear).
2. [ ] **Lado GitHub: darle acceso a los repos.** Al conectar, se instala la app de GitHub de Linear (el nombre exacto que muestra GitHub **(verificar)**). Revisar a qué repos tiene acceso:
   - En una organización: *Settings de la organización → GitHub Apps → Configure* en la app de Linear.
   - En una cuenta personal: *Settings → Applications → Installed GitHub Apps → Configure*.
   - En *Repository access*, elegir **All repositories** o **Only select repositories** con `<repo>` incluido. Con “Only select”, cada repo nuevo del proyecto se suma acá.
3. [ ] **Vincular commits y PRs con issues.** Linear vincula un PR con un issue por el ID del issue en el nombre de la rama, en el título o la descripción del PR, o con una palabra mágica en un commit (`Fixes <ID>`) (verificado). Por eso todo commit lleva el ID del issue (`feat(api): … (<ID>)`), y `npm run release` escribe `Fixes <ID>` en el PR `develop → main` por cada issue que lleva.
4. [ ] **Automatizar estados.** *Settings del team → Issues → Rules → Pull request and commit automations* (verificado), con reglas por rama destino (*branch-specific rules*, verificado): merge a `main` → **Hecho**. Como a `develop` se sube sin PR, **En revisión** y **En QA** los mueve el agente con el MCP (guidelines, sección 18.2).
5. [ ] Anotar la clave del team en `infra.properties` (`linear.team=<CLAVE>`): la usa `npm run release`.

**Conectar Claude (MCP de Linear)**
- [ ] En Claude Code: el servidor `linear` ya viene en `.mcp.json`, en la raíz del repo: abrí Claude Code en el repo, aprobá el servidor y corré `/mcp` para autenticarte (OAuth) **eligiendo el workspace de este proyecto**. No uses para el proyecto el conector de Linear de claude.ai: admite un solo workspace por cuenta, y como cada proyecto tiene su workspace, chocaría con el de otro proyecto. El servidor de `.mcp.json` tiene su propio login, aparte del conector.
- [ ] Comprobar que el agente ve el workspace correcto: con el servidor `linear`, `get_workspace` tiene que devolver el workspace que figura en `linear.workspace` de `infra.properties`.
- [ ] Opcional: una rutina del asistente que revise Linear cada hora y avise qué cambió o qué espera aprobación.

**Cómo comprobar**
- [ ] Claude lista los issues del team y puede crear un documento de prueba.
- [ ] Un commit en `develop` con el ID de un issue de prueba aparece vinculado en el issue. La regla de merge a `main` se prueba en el paso 11, con la primera versión.

## 5. Sentry

Ver la sección 11 (observabilidad) y la 18.4 (bugs a Linear) de las guidelines.

**Qué hacer**
- [ ] Crear la organización de Sentry del proyecto (o usar la de la empresa) y **un proyecto de Sentry por componente**: cada Worker, cada frontend y cada app.
- [ ] Cargar cada DSN en `vars` del `wrangler.jsonc` del componente (en la raíz y en `previews`): no es secreto (guidelines, sección 9). Configurar `environment` (dev/prod) y `release`.

**Conectar con Linear (dos lados)**
- [ ] En Sentry: *Organization Settings → Integrations → Linear* e instalarla (verificado; requiere ser owner, manager o admin, y no funciona con Sentry autoalojado).
- [ ] En Linear: *Settings → Workspace → Integrations → Sentry* y activarla (verificado). Conecta **una** organización de Sentry por workspace y solo funciona con teams públicos de Linear.

**Que todos los errores lleguen solos a Linear (configuración recomendada)**

Linear es la herramienta central: ahí se decide qué se arregla, sea cual sea la prioridad. Por eso todo error nuevo, de cualquier prioridad, tiene que terminar en Linear.

- [ ] En Sentry, crear **una sola alerta por organización** llamada “Todo error nuevo → Linear”. En la interfaz nueva se crea en *Monitors → Alerts* (verificado en la documentación de Sentry); en la vieja, en *Alerts*.
- [ ] Disparadores: cuando se crea un issue **nuevo** y cuando un issue resuelto vuelve a no resuelto (**regresión**).
- [ ] Filtro de entorno: solo `prod` (dev no notifica, guidelines 11.4). Sumar un monitor de uptime sobre el `/health` de prod.
- [ ] Fuente: **todos los proyectos** de la organización. Solo Owners y Managers de la organización pueden crear alertas sobre todos los proyectos (verificado). Si no tenés ese permiso, conectá cada proyecto a la alerta uno por uno.
- [ ] Acción: **Linear** (crear un issue de Linear). En el modal *Linear Settings*, elegir el team del producto, el label `origen:sentry` (el modal deja elegir uno solo, y es el que manda el issue a la vista Incidentes) y la prioridad (verificado).
- [ ] El modal no muestra un campo de estado. Con Triage activo en el team, los issues que crean las integraciones deberían entrar a **Triage** **(verificar)**.
- [ ] Las alertas de **alta prioridad** (pico de errores, crash-free bajo, cron fallido) avisan además por **mail** (sección 11.4). Ninguna otra alerta necesita la acción de Linear, así no se duplican issues.

**Opcional: análisis y arreglo desde Linear**
- [ ] Instalar el *Sentry Agent for Linear* (beta). Dejar la ejecución automática **apagada**, para que pida confirmación con un botón antes de analizar.

**Cómo comprobar**
- [ ] La alerta filtra `environment:prod`: un error forzado en dev aparece en Sentry con `environment:dev` y no crea issue. El de prod se prueba en el paso 11: aparece en Sentry y, al rato, como issue en Linear con el ícono de Sentry.
- [ ] Completar ese issue en Linear: el error queda **resuelto** en Sentry solo (verificado: la sincronización va de Linear a Sentry).

## 6. Cloudflare y Neon

Ver las secciones 1, 8 y 9 de las guidelines. Entre paréntesis, el paso del catálogo de [`GUIDED_SETUP.md`](GUIDED_SETUP.md). Dev no lleva dominio ni Workers propios: es el Worker Preview `dev` de cada Worker (`dev-<worker>.<subdominio>.workers.dev`), con la configuración del bloque `previews` del `wrangler.jsonc`.

**Cloudflare**
- [ ] (6.0) Usar la cuenta creada en el paso 0 y anotarla en `infra.properties` y en el `account_id` de cada `wrangler.jsonc`.
- [ ] (6.1) `npx wrangler login`, o el token del modo automatizado ([`CLOUDFLARE_AUTOMATION.md`](CLOUDFLARE_AUTOMATION.md)).
- [ ] (6.2, 6.3) Cada app trae su `wrangler.jsonc` del starter (prod en la raíz, dev en `previews`); el primer `npx wrangler deploy` desde cada `apps/<app>` crea su Worker.
- [ ] (6.4) Conectar cada Worker, de la API y de los frontends, a **Workers Builds** (ver abajo).
- [ ] (6.5) Si el proyecto viene de otra plataforma (por ejemplo Vercel), desinstalar esa app de la organización de GitHub y borrar `vercel.json` y `.vercel/`.
- [ ] (6.6, opcional hasta salir a prod) Dominio: comprarlo en Cloudflare Registrar, o agregar el que ya existe y cambiar sus nameservers por los que indica Cloudflare. Esperar a que la zona quede activa. Sin dominio, prod corre en `*.workers.dev`.
- [ ] (6.7) Prod en `<dominio>` (frontends) y `api.<dominio>` (api), como custom domains, o `*.workers.dev` hasta tener dominio (guidelines, sección 1.2). Anotar `worker.<app>.url` y `worker.<app>.dev_url` en `infra.properties`.

**Neon (6.8)**
- [ ] Crear dos proyectos: `<producto>-dev` y `<producto>-prod`.
- [ ] En cada uno, crear el rol `app_user` con SQL, no desde el panel ([`DATABASE.md`](DATABASE.md), sección 2). Guardar las contraseñas en el gestor: Neon no las vuelve a mostrar.
- [ ] Neon Auth activado y configurado en los dos: método de login activo, dominios de confianza y `localhost` solo en dev ([`WRANGLER_AND_NEON.md`](WRANGLER_AND_NEON.md), sección 2.1). Su URL no es secreta: va en `vars` del `wrangler.jsonc` como `NEON_AUTH_URL` (prod en la raíz, dev en `previews`).
- [ ] Copiar el connection string de `app_user` **sin connection pooling** (directo), porque Hyperdrive hace el pooling (verificado en la documentación de Cloudflare).

**Hyperdrive, R2, colas y secretos (6.9)**
- [ ] Hyperdrive, uno por entorno: `npx wrangler hyperdrive create <producto>-db-dev --connection-string="..."` (y `<producto>-db-prod`), o desde *Hyperdrive → Create Configuration*. Poner el ID en el `wrangler.jsonc` de la api: el de prod en la raíz y el de dev en `previews` ([`CI_CD.md`](CI_CD.md), sección 3.3).
- [ ] Crear por entorno solo las piezas que se eligieron en el paso 2: buckets de R2 y colas con `<producto>-<recurso>` en prod y `<producto>-<recurso>-dev` en dev, anotados en `infra.properties`.
- [ ] Cargar los secretos de cada Worker: `npx wrangler preview secret put <NOMBRE> --name dev` (dev) y `npx wrangler secret put <NOMBRE>` (prod), o varios a la vez desde un archivo ignorado por git con `playbook/setup/scripts/cf-secrets.sh <app> <archivo> <dev|prod>`. Por ejemplo, `LINEAR_API_KEY` si hay feedback desde la app.

**Health check y backup (6.10)**
- [ ] **Health check** (sección 3.10): `/health` de la api (viene con el starter) y el Worker con Cron en `apps/api/src/workers/crons` (`wrangler.crons.jsonc`). Gratis.
- [ ] **Backup** (sección 3.8): queda para **prod fase 2**, cuando el producto crece. Necesita Workers Paid (unos 5 USD por mes): el Worker en `apps/api/src/workers/backup`, el bucket `<producto>-backups` con sus reglas de ciclo de vida y los secretos (clave de API de Neon y clave de cifrado). Dev no lleva backup ni dominio, y cuesta 0.

**Cómo comprobar**
- [ ] Un push a `develop` publica el Preview `dev` solo de lo que cambió.
- [ ] `/health` de dev responde `"env":"dev"` y llega a la base de dev por Hyperdrive (`node scripts/verify-deploy.mjs dev`).
- [ ] Cuando se active el backup (prod fase 2): una corrida manual deja su manifiesto en R2, y `npm run db:restore` la carga en una rama temporal de Neon con la misma cantidad de filas.

**Workers Builds en el monorepo: la configuración que funciona (6.4 a 6.4.5).** Un Worker por app, cada uno conectado al mismo repo (*Workers & Pages → Create application → Continue with GitHub*). Por cada uno, cargás en el panel:
- Nombre del Worker igual al `name` del `wrangler.jsonc` de la app (`<producto>-<app>`, o el que eligió el proyecto).
- Root directory: `apps/<app>`, sin barra al principio.
- Build command: `cd ../.. && npm ci && npm run build -w @<scope>/<app>` (con pnpm: `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/<app> build`). El `cd ../..` hace falta porque el lockfile está en la raíz: sin eso el build no instala las dependencias del workspace.
- Production branch `main` con deploy command `npx wrangler deploy`. Builds de las otras ramas activados en *Branch control*, con el mismo build command y Preview command `npm run upload:preview` (en `develop` publica el Preview `dev`; nunca `npx wrangler versions upload`, que con Worker Previews falla).
- Preview URLs activadas en *Settings → Domains & Routes* (por defecto vienen apagadas). No toques “Disable builds”: apaga todos los deploys.
- Build watch paths: `apps/<app>/*`, cada paquete que usa (`packages/<pkg>/*`), el `package.json` y el lockfile de la raíz (ficha `CLOUDFLARE_WORKERS_BUILDS.md`, sección 3.1; `scripts/cf-builds.sh` los calcula).
- Si el primer build no dispara, primer deploy a mano desde `apps/<app>` con `npx wrangler deploy` (después de `wrangler login`) y se prueba de nuevo con un push.
- Si el repo se transfiere a otra organización, cada Worker se vuelve a conectar al repo.

La tabla con todos los campos, campo por campo, está en [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md), sección 3.

## 7. CI/CD y versiones

Guía completa, con los archivos listos para copiar: [`CI_CD.md`](CI_CD.md).

- [ ] Copiar las plantillas a la raíz (`cp -R playbook/setup/templates/. ./`): workflows `ci`, `migrate`, `release` y `e2e` (sin `apps/e2e` termina en verde), scripts `release.mjs`, `upload-preview.sh`, `verify-deploy.mjs` y `hours.mjs` (con `hours-extra.json`), `HOURS.md`, `.nvmrc`, `.github/CODEOWNERS` y `.github/dependabot.yml` (tabla 7.1 de [`GUIDED_SETUP.md`](GUIDED_SETUP.md)). Comprobar que el `package.json` raíz tiene `"release": "node scripts/release.mjs"` y `"hours": "node scripts/hours.mjs"` y cada app `"upload:preview": "sh ../../scripts/upload-preview.sh"` (el starter ya los trae).
- [ ] Cargar `DATABASE_URL_MIGRATIONS` en los Environments `dev` y `prod` (URL directa de `app_owner` de cada proyecto). Token de Cloudflare solo si se usa el patrón todo-desde-Actions; es de la organización, no personal.
- [ ] Si hay reglas de rama (paso 3), marcar `checks`, `release-checks`, `solo-desde-develop` y `e2e` (si el proyecto tiene e2e) como obligatorios en `main`.
- [ ] **Playwright** (sección 10.1): crear `apps/e2e/` con `npm init playwright@latest` y un primer test `@smoke` del login. El workflow `e2e.yml` de la plantilla corre después de cada push a `develop` y en el PR a `main`. En el Environment `dev` de GitHub: las variables `E2E_BASE_URL` y `E2E_USER_EMAIL` y el secreto `E2E_USER_PASSWORD` del usuario de prueba (los nombres están en la cabecera de la plantilla).

**Antes del CI: control local en cada commit (sección 14.7)**
- [ ] En la raíz del monorepo: `npm install -D husky lint-staged` (si el starter no los trae), y en el `package.json` raíz el script `"prepare": "husky || true"` (sin el `|| true` fallan los builds de Cloudflare) y el bloque `lint-staged` de la sección 14.7.
- [ ] Correr `npm install`: el script `prepare` instala los hooks; `git config core.hooksPath` tiene que decir `.husky/_`. Los archivos `.husky/pre-commit` y `.husky/pre-push` ya vienen con el playbook.
- [ ] Revisar que `.claude/settings.json` y `.claude/hooks/` estén en el repo: son los hooks de Claude Code que corren los checks antes de que un agente termine y bloquean `--no-verify`.
- [ ] Si se clonó el repo en otra máquina, alcanza con `npm install`.

**Cómo comprobar**
- [ ] Hooks de git: romper a propósito un tipo en un archivo y hacer `git commit`: el commit se rechaza. Arreglarlo y commitear: pasa. Romper un test y hacer `git push`: el push se rechaza.
- [ ] Hooks de Claude Code: pedirle a Claude que haga `git commit --no-verify`: el comando queda bloqueado. Dejar un test roto y pedirle que termine: no termina hasta arreglarlo.
- [ ] Un push a `develop` deja `ci` en verde; un cambio que rompe el login falla en Playwright.
- [ ] Una migración de prueba en `develop` la aplica `migrate` en dev.
- [ ] El secreto de prod solo lo usa un workflow de `main` (Environment `prod` con *Deployment branches* = `main`).

## 8. Feedback desde la app hacia Linear (opcional)

Ver la sección 18.8 de las guidelines.

- [ ] En Linear, crear una clave de API para el workspace y guardarla **solo** como secreto del Worker, en dev y en prod: `npx wrangler preview secret put LINEAR_API_KEY --name dev` y `npx wrangler secret put LINEAR_API_KEY`. Qué permisos mínimos alcanzan para solo crear issues **(verificar)**.
- [ ] Endpoint en el Worker con `requireAuth` y rate limit que crea el issue en **Triage** con `origen:usuario`, sin datos personales del usuario.
- [ ] Botón “Reportar un problema / Sugerir una mejora” en el frontend.

**Cómo comprobar**
- [ ] Un reporte de prueba desde dev aparece en Triage con sus labels y sin mail ni nombre del usuario.

## 9. Notion (documentación pública, opcional)

Ver la sección 12.1 de las guidelines. Recomendado si el producto tiene documentación pública (manuales, ayuda, API pública); si no, se saltea. La documentación interna vive en el repo.

- [ ] Crear el workspace de Notion **de la organización** (mail de la empresa).
- [ ] Crear la página raíz de la documentación pública: manuales, ayuda y API pública.
- [ ] Publicarla desde *Share → Publish* (verificado). Sale en una dirección `notion.site` gratis; un dominio propio requiere plan pago y un complemento.
- [ ] Activar la indexación en buscadores en el mismo menú, si se quiere que aparezca en Google (puede tardar hasta cuatro semanas).
- [ ] Opcional: conectar Notion a Claude para que los agentes actualicen las páginas. Darle acceso solo a la documentación pública **(verificar los permisos por página)**.

**Cómo comprobar**
- [ ] La página se abre desde una ventana privada del navegador.
- [ ] Las subpáginas que no deben ser públicas están marcadas como privadas.

## 10. Claude Code y los agentes

- [ ] Abrir el repo en Claude Code. Los skills de `.claude/skills/` (uno por rol) y `AGENTS.md` se leen desde el repo.
- [ ] Confirmar que están conectados el MCP de Linear (paso 4) y, si se usa, el de Notion (paso 9).
- [ ] Actualizar los documentos de los pasos 1 y 2 con lo que quedó configurado (dominios, proyectos de Sentry y Linear) y sumar a `0001-stack-inicial.md` los enlaces a Linear. Desde ahí, todo cambio de definición de producto o de arquitectura deja su ADR en el mismo commit (guidelines, sección 12.2).

**Cómo comprobar**
- [ ] Pedirle a Claude que resuma el flujo de trabajo: tiene que citar `AGENTS.md`, `TEAM.md` y la sección 18.

## 11. Primer ciclo de prueba (de punta a punta)

Con todo lo anterior listo, se prueba el circuito completo una vez:

- [ ] **Pedido:** pedirle a Claude una feature chica.
- [ ] **Spec:** el agente PO (y el Arquitecto si toca estructura) escribe el spec y lo sube como documento de Linear, vinculado al issue en **En refinamiento**.
- [ ] **Aprobación:** leerlo, comentar si hace falta y moverlo a **Listo**.
- [ ] **Implementación:** un agente toma el issue y lo implementa en `develop`, con commits que nombran su ID.
- [ ] **Dev:** checks locales en verde, push a `develop` y el issue pasa a **En revisión**, mientras el CI corre y Cloudflare publica dev. El code review por rol se hace todo junto antes del pase a prod.
- [ ] **QA:** con el CI en verde y la revisión sin bloqueantes, el issue pasa a **En QA** y QA verifica.
- [ ] **Aceptación:** el PO acepta con un comentario (el issue sigue en **En QA**); el agente dejó su comentario de cierre (commits, resumen, modelo y, si se registra, tiempo).
- [ ] **Prod:** los revisores revisan todo lo que entró (sin tag todavía, toda la historia) y se arregla lo bloqueante; `npm run release` abre el PR `develop → main` con `v1.0.0`; `release-checks` en verde; la persona mergea (merge commit); `release` migra prod, crea el tag `v1.0.0` y el Release, y verifica prod. `/health` de prod dice `1.0.0` y el issue pasa solo a **Hecho**.
- [ ] **Error de prueba:** un error forzado en prod llega de Sentry a Linear, y al completarlo en Linear se resuelve en Sentry.
- [ ] **Admin por defecto:** entrar al backoffice de prod con el admin y la contraseña inicial; la app pide cambiarla antes de seguir. Lo mismo en dev, si no se hizo antes.
- [ ] **Docs:** si el cambio es visible para el usuario y hay documentación pública, su página quedó publicada.

## 12. Listo para desarrollar (Definition of Ready)

- [ ] Relevamiento hecho: documento de negocio (y funcional, si existe) aprobado.
- [ ] Arquitectura acordada: documento de arquitectura y ADR `0001` aprobados y en el repo.
- [ ] Repo con solo `develop` (por defecto) y `main`, solo merge commit, Environments `dev` y `prod`, y Claude con acceso solo a sus repos.
- [ ] Cloudflare con prod respondiendo (en su dominio, o en `*.workers.dev` si el dominio quedó para después) y dev en los Previews `dev`.
- [ ] Neon y Hyperdrive listos; los secretos cargados, ninguno en el repo.
- [ ] CI (`ci`, `migrate`, `release`), hooks locales y Playwright en verde; `v1.0.0` en prod con su tag.
- [ ] Sentry enviando a Linear.
- [ ] Linear con team, estados, labels y vistas estándar.
- [ ] Notion conectado, si hay documentación pública.
- [ ] **Primera funcionalidad lista:** su issue tiene spec aprobado y está en **Listo**.

Con esto, el proyecto está listo para desarrollar funcionalidades con el playbook.
