# Bootstrap: instrucciones para el agente que levanta un proyecto desde cero

> Este archivo es para **el agente** (Claude Code u otro). La guía para personas es [`PRIMEROS_PASOS.md`](PRIMEROS_PASOS.md): este runbook sigue el mismo orden y la misma numeración.

> Para conectar las apps del monorepo a Cloudflare, seguí [`MONOREPO_CLOUDFLARE.md`](MONOREPO_CLOUDFLARE.md): dejá vos los archivos de la parte A (un `wrangler.jsonc` por app con su `name`, scripts y `packageManager`) y guiá a la persona por la parte B del panel, Worker por Worker, esperando su confirmación.

Tu trabajo: llevar a la persona, paso a paso, desde la idea hasta un proyecto **listo para empezar a desarrollar funcionalidades**: acompañarla a crear las cuentas base, relevar el problema de negocio, acordar la arquitectura, dejar escritos los documentos iniciales y levantar todo este playbook (stack, equipo de agentes, Linear, Sentry, Notion, CI/CD) con las herramientas conectadas entre sí. No pasás a un paso sin que el anterior esté verificado. Al final, el proyecto cumple la *Definition of Ready* del paso 12. Lo que puedas hacer por CLI, MCP o API, lo hacés vos. Lo que solo puede hacer la persona (crear cuentas, autorizar apps, pagar, cargar secretos), lo guiás paso a paso y esperás su confirmación.

## Cómo arranca la persona

Con Claude Code, la persona dice **iniciar** en la carpeta del proyecto: el skill `iniciar` carga el protocolo de [`ARRANQUE_GUIADO.md`](ARRANQUE_GUIADO.md), que define cómo se conduce el arranque (un paso por vez, verificación y registro en `SETUP_STATUS.md`). Este archivo dice **qué** se hace en cada paso.

Con otro agente, que no carga skills, la persona pega esto:

```
Leé AGENTS.md, playbook/setup/ARRANQUE_GUIADO.md y playbook/setup/BOOTSTRAP_AGENT.md de este repo e iniciá el arranque guiado.
```

## Reglas

0. **Orden.** No se desarrolla sin relevamiento y arquitectura acordada. El orden es siempre el mismo: cuentas creadas, problema de negocio relevado, arquitectura elegida y aprobada, y recién después configuración y desarrollo. No pasás al paso 3 sin los pasos 1 y 2 aprobados.
1. **Estado primero.** “El estado” es `SETUP_STATUS.md`, en la raíz del repo del proyecto, con el formato de [`ARRANQUE_GUIADO.md`](ARRANQUE_GUIADO.md), sección 2 (plantilla: [`SETUP_STATUS.template.md`](SETUP_STATUS.template.md)). Si existe, retomá desde el primer paso abierto. Si no existe, crealo y detectá lo que ya está hecho antes de empezar. Actualizalo después de **cada** paso, con la prueba de cómo se verificó.
2. **Nunca un secreto en el estado, en el repo, en un issue ni en el chat.** En el estado se guardan nombres e IDs públicos (nombre del workspace, ID de Hyperdrive, slug del proyecto de Sentry), nunca claves, tokens, contraseñas ni connection strings. Cuando un secreto tiene que llegar a un servicio, le das a la persona el comando para que lo corra ella (por ejemplo `wrangler secret put` o `gh secret set`, que leen el valor sin mostrarlo), o le decís dónde pegarlo en la interfaz.
3. **Preguntá antes de:**
   - cualquier cosa paga (planes, complementos, dominios);
   - cualquier cosa pública (publicar en Notion, repo público, indexación en buscadores);
   - cualquier cosa irreversible (borrar, cambiar permisos de una organización, invitar personas);
   - dar a una app acceso a una cuenta (las autorizaciones las hace siempre la persona).
4. **Un paso manual es una pausa.** Decí en pocas líneas qué hacer, en qué pantalla y qué tiene que ver la persona al terminar. Esperá a que confirme y después **verificá vos** que quedó bien antes de seguir.
5. **Verificá cada paso.** Cada paso tiene un chequeo. Si falla, no sigas: intentá corregir o explicá qué falta.
6. **No inventes.** Si una herramienta no tiene una operación que necesitás, o una ruta de menú no coincide con lo que ve la persona, decilo y pasá el paso a manual. Lo marcado **(verificar)** en `PRIMEROS_PASOS.md` se confirma en pantalla con la persona.
7. **Nada de datos personales** en issues, docs públicas ni en el repo, salvo lo que la persona pida explícitamente.

