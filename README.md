# Agentic Engineering Playbook

[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml)

**Español** · [English](README.en.md)

El playbook de la **empresa de una persona**: vos y un equipo de agentes de IA arman y operan un producto web completo sobre Cloudflare y Neon, con infraestructura escalable y segura, arquitectura y patrones definidos, un proceso con dev y prod, y operación (errores, logs, soporte) desde el primer día. Vos decidís y aprobás; los agentes hacen. Arranca en costo cero y crece con el producto.

Lo copiás a un repo y trae resuelto lo que en cada proyecto se vuelve a decidir desde cero: la infraestructura, el proceso de desarrollo, el arranque de las cuentas, el CI/CD y la operación.

**Para quién es**
- **La empresa de una persona** (el caso ideal): una sola persona con criterio de producto que quiere un producto en producción, mantenido y escalable, sin contratar un equipo ni armar el proceso desde cero. Los agentes cubren los roles (producto, diseño, arquitectura, desarrollo, QA, seguridad, DevOps, revisión); las decisiones son tuyas.
- **Equipos chicos** (2 a 5 personas): el mismo proceso funciona con más gente; cada persona trabaja con sus agentes y las reglas (issues, revisión, pruebas, versiones) son las mismas.
- **Agencias que arman varios productos**: cada proyecto sale igual, con su propio repo, Linear y cuentas.

**Para quién no es**
- Equipos grandes que ya tienen su plataforma, su proceso y su equipo de infraestructura.
- Stacks que no son Cloudflare Workers + Postgres (Neon). Se puede adaptar, pero hay que reescribir guidelines y skills.

**Qué lo hace distinto.** No es una lista de consejos: es un proceso que los agentes ejecutan. Hay un skill de Claude Code por rol (PO, UX/UI, Arquitecto, Frontend, Backend, Datos, QA, Seguridad, DevOps, Code Reviewer), reglas que los hooks hacen cumplir, un arranque guiado que verifica cada paso y un costo que empieza en cero.

