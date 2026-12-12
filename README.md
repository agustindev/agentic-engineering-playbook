# Agentic Engineering Playbook

> **Qué es:** un manual listo para copiar a la raíz de un repo, para que un equipo de agentes de IA (o personas) construya productos web siempre de la misma forma.

**Para qué sirve**
- Dárselo a un agente para que levante un proyecto nuevo desde cero con todo el stack conectado, guiándote solo en lo que es manual.
- Da a cualquier agente el contexto completo de cómo se construye: reglas, patrones y convenciones.
- Define un equipo de 10 roles, cada uno con su skill (PO, UX/UI, arquitecto, devs front/back/datos, QA, seguridad, DevOps, code reviewer).
- Fija el flujo de trabajo de punta a punta: historia → diseño → código → code review por alguien distinto al autor → dev → prod.

**Stack que asume**
- Frontend: React o Vue (Vite + TypeScript) en Cloudflare Pages.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive.
- Auth: JWT verificado con `jose` (Better Auth, Neon Auth o Clerk).
- Tooling: monorepo pnpm + Turborepo, GitHub Actions, Sentry, IA vía AI Gateway.
- Gestión: Linear (un workspace por proyecto) para tickets, proyectos, cycles, specs y tablero del equipo de agentes; Sentry integrado con Linear para los bugs y, opcional, feedback de usuarios desde el producto.
- Documentación pública: Notion (manuales, centro de ayuda y API pública), publicada como sitio de Notion de la organización.

**Procesos que resuelve**
- Entornos dev y prod separados, deploy automático desde GitHub y manejo de secretos.
- Seguridad de APIs, autenticación y datos (RLS).
- Testing obligatorio, documentación automática y observabilidad con Sentry.
- Documentación en dos lugares: la interna en el repo (ADRs, READMEs, OpenAPI) y la pública en Notion, con quién la actualiza y cuándo.
- Specs en Linear y decisiones en el código: cada cambio de definición de producto o de arquitectura deja su ADR en el repo, enlazado al spec.
- Nada roto llega al repo: lint, typecheck y tests corren en la máquina antes de cada commit y push (hooks de git y de Claude Code), y de nuevo en CI.
- Code review con revisores obligatorios según lo que toca cada PR.
- Qué modelo de IA usar en cada rol y fase: nivel alto para definir el pedido, modelos más simples para implementar en piezas chicas.
- Specs escritos por los agentes (PO y Arquitecto) como documentos de Linear: la persona solo los revisa y los aprueba.
- Gestión del trabajo en Linear para una empresa de una sola persona o un equipo muy chico: cada tarea es un ticket que los agentes toman y cierran con PR, resumen y tiempo, y con esos tiempos se arma un reporte mensual de horas, con aprobación humana para lo que se construye y lo que va a prod.

> **Si tu stack es otro**, este playbook no aplica tal cual: hay que adaptar las guidelines (`docs/guidelines/`) y los skills antes de usarlo.

## Cómo funciona, en diagramas

Los diagramas están en inglés, con los nombres de los estados tal como se ven en Linear.

**El flujo completo.** Organizado por los estados del issue en Linear: qué pasa en cada uno y quién lo hace.

![Flujo completo de desarrollo](docs/assets/flujo-completo.svg)

**El equipo.** Una persona decide y aprueba; diez agentes definen, construyen y verifican (la verificación corre en paralelo para que sea rápida).

![El equipo: una persona y diez agentes](docs/assets/equipo.svg)

**Los estados en Linear.** Quién mueve cada paso y dónde aprueba la persona.

![Estados de un issue en Linear](docs/assets/estados-linear.svg)

**El camino del código.** De la rama del issue a producción, con los controles de cada punto.

![El camino del código](docs/assets/camino-del-codigo.svg)

## Contenido

```
/
├─ AGENTS.md                         → punto de entrada para cualquier agente: reglas, equipo, flujo
├─ README.md                         → este archivo
├─ docs/
│  ├─ guidelines/ENGINEERING_GUIDELINES.md  → stack, patrones, seguridad, despliegue, testing, convenciones
│  ├─ team/TEAM.md                   → roles, responsabilidades y flujo de trabajo del equipo
│  ├─ team/CODE_REVIEW.md            → proceso de code review entre roles
│  ├─ setup/PRIMEROS_PASOS.md        → cómo dejar todas las herramientas creadas y conectadas (personas)
│  ├─ setup/BOOTSTRAP_AGENT.md       → runbook para que un agente levante el proyecto desde cero
│  ├─ setup/bootstrap-state.template.yaml → estado del bootstrap, para retomar
│  ├─ architecture/README.md         → plantilla de la arquitectura del producto
│  ├─ business/README.md             → plantilla de la definición de negocio y producto
│  ├─ adr/0000-plantilla.md          → decisiones de producto y de arquitectura (ADRs), siempre en el repo
│  └─ assets/                        → diagramas del README (SVG)
├─ .claude/skills/<rol>/SKILL.md     → un skill por rol del equipo
├─ .claude/settings.json + hooks/    → hooks de Claude Code: checks antes de terminar y bloqueo de --no-verify
├─ .husky/pre-commit, pre-push       → hooks de git: lint, typecheck y tests antes de commitear y de subir
└─ .github/pull_request_template.md  → plantilla de PR
```

## Cómo se usa

0. Levantar el proyecto y conectar todas las herramientas:
   - **Con un agente:** abrir Claude Code (u otro) en el repo y pegar el prompt de [`docs/setup/BOOTSTRAP_AGENT.md`](docs/setup/BOOTSTRAP_AGENT.md). El agente hace lo que puede por CLI y MCP, te guía en lo manual y guarda el avance para poder retomar.
   - **A mano:** seguir [`docs/setup/PRIMEROS_PASOS.md`](docs/setup/PRIMEROS_PASOS.md), en orden y con checklist.
1. Copiar el kit a la raíz del repo nuevo.
2. Completar `docs/architecture/` y `docs/business/` del producto; los specs de cada feature van en Linear.
3. Cada tarea la toma el rol que corresponde (ver `docs/team/TEAM.md`), cargando su skill.
4. Todo cambio pasa por el flujo de code review (`docs/team/CODE_REVIEW.md`) antes de mergear.