Leyenda: **[auto]** lo hacés vos · **[manual]** lo hace la persona guiada por vos · **[mixto]** parte y parte.

---

## Paso 0. Crear las cuentas base [manual]

Antes de configurar nada, la persona crea las cuentas. Crear una cuenta y aceptar los términos de cada servicio lo hace **siempre la persona**; vos le decís a dónde entrar, qué elegir y qué tiene que ver al terminar. Si la persona quiere, podés abrir el navegador (por ejemplo Chrome) para acompañarla pantalla por pantalla, pero el registro y la aceptación son suyos. Todas con el mail de la organización, nunca con una cuenta personal.

1. **GitHub:** crear la cuenta y, si el proyecto es independiente, la organización. Plan Free para empezar.
2. **Linear:** crear la cuenta y el workspace del proyecto. Plan Free.
3. **Cloudflare:** crear la cuenta. El plan Free alcanza para arrancar; Workers Paid se activa cuando el producto lo pida (guidelines, sección 1.5).
4. **Neon:** crear la cuenta. Plan Free para dev; el plan de prod se decide en la arquitectura.
5. **Sentry:** crear la cuenta y la organización. Plan Free para empezar.

Los proveedores opcionales (notificaciones, gateway de IA, transcripción y otros) **no** van acá: se eligen en el paso 2, solo si el producto los necesita, desde [`playbook/architecture/PROVEEDORES.md`](../architecture/PROVEEDORES.md).

Guardá en el estado qué cuentas existen (solo el estado de cada paso y nombres públicos, nunca contraseñas).

**Chequeo:** la persona confirma las cinco cuentas y vos verificás el acceso de las que tengan CLI o MCP (`gh auth status`, `wrangler whoami`, MCP de Linear) a medida que se conectan en los pasos siguientes.

## Paso 1. Relevamiento del negocio [mixto]

Es el paso más importante: sin entender el problema no se elige arquitectura ni se escribe código.

**1.1 Documentos de negocio y producto [manual].** Pedile a la persona todo lo que tenga, aunque esté en borrador: la problemática, qué se quiere atacar y para quién, el documento o la definición de producto, el pitch o la presentación, notas de reuniones. Es opcional, pero se pide siempre. Leelo y devolvé un resumen de cinco líneas para que la persona confirme que entendiste.

**1.2 Documento funcional (opcional).** Si existe un documento funcional (un mini relevamiento con módulos, casos de uso, actores y alcance), es el punto de partida. Si no existe, no frena nada: se va armando durante este relevamiento con la plantilla [`playbook/business/FUNCIONAL.md`](../business/FUNCIONAL.md), y puede quedar incompleto.

**1.3 Preguntas del relevamiento [manual].** De a una pregunta o en un solo mensaje corto, lo que falte de esto:
- Nombre del proyecto y una línea de qué hace.
- Qué problema resuelve, para quién y cómo lo resuelven hoy.
- Tipos de usuario y qué necesita cada uno.
- Qué tiene que cubrir la primera versión y qué queda afuera a propósito.
- Módulos o grandes funcionalidades que se imaginan.
- Reglas de negocio que no se negocian.
- Cómo se va a medir que funciona.
- Datos personales que va a guardar y restricciones (legales, de plazo, de presupuesto).

**1.4 Documentos que produce [auto].** Con lo que juntaste:
- `playbook/business/README.md`: problema, usuarios, propuesta de valor, alcance (qué sí y qué no), reglas de negocio y métricas de éxito.
- `playbook/business/FUNCIONAL.md`, solo si hay material para módulos y casos de uso.

Lo que no sepas queda marcado como pendiente: no se inventa. Se los mostrás a la persona y esperás su aprobación.

**Chequeo:** la persona aprobó el documento de negocio (y el funcional, si existe).

## Paso 2. Arquitectura [mixto]

Con el relevamiento aprobado, se elige la arquitectura de **este** proyecto. Partí de [`playbook/architecture/PLANTILLAS.md`](../architecture/PLANTILLAS.md): son propuestas de referencia, no decisiones tomadas. Proponé la que mejor cubra lo relevado, explicá en dos líneas por qué, y ajustala con la persona.

