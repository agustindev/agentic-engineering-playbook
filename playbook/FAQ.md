# Preguntas frecuentes

Lo que no entra en el [README](../README.es.md): requisitos en detalle, otras formas de empezar, problemas comunes, glosario, versiones y el mapa del repo.

## Requisitos

Antes del `git clone`:

| Qué | Para qué | Notas |
|---|---|---|
| **Claude Code** | El agente que ejecuta todo | Con plan pago de Claude (Pro o Max) o créditos de API. Es el costo principal: ver [`COSTOS.md`](architecture/COSTOS.md#0-el-costo-principal-el-agente-claude-code). |
| **Node 22** | Build, tests y Wrangler | La versión queda fijada en `.nvmrc`. |
| **npm** (o pnpm) | Dependencias del monorepo | npm por defecto. Si el repo tiene `pnpm-lock.yaml`, se usa pnpm: lo decide el lockfile. |
| **git** | Control de versiones | — |
| **`gh`** (GitHub CLI) | Crear el repo, Environments y secretos | Con sesión iniciada: `gh auth login`. |
| **`jq`** | Lo usan algunos scripts y hooks | Recomendado; los hooks funcionan sin él. |
| **bash** | Scripts del arranque | macOS, Linux o WSL. **Windows nativo no está soportado.** |

**Cuentas** (todas tienen plan gratis): GitHub, Cloudflare, Neon, Linear y Sentry. El dominio es opcional: sin dominio, todo corre en `*.workers.dev`. Crear las cuentas y aceptar términos lo hacés vos; el agente te guía.

**Opcional:** [Claude in Chrome](https://claude.com/chrome), para que el agente te ayude en los paneles de Cloudflare, GitHub, Linear y Sentry. Sin él, te dicta qué tocar.

## Otras formas de empezar

- **Con “Use this template”** de GitHub: creás tu repo desde este, lo clonás, abrís `claude` y escribís **iniciar**.
- **En un repo que ya existe:** abrís Claude Code en él y escribís *“Traé el playbook de https://github.com/beaglecoder/agentic-engineering-playbook a este repo y después iniciar”*.

**Tu idioma.** Los documentos están en español, pero el agente te habla en el idioma en que le escribas. **start** también funciona.

## Con otro agente (Codex, Cursor…)

El punto de entrada para cualquier agente es [`AGENTS.md`](../AGENTS.md): reglas, equipo, flujo y cómo adaptar los skills de Claude Code. Los skills y los hooks de `.claude/` son de Claude Code; los hooks de git (`.husky/`) y el CI funcionan con cualquier agente.

## Preguntas y problemas comunes

**¿Necesito un dominio?** No. Dev vive siempre en `*.workers.dev` y prod también puede, hasta que salgas con marca propia. El dominio se compra en la fase 1 de prod (unos 10 USD por año).

**¿npm o pnpm?** npm por defecto. Si el repo tiene `pnpm-lock.yaml`, los scripts y hooks usan pnpm. No mezcles los dos lockfiles.

**¿Puedo usarlo sin Linear?** Hoy no: Linear es parte del proceso (issues, specs, estados, aprobaciones y tiempo). El modo rápido funciona sin Linear para probar. Un modo con GitHub Issues está en el [ROADMAP](../ROADMAP.md).

**¿Funciona en Windows?** Con WSL, sí. En Windows nativo no: los scripts y hooks son de bash.

**¿Cuánto cuesta Claude?** Claude Code necesita un plan pago de Claude o créditos de API, y es el costo principal del proyecto. Órdenes de magnitud y cómo bajarlo: [`COSTOS.md`](architecture/COSTOS.md#0-el-costo-principal-el-agente-claude-code).

**¿Cómo actualizo el playbook en mi proyecto?** Decís **actualizar el playbook**. El agente trae el último tag, reemplaza lo que es del playbook y no pisa lo que es tuyo ([`ARRANQUE_GUIADO.md`](setup/ARRANQUE_GUIADO.md), sección 7).

**¿Cómo devuelvo una mejora?** Si en tu proyecto arreglaste algo que le sirve a cualquiera, llevalo a un PR de este repo, sin datos de tu proyecto: [`CONTRIBUTING.md`](../CONTRIBUTING.md#el-camino-de-vuelta-de-tu-proyecto-al-playbook).

**Algo falló en un paso.** Buscá el síntoma en las tablas de errores conocidos:
- Wrangler, Neon, Hyperdrive y Neon Auth: [trampas que ya nos pasaron](setup/WRANGLER_Y_NEON.md#3-trampas-que-ya-nos-pasaron).
- CI/CD, ramas, versiones y deploys: [problemas típicos](setup/CI_CD.md#12-problemas-típicos).
- Workers Builds en el panel de Cloudflare: [errores típicos](setup/CLOUDFLARE_WORKERS_BUILDS.md#6-errores-típicos-y-cómo-se-ven) (sección 6).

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
| **`infra.properties`** | Archivo del proyecto con los IDs de infraestructura (cuentas, Workers, bases, Hyperdrive). Formato: [`infra.properties.example`](setup/infra.properties.example). |
| **`SETUP_STATUS.md`** | El registro del arranque en la raíz del proyecto: cada paso con su estado, la fecha y cómo se comprobó. Plantilla: [`SETUP_STATUS.template.md`](setup/SETUP_STATUS.template.md). |

## Versiones del playbook

- El playbook se versiona con tags `vN` (la primera publicada es **`v35`**). Cada versión tiene su entrada en el [`CHANGELOG.md`](../CHANGELOG.md), con lo que cambia, lo que rompe y los arreglos.
- La versión de la que salió tu proyecto queda en el encabezado de `SETUP_STATUS.md`.
- Para traer lo nuevo, decís **actualizar el playbook**: el agente trae el último tag y te muestra lo que rompe antes de aplicarlo.

## Mapa del repo

```
/
├─ AGENTS.md                         → punto de entrada para cualquier agente: reglas, equipo, flujo
├─ CLAUDE.md                         → lo carga Claude Code: importa AGENTS.md y activa “iniciar”
├─ README.md / README.es.md          → la portada, en inglés y en español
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
│  ├─ FAQ.md                         → este archivo
│  └─ assets/                        → diagramas del README (SVG) y su generador, generar-diagramas.py
├─ .claude/skills/<rol>/SKILL.md     → un skill por rol del equipo, más estandar-ui, iniciar y actualizar-playbook
├─ .claude/settings.json + hooks/    → hooks de Claude Code: checks antes de terminar y bloqueo de --no-verify
├─ .husky/pre-commit, pre-push       → hooks de git: lint, typecheck y tests antes de commitear y de subir
├─ .github/pull_request_template.md  → plantilla del PR develop → main
├─ .github/ISSUE_TEMPLATE/           → plantillas de issues de este repo: bug y mejora
├─ .github/workflows/ci.yml          → CI de este repo: shellcheck, actionlint, links y tests de hooks
└─ tests/                            → tests de los hooks y scripts del playbook
```
