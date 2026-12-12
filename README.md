# Agentic Engineering Playbook

> **Qué es:** un manual listo para copiar a la raíz de un repo, para que un equipo de agentes de IA (o personas) construya productos web siempre de la misma forma.

![Infraestructura en Cloudflare](docs/assets/infraestructura-v2.svg)

Todo corre sobre Cloudflare: dominio y DNS, la web en Pages, la API en Workers, colas, crons, archivos, conexión a la base y un Worker de health check. Fuera de Cloudflare quedan Neon (Postgres y Neon Auth), las notificaciones (Resend, FCM y APNs), Sentry y el proveedor de IA si hay. Abajo, la cadena de entrega: issue en Linear, Claude Code abre el PR, y GitHub despliega en Cloudflare y aplica las migraciones en Neon. Dev y prod son dos copias completas y separadas.

**Para qué sirve**
- Arrancar un proyecto nuevo guiado por un agente, paso a paso: desde los documentos de negocio hasta tener todo configurado y la primera funcionalidad lista para desarrollar.
- Da a cualquier agente el contexto completo de cómo se construye: reglas, patrones y convenciones.
- Define un equipo de 10 roles, cada uno con su skill (PO, UX/UI, arquitecto, devs front/back/datos, QA, seguridad, DevOps, code reviewer).
- Fija el flujo de trabajo de punta a punta: historia → diseño → código → code review por alguien distinto al autor → dev → prod.

**Stack que asume**
- Frontend: React o Vue (Vite + TypeScript) en Cloudflare Pages.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive.
- Auth: Neon Auth; la API valida el JWT con `jose`.
- Notificaciones: Resend (email), Firebase Cloud Messaging y APNs (push), según lo que use el producto.
- Tooling: monorepo pnpm + Turborepo, GitHub Actions, Playwright para pruebas end to end, Sentry, IA vía AI Gateway.
- Gestión: Linear (un workspace por proyecto) para tickets, proyectos, cycles, specs y tablero del equipo de agentes; Sentry integrado con Linear para los bugs y, opcional, feedback de usuarios desde el producto.
- Documentación pública: Notion (manuales, centro de ayuda y API pública), publicada como sitio de Notion de la organización.

**Procesos que resuelve**
- Entornos dev y prod separados, deploy automático desde GitHub y manejo de secretos.
- Seguridad de APIs, autenticación y datos (RLS).
- Testing obligatorio, con Playwright en cada PR y después de cada deploy a dev, documentación automática y observabilidad con Sentry.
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
│  ├─ setup/PRIMEROS_PASOS.md        → arranque de un proyecto con checklist, para hacerlo a mano
│  ├─ setup/BOOTSTRAP_AGENT.md       → arranque guiado: el agente te lleva paso a paso hasta dejar todo listo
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

## Cómo arrancar un proyecto, paso a paso

Abrís Claude Code (u otro agente) en una carpeta nueva con este playbook y pegás el prompt de [`docs/setup/BOOTSTRAP_AGENT.md`](docs/setup/BOOTSTRAP_AGENT.md). El agente te lleva por estos pasos en orden: hace lo que puede por CLI y MCP, te dice exactamente qué tocar en lo manual, verifica cada paso antes de seguir y guarda el avance para retomar. Si preferís hacerlo a mano, la misma lista con checklist está en [`docs/setup/PRIMEROS_PASOS.md`](docs/setup/PRIMEROS_PASOS.md).

0. **Entender el proyecto.** Te pide los documentos de negocio y producto que tengas (problemática, qué se quiere atacar, definición de producto, pitch), pregunta lo que falte, incluidas las plataformas (web, Android nativo o React Native, Electron) y las piezas de Cloudflare que lleva. Escribe los documentos iniciales de negocio, arquitectura y el primer ADR, y vos los aprobás.
1. **GitHub.** Organización, repo, `main` y `develop` protegidas, Environments `dev` y `prod`.
2. **Linear.** Workspace, estados, labels, vistas estándar, project Operación y mantenimiento, conexión con GitHub.
3. **Sentry.** Proyectos y la alerta que manda cada error nuevo a Linear.
4. **Cloudflare y Neon.** Dominio y DNS, Pages, Workers y lo que lleve el producto, dominios de dev y prod, bases y Hyperdrive, y secretos.
5. **CI.** Workflows, hooks locales y Playwright como checks obligatorios.
6. **Feedback desde la app** (opcional).
7. **Notion** para la documentación pública, si hace falta.
8. **Agentes.** Claude Code con sus skills y los documentos iniciales actualizados con lo configurado.
9. **Ciclo de prueba.** Una feature chica recorre todo el flujo hasta prod, más un error de prueba de Sentry a Linear.
10. **Listo para desarrollar.** Se revisa la *Definition of Ready* y la primera funcionalidad queda con su spec aprobado en Listo.

**Después del arranque**
- Cada tarea la toma el rol que corresponde (ver `docs/team/TEAM.md`), cargando su skill.
- Todo cambio pasa por el flujo de code review (`docs/team/CODE_REVIEW.md`) antes de mergear.
- Los documentos de `docs/business/` y `docs/architecture/` evolucionan con el producto; los specs de cada feature van en Linear y las decisiones, en `docs/adr/`.