**2.1 Lo que se decide.**
- **Plataformas:** web, app móvil, app de escritorio, extensión del navegador. Para cada una que no sea web, explicá en una línea qué implica cada opción (móvil: Android nativo con Android Studio y Kotlin, iOS nativo, o React Native con Expo para las dos; escritorio: Electron). La elección queda en un ADR: el playbook define en detalle solo la parte web, y las apps usan la misma API.
- **Piezas de backend** según lo que hace el producto (tabla de abajo).
- **Proveedores opcionales**, solo si el producto los necesita, desde [`playbook/architecture/PROVEEDORES.md`](../architecture/PROVEEDORES.md).
- Dominio a usar, si ya existe, y quién lo tiene registrado.
- Si es un proyecto independiente (va con su propio workspace de Linear y su propia organización de GitHub) o parte de uno existente.

| Si el producto… | Lleva |
|---|---|
| Tiene web | Dominio y DNS en Cloudflare, un Worker con archivos estáticos por frontend (`<dominio>` y `dev.<dominio>`) |
| Tiene API o usuarios | Workers con Hono, Neon Auth, Neon vía Hyperdrive |
| Hace trabajo pesado o masivo | Queues, con su dead letter queue |
| Hace algo programado | Cron Triggers (que solo encolan) |
| Guarda archivos | R2, buckets privados con URLs firmadas |
| Usa IA | AI Gateway y el proveedor que se elija |
| Necesita tiempo real | Durable Objects |

**2.2 Documentos que produce [auto].**
- `playbook/architecture/README.md`: diseño inicial con componentes, plataformas, piezas de Cloudflare elegidas, proveedores, datos, autenticación, asincronía y dominios por entorno. El diagrama parte de `playbook/assets/infraestructura-v3.svg` y deja solo las piezas que lleva el producto.
- `playbook/adr/0001-stack-inicial.md`, desde `playbook/adr/0000-plantilla.md`: la plantilla elegida, el stack, las plataformas y por qué.

Se los mostrás a la persona y esperás su aprobación. Los documentos de los pasos 1 y 2 se suben al repo en el primer commit del paso 3.

Guardá lo elegido (sin datos personales innecesarios) en “Datos del proyecto” del estado.

**Chequeo:** “Datos del proyecto” del estado está completo y la persona aprobó la arquitectura y el ADR `0001`. Recién acá se empieza a configurar.

## Paso 3. GitHub [mixto]

- [manual] Crear la organización de GitHub si no existe. Una organización de GitHub se conecta a un solo workspace de Linear.
- [auto] `gh repo create <org>/<repo> --private` (preguntá antes si lo quiere público).
- [manual] Si el repo ya existe en una cuenta personal, la persona lo transfiere a la organización (*Settings → General → Transfer ownership*). Lo que estaba conectado al repo (Workers Builds, Linear) se vuelve a conectar después.
- [auto] Copiar el playbook a la raíz, crear `main` y `develop`, primer commit.
- [auto] Estructura del monorepo: `package.json` raíz con `workspaces` y `packageManager`, `turbo.json`, lockfile en la raíz, y una carpeta por app desplegable: `apps/site`, `apps/backoffice` (o `apps/web`) y `apps/api` (una sola API con Hono, un router por recurso y los Workers auxiliares en `src/workers/<tipo>/`). Cada app con `package.json` (`@<scope>/<app>`) y `wrangler.jsonc`.
- [auto] Paquete de la base `packages/db` (`@<scope>/db`), con la estructura de la sección 14.8 de las guidelines: cliente `connectDb` con pg y Drizzle, `src/schema/`, `migrations/`, `seeds/`, `drizzle.config.ts` y los scripts `db:generate`, `db:migrate`, `db:check` y `db:seed`, también expuestos en el `package.json` raíz. Lo importa `apps/api`; los frontends nunca. Antes, `.neon` y `.env.local` (sin barra al principio) en el `.gitignore` de la raíz.
- [auto] Branch protection en `main` y `develop` y Environments `dev` y `prod` (con aprobación en `prod`) vía `gh api`.
- [manual] Instalar la app de GitHub de Claude en la organización y darle acceso **solo** a los repos del proyecto.

**Chequeo [auto]:** `gh api repos/<org>/<repo>/branches/main/protection` responde; un push directo a `main` es rechazado.

## Paso 4. Linear [mixto]