**En este README:** [Qué tenés al terminar](#qué-tenés-al-terminar) · [Requisitos](#requisitos) · [Empezar](#empezar) · [Diagramas](#cómo-funciona-en-diagramas) · [Paso a paso](#cómo-arrancar-un-proyecto-paso-a-paso) · [Stack y procesos](#stack-y-procesos) · [FAQ](#faq-y-problemas-comunes) · [Glosario](#glosario) · [Versiones](#versiones-del-playbook) · [Dónde está cada cosa](#dónde-está-cada-cosa) · [Contribuir](#contribuir)

## Qué tenés al terminar

- **Un monorepo funcionando**, salido del starter (`playbook/starter/`): `site` (web pública), `backoffice` (panel interno), `api` (Hono en Workers) y `packages/db` (esquema, migraciones y RLS), con un ejemplo completo de “tareas” de punta a punta.
- **Dos entornos separados.** Dev: el Worker Preview `dev` de cada Worker, que se publica solo en cada push a `develop`. Prod: tu dominio (o `*.workers.dev`), que solo se actualiza con el PR `develop → main`.
- **CI/CD automático:** checks en cada push, migraciones de dev y prod, versión `vX.Y.Z` con tag y Release en cada pase a prod, verificación de que el deploy quedó sano y vuelta atrás documentada.
- **Base de datos con seguridad por fila** (RLS) en Neon, conectada por Hyperdrive, con un proyecto para dev y otro para prod.
- **Login con Neon Auth**, validado en la API con el JWKS, y **la API protegida por defecto**: toda ruta exige sesión salvo una lista corta de públicas, con un test que lo comprueba.
- **Un estándar de UI propio** (estética y patrones de pantalla) que se define antes de la primera pantalla y que todas siguen.
- **Linear configurado** con estados, labels, vistas y specs, y **Sentry** que manda cada error nuevo de prod a Linear.
- **Un equipo de diez agentes** listo para tomar issues, con revisión obligatoria por rol y registro de tiempo.
- **Un registro del arranque** (`SETUP_STATUS.md`) que dice qué se hizo, cuándo y cómo se comprobó.

**Cuánto tarda** (estimación, depende de cuántas cuentas ya tengas y de si comprás dominio):
- **Camino rápido:** unos 30 a 60 minutos hasta ver el starter publicado en `workers.dev`.
- **Arranque completo:** una o dos jornadas, con relevamiento del negocio, arquitectura, todas las cuentas conectadas y un ciclo de prueba hasta prod.

**Cuánto cuesta.** La infraestructura arranca en **0**: dev cuesta 0 siempre y prod también mientras entre en los planes gratis (hasta unos 500 usuarios activos con los supuestos de la guía). Después se paga por uso. **El costo principal es el agente:** Claude Code necesita un plan pago de Claude o créditos de API. Detalle en [`COSTOS.md`](playbook/architecture/COSTOS.md).

## Requisitos

Antes del `git clone`:

| Qué | Para qué | Notas |
|---|---|---|
| **Claude Code** | El agente que ejecuta todo | Con plan pago de Claude (Pro o Max) o créditos de API. Es el costo principal: ver [`COSTOS.md`](playbook/architecture/COSTOS.md#0-el-costo-principal-el-agente-claude-code). |
| **Node 22** | Build, tests y Wrangler | La versión queda fijada en `.nvmrc`. |
| **npm** (o pnpm) | Dependencias del monorepo | npm por defecto. Si el repo tiene `pnpm-lock.yaml`, se usa pnpm: lo decide el lockfile. |
| **git** | Control de versiones | — |
| **`gh`** (GitHub CLI) | Crear el repo, Environments y secretos | Con sesión iniciada: `gh auth login`. |
| **`jq`** | Lo usan algunos scripts y hooks | Recomendado; los hooks funcionan sin él. |
| **bash** | Scripts del arranque | macOS, Linux o WSL. **Windows nativo no está soportado.** |

**Cuentas** (todas tienen plan gratis): GitHub, Cloudflare, Neon, Linear y Sentry. El dominio es opcional: sin dominio, todo corre en `*.workers.dev`. Crear las cuentas y aceptar términos lo hacés vos; el agente te guía.

**Opcional:** [Claude in Chrome](https://claude.com/chrome), para que el agente te ayude en los paneles de Cloudflare, GitHub, Linear y Sentry. Sin él, te dicta qué tocar.

## Empezar

### Probalo en 30 minutos (modo rápido)

```bash
git clone https://github.com/beaglecoder/agentic-engineering-playbook mi-proyecto
cd mi-proyecto
claude
```

y escribís **modo rápido**. El agente despliega el starter en `workers.dev` con lo mínimo: sin Linear, sin Sentry, sin Neon y sin dominio. Sirve para ver cómo trabaja antes de comprometerte. Cuando quieras el arranque completo, decís **iniciar** y sigue desde ahí.

### Arranque completo

Mismo comienzo, pero escribís **iniciar**. El agente te lleva de las cuentas vacías a la primera funcionalidad lista para desarrollar, de a **un paso por vez**:

- Hace lo que puede por CLI (`gh`, `wrangler`, `neon`) o por MCP (Linear, Sentry, Cloudflare, Neon). Si conectaste Claude in Chrome, te ayuda en el navegador.
- En lo que es tuyo (crear cuentas, aprobar permisos, pagar, pegar secretos) te dice exactamente qué tocar. Eso nunca lo hace por vos.
- Verifica cada paso antes de pasar al siguiente y lo anota en `SETUP_STATUS.md`. Si cortás, decís **iniciar** otra vez y sigue donde quedó.
- Si clonaste el playbook, detecta que el `origin` apunta acá y crea el repo de tu proyecto en tu cuenta u organización. Tu proyecto nunca se sube a este repo.

Cómo lo conduce: [`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md). Qué hace en cada paso: [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md). A mano, con checklist: [`PRIMEROS_PASOS.md`](playbook/setup/PRIMEROS_PASOS.md).

**Otras formas de empezar**
- **Con “Use this template”** de GitHub: creás tu repo desde este, lo clonás, abrís `claude` y escribís **iniciar**.
- **En un repo que ya existe:** abrís Claude Code en él y escribís *“Traé el playbook de https://github.com/beaglecoder/agentic-engineering-playbook a este repo y después iniciar”*.

**Tu idioma.** Los documentos están en español, pero el agente te habla en el idioma en que le escribas. **start** también funciona.

### Con otro agente (Codex, Cursor…)

El punto de entrada para cualquier agente es [`AGENTS.md`](AGENTS.md): reglas, equipo, flujo y cómo adaptar los skills de Claude Code. Los skills y los hooks de `.claude/` son de Claude Code; los hooks de git (`.husky/`) y el CI funcionan con cualquier agente.

## Cómo funciona, en diagramas

Los nombres de los estados de Linear están en inglés, tal como se ven en Linear.

### La infraestructura

```mermaid
flowchart LR
    U(["Usuarios"]) --> EDGE

    subgraph CF["Cloudflare"]
        EDGE["DNS, TLS, WAF,<br/>rate limiting, Turnstile"]
        SITE["Worker site<br/>archivos estáticos"]
        BO["Worker backoffice<br/>archivos estáticos"]
        API["Worker api<br/>Hono"]
        Q["Queues"]
        CRON["Cron Triggers<br/>health check y backup"]
        R2[("R2<br/>archivos y backups")]
        HD["Hyperdrive"]
    end

    subgraph NEON["Neon"]
        PG[("Postgres<br/>con RLS")]
        AUTH["Neon Auth"]
    end

    SENTRY["Sentry"] -->|"error nuevo"| LINEAR["Linear"]

    EDGE --> SITE
    EDGE --> BO
    EDGE --> API
    SITE -->|"login"| AUTH
    BO -->|"login"| AUTH
    SITE -->|"fetch"| API
    BO -->|"fetch"| API
    API -->|"valida el JWT"| AUTH
    API --> HD --> PG
    API --> R2
    API --> Q
    CRON --> API
    API -.->|"errores"| SENTRY
    SITE -.->|"errores"| SENTRY
```

Dev y prod son dos copias completas y separadas. Cada Worker existe una vez y tiene dos caras: **prod** (rama `main`, tu dominio o `<worker>.<subdominio>.workers.dev`) y el **Worker Preview `dev`** (rama `develop`, `dev-<worker>.<subdominio>.workers.dev`). Cada entorno tiene su proyecto de Neon, su Neon Auth, su Hyperdrive, su bucket de R2 y sus colas. El backup diario de la base a R2 se activa recién cuando el producto creció ([`COSTOS.md`](playbook/architecture/COSTOS.md), sección 6).

### El camino del código

```mermaid
flowchart TD
    A["Commit en develop"] --> B["Hooks locales<br/>lint, typecheck y tests de lo afectado"]
    B --> C["Code review por rol del diff"]
    C --> D["git push a develop"]
    D --> E["GitHub Actions<br/>ci.yml y migraciones de dev"]
    D --> F["Workers Builds<br/>publica el Preview dev de cada app"]
    E --> G["dev: QA verifica en dev-worker.workers.dev"]
    F --> G
    G --> H["npm run release<br/>versión vX.Y.Z, CHANGELOG y PR develop → main"]
    H --> I["release-checks<br/>todo el monorepo, build, db:check, audit, dev sano"]
    I --> J{"La persona aprueba<br/>y mergea (merge commit)"}
    J --> K["Workers Builds: deploy a prod"]
    J --> L["release.yml<br/>migra prod, tag vX.Y.Z, Release"]
    K --> M{"¿prod sano en vX.Y.Z?"}
    L --> M
    M -->|"sí"| N["Issues a Done"]
    M -->|"no"| O["Rollback: wrangler rollback,<br/>después git revert y versión nueva"]
```

A `develop` se sube directo, sin PR. El único PR es `develop → main` y lo mergea la persona. Nadie usa `--no-verify`: los hooks lo bloquean. Detalle: [`CI_CD.md`](playbook/setup/CI_CD.md).

### El equipo

```mermaid
flowchart TB
    P(["Persona<br/>decide y aprueba"])

    subgraph DEF["Definen"]
        PO["Product Owner"]
        UX["UX/UI"]
        AR["Arquitecto"]
    end

    subgraph BUILD["Construyen"]
        FE["Frontend"]
        BE["Backend"]
        DA["Datos"]
    end

    subgraph VER["Verifican, en paralelo"]
        CR["Code Reviewer"]
        SEC["Seguridad"]
        QA["QA"]
        OPS["DevOps"]
    end

    P -->|"aprueba el spec: Listo"| DEF
    DEF -->|"spec y piezas chicas"| BUILD
    BUILD -->|"diff con checks en verde"| VER
    VER -->|"aprobado: push a develop"| P
```

La persona aprueba los specs (pasan a Listo), descarta lo que no se hace, pide el pase a prod y mergea el PR `develop → main`. Los agentes no se aprueban a sí mismos.

Quién revisa qué (nadie revisa su propio código; detalle en [`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md)):

| El cambio toca… | Revisa |
|---|---|
| Cualquier código | Code Reviewer, siempre |
| Migraciones, tablas, RLS | Datos (si no es el autor) y Seguridad |
| Auth, permisos, archivos, secretos, endpoints públicos | Seguridad |
| Estructura, piezas de infra nuevas, guidelines | Arquitecto |
| CI/CD, `wrangler.jsonc`, entornos | DevOps |
| UI | UX/UI |
| Comportamiento visible para el usuario | QA, en dev |

### El flujo de un issue en Linear

```mermaid
stateDiagram-v2
    state "In Progress" as InProgress
    state "In Review" as InReview
    state "In QA" as InQA

    [*] --> Triage: idea, pedido o bug de Sentry
    Triage --> Backlog: el PO acepta mirarlo
    Backlog --> Refinement: PO, UX/UI y Arquitecto escriben el spec
    Refinement --> Todo: la persona aprueba el spec
    Todo --> InProgress: un agente lo toma
    InProgress --> InReview: checks locales en verde
    InReview --> InProgress: cambios pedidos
    InReview --> InQA: aprobado y push a develop
    InQA --> InProgress: QA encuentra un problema
    InQA --> Done: merge de develop a main, en prod
    Triage --> Canceled: la persona descarta
    Backlog --> Canceled: la persona descarta
    Refinement --> Canceled: la persona descarta
    Done --> [*]
    Canceled --> [*]
```

`Todo` es **Listo**: solo la persona mueve ahí, y un agente solo toma issues en Listo. **Done** quiere decir “en producción”. Estados y reglas: guidelines, sección 18.

## Cómo arrancar un proyecto, paso a paso

> **Regla: no se desarrolla sin relevamiento y arquitectura acordada.** Primero las cuentas, después el problema de negocio, después la arquitectura, y recién ahí la configuración y el código.

Es lo que recorre el agente cuando decís **iniciar**:

0. **Cuentas base.** Creás las cuentas de GitHub, Linear, Cloudflare, Neon y Sentry (registrarte y aceptar términos lo hacés vos; el agente te guía y después conecta todo). Los proveedores opcionales se eligen más adelante.
1. **Relevamiento del negocio.** Qué problema resuelve, para quién y qué tiene que cubrir. Te pide los documentos que tengas (problemática, definición de producto, pitch y, opcional, un [documento funcional](playbook/business/FUNCIONAL.md) con módulos y casos de uso) y pregunta lo que falte. Produce el documento de negocio.
2. **Arquitectura.** Partiendo de las [plantillas propuestas](playbook/architecture/PLANTILLAS.md) (web institucional, back office, mobile, escritorio, combinado) se elige la de este proyecto, con sus plataformas, piezas de Cloudflare y [proveedores opcionales](playbook/architecture/PROVEEDORES.md). Produce el documento de arquitectura y el ADR `0001`.
3. **GitHub.** Organización, repo, ramas `develop` (dev, por defecto) y `main` (prod), Environments `dev` y `prod`.
4. **Linear.** Workspace, estados, labels, vistas estándar, conexión con GitHub.
5. **Sentry.** Proyectos y la alerta que manda cada error nuevo a Linear.
6. **Cloudflare y Neon.** Dominio y DNS, Workers (frontends con archivos estáticos y API) y lo que lleve el producto, prod en su dominio y dev como Worker Preview `dev` de cada Worker, bases y Hyperdrive, secretos, y el health check. Dev cuesta 0; al salir a producción se suma el dominio, y cuando el producto crece, el backup diario de la base a R2 (unos 5 USD por mes). Ver [costos por fase](playbook/architecture/COSTOS.md).
7. **CI/CD.** Workflows listos para copiar (checks, migraciones, versiones con tag y verificación de dev y prod), hooks locales y Playwright. Guía: [`CI_CD.md`](playbook/setup/CI_CD.md).
8. **Feedback desde la app** (opcional).
9. **Notion** para la documentación pública, si hace falta.
10. **Agentes.** Claude Code con sus skills y los documentos iniciales actualizados con lo configurado.
11. **Ciclo de prueba.** Una feature chica recorre todo el flujo hasta prod, más un error de prueba de Sentry a Linear.
12. **Listo para desarrollar.** Se revisa la *Definition of Ready* y la primera funcionalidad queda con su spec aprobado en Listo.

**Después del arranque**
- Cada tarea la toma el rol que corresponde (ver [`TEAM.md`](playbook/team/TEAM.md)), cargando su skill.
- Todo cambio pasa por el code review por rol ([`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md)) antes de subirse a `develop`.
- Los documentos de `playbook/business/` y `playbook/architecture/` evolucionan con el producto; los specs de cada feature van en Linear y las decisiones, en `playbook/adr/`.
- **Operación y soporte:** cada error nuevo de prod llega de Sentry a Linear como issue; `/health` dice qué versión corre y contra qué base; los logs están en Workers Logs; si un pase a prod sale mal, se vuelve atrás con `wrangler rollback` y un `git revert` ([`CI_CD.md`](playbook/setup/CI_CD.md), sección 10). Los arreglos chicos sin issue se anotan en el issue semanal de ajustes rápidos.

## Stack y procesos

**Stack que asume**
- Frontend: React o Vue (Vite + TypeScript) en Cloudflare Workers con archivos estáticos. El framework no viene fijo: se elige en el arranque según el producto. Mobile (nativo, React Native, Capacitor o PWA) y escritorio (Electron) también son opciones.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive.
- Auth: Neon Auth; la API valida el JWT con `jose`.
- Proveedores opcionales, solo si el producto los usa: notificaciones (Resend, FCM, APNs), gateway de IA (OpenRouter, AI Gateway) y transcripción (Groq, Workers AI). Ver [`PROVEEDORES.md`](playbook/architecture/PROVEEDORES.md).
- Tooling: monorepo con workspaces de npm (pnpm opcional, lo decide el lockfile) y Turborepo, GitHub Actions, Playwright para pruebas end to end, Sentry, IA vía AI Gateway.
- Gestión: Linear (un workspace por proyecto) para issues, proyectos, cycles, specs, estados y registro de tiempo; Sentry integrado con Linear para los bugs y, opcional, feedback de usuarios desde el producto.
- Documentación pública: Notion (manuales, centro de ayuda y API pública), publicada como sitio de Notion de la organización.

Cuánto cuesta en cada etapa, de cero a volumen grande: [`COSTOS.md`](playbook/architecture/COSTOS.md).

**Procesos que resuelve**
- Entornos dev y prod separados, deploy automático desde GitHub y manejo de secretos: push directo a `develop` despliega dev; un único PR `develop → main` pasa a prod como versión `vX.Y.Z`, con tag, changelog, migración, verificación y vuelta atrás.
- Seguridad de APIs, autenticación y datos (RLS).
- Testing obligatorio, con Playwright después de cada deploy a dev y en el pase a prod, documentación automática y observabilidad con Sentry.
- Documentación en dos lugares: la interna en el repo (ADRs, READMEs, OpenAPI) y la pública en Notion, con quién la actualiza y cuándo.
- Specs en Linear y decisiones en el código: cada cambio de definición de producto o de arquitectura deja su ADR en el repo, enlazado al spec.
- Nada roto llega al repo: lint, typecheck y tests corren en la máquina antes de cada commit y push (hooks de git y de Claude Code), y de nuevo en CI.
- Code review con revisores obligatorios según lo que toca cada cambio, antes de subirlo.
- Qué modelo de IA usar en cada rol y fase: nivel alto para definir el pedido, modelos más simples para implementar en piezas chicas.
- Specs escritos por los agentes (PO y Arquitecto) como documentos de Linear: la persona solo los revisa y los aprueba.
- Gestión del trabajo en Linear para una empresa de una sola persona o un equipo muy chico: cada tarea es un issue que los agentes toman y cierran con sus commits, resumen y tiempo, y con esos tiempos se arma un reporte mensual de horas, con aprobación humana para lo que se construye y lo que va a prod.

> **Si tu stack es otro**, este playbook no aplica tal cual: hay que adaptar las guidelines (`playbook/guidelines/`) y los skills antes de usarlo.

## FAQ y problemas comunes

**¿Necesito un dominio?** No. Dev vive siempre en `*.workers.dev` y prod también puede, hasta que salgas con marca propia. El dominio se compra en la fase 1 de prod (unos 10 USD por año).

**¿npm o pnpm?** npm por defecto. Si el repo tiene `pnpm-lock.yaml`, los scripts y hooks usan pnpm. No mezcles los dos lockfiles.

**¿Puedo usarlo sin Linear?** Hoy no: Linear es parte del proceso (issues, specs, estados, aprobaciones y tiempo). El modo rápido funciona sin Linear para probar. Un modo con GitHub Issues está en el [ROADMAP](ROADMAP.md).

**¿Funciona en Windows?** Con WSL, sí. En Windows nativo no: los scripts y hooks son de bash.

**¿Cuánto cuesta Claude?** Claude Code necesita un plan pago de Claude o créditos de API, y es el costo principal del proyecto. Órdenes de magnitud y cómo bajarlo: [`COSTOS.md`](playbook/architecture/COSTOS.md#0-el-costo-principal-el-agente-claude-code).

**¿Cómo actualizo el playbook en mi proyecto?** Decís **actualizar el playbook**. El agente trae el último tag, reemplaza lo que es del playbook y no pisa lo que es tuyo ([`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md), sección 7).

**¿Cómo devuelvo una mejora?** Si en tu proyecto arreglaste algo que le sirve a cualquiera, llevalo a un PR de este repo, sin datos de tu proyecto: [`CONTRIBUTING.md`](CONTRIBUTING.md#el-camino-de-vuelta-de-tu-proyecto-al-playbook).

**Algo falló en un paso.** Buscá el síntoma en las tablas de errores conocidos:
- Wrangler, Neon, Hyperdrive y Neon Auth: [trampas que ya nos pasaron](playbook/setup/WRANGLER_Y_NEON.md#3-trampas-que-ya-nos-pasaron).
- CI/CD, ramas, versiones y deploys: [problemas típicos](playbook/setup/CI_CD.md#12-problemas-típicos).
- Workers Builds en el panel de Cloudflare: [errores típicos](playbook/setup/CLOUDFLARE_WORKERS_BUILDS.md#6-errores-típicos-y-cómo-se-ven) (sección 6).

Si no está, abrí un [issue](https://github.com/beaglecoder/agentic-engineering-playbook/issues/new/choose) con el paso, lo que esperabas y lo que pasó.

## Glosario

| Término | Qué es |
|---|---|
| **Worker** | Un programa que corre en la red de Cloudflare. Acá cada app (site, backoffice, api) es un Worker. |
| **Worker Preview** | Una versión de un Worker publicada aparte, con su propia URL. El Preview `dev` de cada Worker es el entorno de dev. |
| **Workers Builds** | El build de Cloudflare conectado a GitHub: en cada push construye y publica el Worker (prod desde `main`, el Preview `dev` desde `develop`). |
| **Hyperdrive** | El servicio de Cloudflare que mantiene el pool de conexiones a Postgres desde los Workers. Uno por entorno. |
| **RLS** | *Row Level Security*: reglas de Postgres que deciden qué filas ve cada usuario, aunque la consulta pida todas. |
| **ADR** | *Architecture Decision Record*: un archivo corto en `playbook/adr/` que deja escrita una decisión, por qué y qué se descartó. |
| **Definition of Ready** | Lo que tiene que cumplir un issue para que un agente lo tome: spec aprobado, criterios de aceptación y piezas chicas. |
| **Skill** | Un archivo `SKILL.md` en `.claude/skills/` con las instrucciones de un rol. Claude Code lo carga cuando trabaja como ese rol. |
| **MCP** | *Model Context Protocol*: la forma en que el agente usa herramientas externas (Linear, Sentry, Cloudflare, Neon) sin que copies y pegues. |
| **`infra.properties`** | Archivo del proyecto con los IDs de infraestructura (cuentas, Workers, bases, Hyperdrive). Formato: [`infra.properties.example`](playbook/setup/infra.properties.example). |
| **`SETUP_STATUS.md`** | El registro del arranque en la raíz del proyecto: cada paso con su estado, la fecha y cómo se comprobó. Plantilla: [`SETUP_STATUS.template.md`](playbook/setup/SETUP_STATUS.template.md). |

## Versiones del playbook

- El playbook se versiona con tags `vN` (la primera publicada es **`v35`**). Cada versión tiene su entrada en el [`CHANGELOG.md`](CHANGELOG.md), con lo que cambia, lo que rompe y los arreglos.
- La versión de la que salió tu proyecto queda en el encabezado de `SETUP_STATUS.md`.
- Para traer lo nuevo, decís **actualizar el playbook**: el agente trae el último tag y te muestra lo que rompe antes de aplicarlo.

## Dónde está cada cosa

| Para… | Leé |
|---|---|
| Que un agente sepa cómo trabajar | [`AGENTS.md`](AGENTS.md) |
| Arrancar un proyecto | Decir **iniciar** en Claude Code ([`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md) y [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md)) o a mano con [`PRIMEROS_PASOS.md`](playbook/setup/PRIMEROS_PASOS.md) |
| Ver el código de partida | [`playbook/starter/STARTER.md`](playbook/starter/STARTER.md) |
| Stack, patrones, seguridad, despliegue y convenciones | [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md) |
| Ramas, dev y prod, CI/CD, versiones y vuelta atrás | [`CI_CD.md`](playbook/setup/CI_CD.md) |
| Elegir la arquitectura de un proyecto | [`PLANTILLAS.md`](playbook/architecture/PLANTILLAS.md) y [`PROVEEDORES.md`](playbook/architecture/PROVEEDORES.md) |
| Saber cuánto cuesta | [`COSTOS.md`](playbook/architecture/COSTOS.md) |
| Roles y code review | [`TEAM.md`](playbook/team/TEAM.md) y [`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md) |
| Proponer un cambio o devolver una mejora | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| Qué cambió y qué viene | [`CHANGELOG.md`](CHANGELOG.md) y [`ROADMAP.md`](ROADMAP.md) |
| Reportar una vulnerabilidad | [`SECURITY.md`](SECURITY.md) |

```
/
├─ AGENTS.md                         → punto de entrada para cualquier agente: reglas, equipo, flujo
├─ CLAUDE.md                         → lo carga Claude Code: importa AGENTS.md y activa “iniciar”
├─ README.md / README.en.md          → este archivo, en español y en inglés
├─ CONTRIBUTING.md                   → cómo proponer cambios y devolver mejoras desde un proyecto
├─ CHANGELOG.md                      → qué cambia en cada versión vN
├─ ROADMAP.md                        → lo pendiente y las ideas, para tomar
├─ SECURITY.md                       → cómo reportar una vulnerabilidad
├─ CODE_OF_CONDUCT.md                → cómo nos tratamos
├─ LICENSE                           → MIT
├─ playbook/
│  ├─ starter/                       → código de partida: monorepo con site, backoffice, api y packages/db, con el ejemplo de “tareas”
│  ├─ setup/PRIMEROS_PASOS.md        → arranque de un proyecto con checklist, para hacerlo a mano
│  ├─ setup/ARRANQUE_GUIADO.md       → cómo te guía el agente al decir “iniciar”: un paso por vez, verificación, registro y actualización del playbook
│  ├─ setup/BOOTSTRAP_AGENT.md       → qué se hace en cada paso del arranque
│  ├─ setup/SETUP_STATUS.template.md → plantilla del registro del arranque (SETUP_STATUS.md en el proyecto)
│  ├─ setup/detectar-estado.sh       → inventario de solo lectura de lo que ya está hecho
│  ├─ setup/CI_CD.md                 → ramas develop y main, dev con Worker Previews, CI/CD, versiones, Sentry y Linear: de cero a funcionando
│  ├─ setup/plantillas/              → archivos listos para copiar a la raíz: workflows, scripts de release y verificación, y configuración del repo
│  ├─ setup/CLOUDFLARE_WORKERS_BUILDS.md → ficha campo por campo del panel de Cloudflare: Root directory, comandos, ramas, previews y errores típicos
│  ├─ setup/CLOUDFLARE_AUTOMATIZADO.md → lo mismo hecho por el agente con Wrangler y la API: token, Workers, secretos, Neon, Hyperdrive, R2, dominio
│  ├─ setup/WRANGLER_Y_NEON.md       → referencia de comandos de Wrangler y del CLI de Neon, cuándo usar cada uno y trampas conocidas
│  ├─ setup/BASE_DE_DATOS.md         → ejemplo completo y verificado: Neon en dos proyectos, app_user por SQL, Hyperdrive por entorno, dev contra la base de dev, packages/db y /health
│  ├─ setup/scripts/                 → scripts bash del arranque: GitHub, Cloudflare, secretos, Neon y Hyperdrive
│  ├─ setup/infra.properties.example → formato de infra.properties: todos los IDs de infraestructura del proyecto
│  ├─ setup/MONOREPO_CLOUDFLARE.md   → guía de monorepo con un Worker por app
│  ├─ business/README.md             → plantilla de la definición de negocio y producto
│  ├─ business/FUNCIONAL.md          → plantilla opcional del documento funcional (módulos, casos de uso)
│  ├─ architecture/README.md         → plantilla de la arquitectura del producto
│  ├─ architecture/PLANTILLAS.md     → plantillas de arquitectura propuestas, por tipo de proyecto
│  ├─ architecture/PROVEEDORES.md    → catálogo de proveedores opcionales
│  ├─ architecture/COSTOS.md         → el costo del agente, costos por servicio y por volumen, y costo de IA
│  ├─ adr/0000-plantilla.md          → decisiones de producto y de arquitectura (ADRs), siempre en el repo
│  ├─ guidelines/ENGINEERING_GUIDELINES.md  → stack, patrones, seguridad, despliegue, testing, convenciones
│  ├─ guidelines/ESTANDAR_DE_UI.md   → qué define cada proyecto de su UI antes de construir pantallas: opciones, componentes reutilizables y plantilla
│  ├─ team/TEAM.md                   → roles, responsabilidades y flujo de trabajo del equipo
│  ├─ team/CODE_REVIEW.md            → proceso de code review entre roles
│  └─ assets/                        → gráfico de costos (SVG); los diagramas del README están en Mermaid
├─ .claude/skills/<rol>/SKILL.md     → un skill por rol del equipo, más estandar-ui, iniciar y actualizar-playbook
├─ .claude/settings.json + hooks/    → hooks de Claude Code: checks antes de terminar y bloqueo de --no-verify
├─ .husky/pre-commit, pre-push       → hooks de git: lint, typecheck y tests antes de commitear y de subir
├─ .github/pull_request_template.md  → plantilla del PR develop → main
├─ .github/ISSUE_TEMPLATE/           → plantillas de issues de este repo: bug y mejora
├─ .github/workflows/ci.yml          → CI de este repo: shellcheck, actionlint, links y tests de hooks
└─ tests/                            → tests de los hooks y scripts del playbook
```

## Contribuir

Las mejoras son bienvenidas, sobre todo las que salen de un proyecto real: un paso que falló, un error con su arreglo, un script que faltaba. Cómo proponerlas, cómo se versiona y qué revisa el CI: [`CONTRIBUTING.md`](CONTRIBUTING.md). Lo pendiente para tomar está en el [`ROADMAP.md`](ROADMAP.md). Para vulnerabilidades, [`SECURITY.md`](SECURITY.md); para cómo nos tratamos, [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

Licencia [MIT](LICENSE): documentos y código.