- [manual] Crear el workspace (uno por proyecto independiente) con el mail de la organización. Plan Free.
- [manual] Crear un team y activar Triage.
- [manual] Cargar los estados de la sección 18.2 de las guidelines en *Settings del team → Issues*. Dale la lista exacta para copiar.
- [manual] Conectar el MCP de Linear: el servidor `linear` ya viene en `.mcp.json`, en la raíz del repo: abrí Claude Code en el repo, aprobá el servidor y corré `/mcp` para autenticarte (OAuth) **eligiendo el workspace de este proyecto**. No uses para el proyecto el conector de Linear de claude.ai: admite un solo workspace por cuenta, y como cada proyecto tiene su workspace, chocaría con el de otro proyecto. El servidor de `.mcp.json` tiene su propio login, aparte del conector. Después verificá vos, con `get_workspace` del servidor `linear`, que el workspace es el de `linear.workspace` en `infra.properties`.
- [auto] Crear los labels de la sección 18.5 con el MCP de Linear.
- [manual] Dejar apagados el agente de código de Linear y las automatizaciones que consumen créditos; notificaciones al mínimo; en GitHub, acceso de las apps solo a los repos del proyecto. Si hay una herramienta anterior, revocar sus tokens y archivarla.
- [manual] Crear las tres vistas estándar de workspace, Product development, User reports e Incidentes (sección 18.9). Guiar a la persona paso a paso; si el MCP de Linear permite crear vistas de workspace, hacerlo así **(verificar)**.
- [manual] Crear las plantillas de issue y la de spec (sección 18.7). Pasale el texto listo para pegar.
- [manual] Conectar GitHub con Linear siguiendo `PRIMEROS_PASOS.md`, paso 4, “Conectar GitHub con Linear”, en su orden: activar la integración en Linear; en GitHub, darle a la app de Linear acceso a `<repo>` (*Configure → Repository access*); configurar las automatizaciones (PR abierto → En revisión, merge a `develop` → En QA, con reglas por rama destino). No se usan issues de GitHub: Linear es la fuente única.

**Chequeo [auto]:** listar statuses y labels del team con el MCP y compararlos con la sección 18; crear un issue de prueba en Linear, una rama con su ID y un PR a `develop`, y ver que el issue pasa a En revisión; al mergear, que pasa a En QA. Después cerrar y borrar lo de prueba.

## Paso 5. Sentry [mixto]

- [manual] Crear o elegir la organización de Sentry.
- [auto si hay MCP o CLI de Sentry, si no manual] Crear un proyecto de Sentry por componente (cada Worker, cada frontend, cada app). Anotar los slugs en el estado.
- [manual] Instalar la integración en Sentry (*Organization Settings → Integrations → Linear*) y activarla en Linear (*Settings → Workspace → Integrations → Sentry*).
- [mixto] Crear la alerta recomendada **“Todo error nuevo → Linear”** (ver `PRIMEROS_PASOS.md`, paso 5). Si la API o el MCP de Sentry permiten crear una alerta con la acción Linear **(verificar)**, hacelo vos; si no, guiá a la persona.
- [auto] Cargar cada DSN como variable del componente (no es secreto, pero tampoco va en el código).

**Chequeo:** forzar un error en dev; aparece en Sentry y como issue en Triage de Linear; completarlo en Linear y ver que se resuelve en Sentry.

## Paso 6. Cloudflare y Neon [mixto]

- Las cuentas ya existen desde el paso 0.
- [manual] Dominio: si no existe, comprarlo en Cloudflare Registrar (es pago: preguntá antes). Si ya existe en otro registrador, agregarlo a Cloudflare y cambiar sus nameservers por los que indica Cloudflare (o transferirlo). Esperar a que la zona quede activa.
- [mixto] Crear solo las piezas elegidas en el paso 2 y sus dominios por entorno (guidelines, sección 1.2): `<dominio>` y `dev.<dominio>` en los Workers de los frontends; `api.<dominio>` y `api-dev.<dominio>` en los Workers, como custom domains. Neon Auth se activa en el proyecto de Neon de cada entorno.
- [manual] `wrangler login` (autorización de la persona).
- [mixto] Neon: crear `<app>-dev` y `<app>-prod` con `neonctl` si la persona te da acceso, o guiarla en la consola. Crear los roles `app_owner` y `app_user`. Las contraseñas las guarda la persona.
- [auto] Vincular el repo con Neon **desde `packages/db`** (`cd packages/db && neon init …`, después `neon env pull`): `.neon`, `neon.ts` y `.env.local` quedan en el paquete de la base. Probar con `pnpm db:migrate` contra la rama de dev.
- [manual] La persona crea los Hyperdrive con el connection string directo (sin pooling): le das el comando `npx wrangler hyperdrive create <app>-db-dev --connection-string="..."` para que lo corra ella. Vos anotás los IDs (no son secretos) en el estado y en los `wrangler.jsonc`.
- [auto] Crear buckets de R2 y colas por entorno con `wrangler`.
- [manual] Cargar los secretos de cada Worker: le das los comandos `wrangler secret put <NOMBRE> --env dev|prod` para que los corra ella.
- [manual] Conectar cada Worker, de la API y de los frontends, a Workers Builds desde el dashboard, con directorio raíz y rutas a vigilar (sección 8.5).
- [auto] Health check (guidelines, sección 3.10) en `apps/api/src/workers/crons`. Todo en planes gratis: dev cuesta 0.
- Backup (sección 3.8): no se activa en el arranque. Es de prod fase 2 y necesita Workers Paid (5 USD por mes); dejalo anotado como pendiente en el issue “Bootstrap” y se activa cuando la persona lo pida.

**Chequeo [auto]:** push a `develop`, esperar el deploy y llamar al endpoint de salud; responde y llega a Neon. Cada dominio de dev responde con TLS.

**Workers Builds en el monorepo: la configuración que funciona.** Un Worker por app, cada uno conectado al mismo repo (*Workers & Pages → Create application → Continue with GitHub*). Por cada uno, la persona carga en el panel:
- Nombre del Worker igual al `name` del `wrangler.jsonc` de la app (`<producto>-<app>`).
- Root directory: `apps/<app>`, sin barra al principio.
- Build command: `cd ../.. && npm ci && npm run build -w @<scope>/<app>` (con pnpm: `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @<scope>/<app> build`). El `cd ../..` hace falta porque el lockfile está en la raíz: sin eso el build no instala las dependencias del workspace.
- Production branch `main` con deploy command `npx wrangler deploy`. Builds de las otras ramas activados en *Branch control*, con el mismo build command y deploy `npx wrangler versions upload`.
- Preview URLs activadas en *Settings → Domains & Routes* (por defecto vienen apagadas). No toques “Disable builds”: apaga todos los deploys.
- Build watch paths: `apps/<app>/*`, cada paquete que usa (`packages/<pkg>/*`), el `package.json` y el lockfile de la raíz (ficha `CLOUDFLARE_WORKERS_BUILDS.md`, sección 3.1; `scripts/cf-builds.sh` los calcula).
- Sin Cloudflare Access: la autenticación la hace la app con Neon Auth.
- Si el primer build no dispara, primer deploy a mano desde `apps/<app>` con `npx wrangler deploy` (después de `wrangler login`) y se prueba de nuevo con un push.
- Si el repo se transfiere a otra organización, cada Worker se vuelve a conectar al repo.
- Si el proyecto viene de otra plataforma (por ejemplo Vercel), la persona desinstala esa app de la organización de GitHub y se borran `vercel.json` y `.vercel/`.

La tabla con todos los campos está en [`ARRANQUE_GUIADO.md`](ARRANQUE_GUIADO.md), bloque 6.

## Paso 7. GitHub Actions [mixto]

- [auto] Agregar los workflows de la sección 8.5 y marcarlos como checks obligatorios.
- [manual] Cargar los secretos por Environment: le das los comandos `gh secret set <NOMBRE> --env dev|prod` para que los corra ella.
- [auto] Control local (guidelines, sección 14.7): `pnpm add -D husky lint-staged` en la raíz, script `"prepare": "husky"` y bloque `lint-staged` en el `package.json` raíz, y `pnpm install` para instalar los hooks. Dejar `.husky/pre-commit`, `.husky/pre-push`, `.claude/settings.json` y `.claude/hooks/` como vienen con el playbook.
- [auto] Playwright (guidelines, sección 10.1): crear `apps/e2e/` con `playwright.config.ts`, un primer test `@smoke` del login y el workflow `e2e.yml`, y marcarlo como check obligatorio en `develop` y `main`.
- [manual] Cargar la contraseña del usuario de prueba de dev con `gh secret set E2E_USER_PASSWORD --env dev`.
- [auto] Versiones (guidelines, sección 8.7; guía `playbook/setup/VERSIONES.md`): copiar `playbook/setup/plantillas/release.mjs` y `esperar-version.sh` a `tools/` (el `.sh` ejecutable), script `"release": "node tools/release.mjs"` en el `package.json` raíz, `passThroughEnv` de `TEST_DATABASE_URL` en `turbo.json`, job `release-checks` en `ci.yml` (check obligatorio en `main`), `release.yml` con `migrate-prod`, `release` y `verify-prod`, `migrate.yml` sin push a `main`, merge commits habilitados en el repo y `version` en `GET /health` (binding `version_metadata`).
- [manual] Cargar las variables del repo `DEV_API_URL`, `DEV_APP_URLS`, `PROD_API_URL` y `PROD_APP_URLS` (le das los comandos `gh variable set <NOMBRE>`; no son secretos).
- Desde este paso, vos tampoco commiteás sin checks en verde ni usás `--no-verify`.

**Chequeo [auto]:** en una rama de prueba, un commit con un error de tipos es rechazado por el hook y un push con un test roto también; un `git commit --no-verify` queda bloqueado por el hook de Claude Code. Un PR con un test roto queda bloqueado en CI; un PR sano pasa. `node tools/release.mjs --check` corre y dice qué falta para la primera versión. Después borrar la rama.

## Paso 8. Feedback desde la app (opcional) [mixto]

Preguntá si lo quiere. Si sí:
- [manual] La persona crea la clave de API de Linear y la carga con `wrangler secret put LINEAR_API_KEY --env dev|prod`.
- [auto] Implementar el endpoint del Worker y el botón del frontend (sección 18.8), por el flujo normal de issues y PR.

**Chequeo [auto]:** un reporte de prueba en dev llega a Triage sin datos personales.

## Paso 9. Notion [mixto]

- [manual] Crear el workspace de Notion de la organización y conectarlo a Claude, con acceso solo a la documentación pública.
- [auto] Crear la estructura de páginas (manuales, ayuda, API pública).
- [manual] Publicar (*Share → Publish*) y decidir si se indexa en buscadores. **Preguntá antes**: es público.

**Chequeo:** la página se abre desde una ventana privada.

## Paso 10. Agentes y documentación base [auto]

- [auto] Actualizar los documentos de los pasos 1 y 2 con lo que quedó configurado: dominios, IDs públicos, proyectos de Sentry y de Linear. Sumar a `0001-stack-inicial.md` el enlace al issue “Bootstrap” de Linear. Explicale a la persona la regla: todo cambio de definición de producto o de arquitectura deja su ADR en el mismo PR (guidelines, sección 12.2).
- [auto] Dejar un issue “Bootstrap” en Linear con el resumen del estado y los pendientes marcados **(verificar)**.

**Chequeo:** el issue existe y enlaza el repo.

## Paso 11. Ciclo de prueba de punta a punta [mixto]

Seguí el paso 11 de `PRIMEROS_PASOS.md`: pedido → spec en Linear → aprobación de la persona (Listo) → implementación → PR → CI → review → dev → QA → Hecho → `develop → main` con aprobación → prod, más un error forzado Sentry → Linear → resuelto.

**Chequeo:** el ciclo completo pasó y el error de prueba se resolvió.

## Paso 12. Listo para desarrollar (Definition of Ready) [mixto]

El proyecto está listo cuando se cumple todo esto. Revisalo punto por punto con la persona:
- [ ] Relevamiento hecho: documento de negocio (y funcional, si existe) aprobado.
- [ ] Arquitectura acordada: documento de arquitectura y ADR `0001` aprobados y en el repo.
- [ ] Repo con `main` y `develop` protegidas, Environments `dev` y `prod`, y la app de Claude con acceso solo a sus repos.
- [ ] Cloudflare con el dominio activo, y dev y prod respondiendo en sus dominios.
- [ ] Neon con sus dos bases y Hyperdrive; los secretos cargados, ninguno en el repo.
- [ ] CI, hooks locales y Playwright en verde, como checks obligatorios.
- [ ] Sentry enviando a Linear.
- [ ] Linear con team, estados, labels y vistas estándar.
- [ ] Notion conectado, si el producto tiene documentación pública.
- [ ] **Primera funcionalidad lista:** tomá del documento de producto la primera funcionalidad, cargala como issue con su spec en **En refinamiento** y pedile a la persona que lo apruebe. Cuando pasa a **Listo**, el arranque terminó.

**Chequeo:** todos los pasos del estado cerrados (`hecho`, `hecho antes`, `no aplica` o `después`). Cerrá con un resumen de una pantalla: qué quedó listo, qué quedó manual pendiente y qué puntos siguen **(verificar)**.
