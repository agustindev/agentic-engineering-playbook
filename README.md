# Agentic Engineering Playbook

> **Qué es:** un manual listo para armar una plataforma completa con un equipo de agentes de IA (o personas), siempre de la misma forma. Se copia a la raíz de un repo y cubre las tres cosas que hacen falta para llegar a producción:
>
> - **Qué construir y con qué.** Define la infraestructura (Cloudflare + Neon), la seguridad perimetral, los proveedores opcionales y los costos por volumen de usuarios.
> - **Para qué plataformas.** No es solo web: con plantillas de arquitectura para web institucional, back office, backend/API, app mobile (Android e iOS) y escritorio (Windows, macOS y Linux), y la arquitectura de cada producto se elige al arrancar.
> - **Cómo se trabaja.** Lleva el proceso completo de desarrollo: relevamiento del negocio, arquitectura, configuración de las herramientas, y después cada funcionalidad de punta a punta, del issue en Linear al código en producción, con roles, code review, tests, monitoreo y feedback.
>
> Es más que un framework: es el manual de cómo se arma, se opera y se paga la plataforma, que cualquier agente puede seguir desde un proyecto vacío.

![Infraestructura en Cloudflare](docs/assets/infraestructura-v3.svg)

Todo corre sobre Cloudflare: dominio y DNS, la web en Pages, la API en Workers, colas, crons, archivos, conexión a la base un Worker de health check y, en la entrada, la seguridad perimetral (DDoS, WAF, rate limiting, Turnstile). Fuera de Cloudflare quedan Neon (Postgres y Neon Auth), Sentry, y las notificaciones y el proveedor de IA si el producto los usa. Abajo, la cadena de entrega: issue en Linear, Claude Code abre el PR, y GitHub despliega en Cloudflare y aplica las migraciones en Neon. Dev y prod son dos copias completas y separadas.

**En este README:** [Para qué sirve](#para-qué-sirve) · [Cómo arrancar](#cómo-arrancar-un-proyecto-paso-a-paso) · [Stack y procesos](#stack-y-procesos) · [Diagramas](#cómo-funciona-en-diagramas) · [Dónde está cada cosa](#dónde-está-cada-cosa)

## Para qué sirve
- Arrancar un proyecto nuevo guiado por un agente, paso a paso: desde los documentos de negocio hasta tener todo configurado y la primera funcionalidad lista para desarrollar.
- Da a cualquier agente el contexto completo de cómo se construye: reglas, patrones y convenciones.
- Define un equipo de 10 roles, cada uno con su skill (PO, UX/UI, arquitecto, devs front/back/datos, QA, seguridad, DevOps, code reviewer).
- Fija el flujo de trabajo de punta a punta: historia → diseño → código → code review por alguien distinto al autor → dev → prod.

## Cómo arrancar un proyecto, paso a paso

> **Regla: no se desarrolla sin relevamiento y arquitectura acordada.** Primero las cuentas, después el problema de negocio, después la arquitectura, y recién ahí la configuración y el código.

Abrís Claude Code (u otro agente) en una carpeta nueva con este playbook y pegás el prompt de [`docs/setup/BOOTSTRAP_AGENT.md`](docs/setup/BOOTSTRAP_AGENT.md). El agente te lleva por estos pasos en orden: hace lo que puede por CLI y MCP, te dice exactamente qué tocar en lo manual, verifica cada paso antes de seguir y guarda el avance para retomar. Si preferís hacerlo a mano, la misma lista con checklist está en [`docs/setup/PRIMEROS_PASOS.md`](docs/setup/PRIMEROS_PASOS.md).

0. **Cuentas base.** Creás las cuentas de GitHub, Linear, Cloudflare, Neon y Sentry (registrarte y aceptar términos lo hacés vos; el agente te guía y después conecta todo). Los proveedores opcionales se eligen más adelante.
1. **Relevamiento del negocio.** Qué problema resuelve, para quién y qué tiene que cubrir. Te pide los documentos que tengas (problemática, definición de producto, pitch y, opcional, un [documento funcional](docs/business/FUNCIONAL.md) con módulos y casos de uso) y pregunta lo que falte. Produce el documento de negocio.
2. **Arquitectura.** Partiendo de las [plantillas propuestas](docs/architecture/PLANTILLAS.md) (web institucional, back office, mobile, escritorio, combinado) se elige la de este proyecto, con sus plataformas, piezas de Cloudflare y [proveedores opcionales](docs/architecture/PROVEEDORES.md). Produce el documento de arquitectura y el ADR `0001`.
3. **GitHub.** Organización, repo, `main` y `develop` protegidas, Environments `dev` y `prod`.
4. **Linear.** Workspace, estados, labels, vistas estándar, project Operación y mantenimiento, conexión con GitHub.
5. **Sentry.** Proyectos y la alerta que manda cada error nuevo a Linear.
6. **Cloudflare y Neon.** Dominio y DNS, Pages, Workers y lo que lleve el producto, dominios de dev y prod, bases y Hyperdrive, y secretos.
7. **CI.** Workflows, hooks locales y Playwright como checks obligatorios.
8. **Feedback desde la app** (opcional).
9. **Notion** para la documentación pública, si hace falta.
10. **Agentes.** Claude Code con sus skills y los documentos iniciales actualizados con lo configurado.
11. **Ciclo de prueba.** Una feature chica recorre todo el flujo hasta prod, más un error de prueba de Sentry a Linear.
12. **Listo para desarrollar.** Se revisa la *Definition of Ready* y la primera funcionalidad queda con su spec aprobado en Listo.

**Después del arranque**
- Cada tarea la toma el rol que corresponde (ver `docs/team/TEAM.md`), cargando su skill.
- Todo cambio pasa por el flujo de code review (`docs/team/CODE_REVIEW.md`) antes de mergear.
- Los documentos de `docs/business/` y `docs/architecture/` evolucionan con el producto; los specs de cada feature van en Linear y las decisiones, en `docs/adr/`.

## Stack y procesos

**Stack que asume**
- Frontend: React o Vue (Vite + TypeScript) en Cloudflare Pages.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive.
- Auth: Neon Auth; la API valida el JWT con `jose`.
- Proveedores opcionales, solo si el producto los usa: notificaciones (Resend, FCM, APNs), gateway de IA (OpenRouter, AI Gateway) y transcripción (Groq, Workers AI). Ver [`PROVEEDORES.md`](docs/architecture/PROVEEDORES.md).
- Tooling: monorepo pnpm + Turborepo, GitHub Actions, Playwright para pruebas end to end, Sentry, IA vía AI Gateway.
- Gestión: Linear (un workspace por proyecto) para tickets, proyectos, cycles, specs y tablero del equipo de agentes; Sentry integrado con Linear para los bugs y, opcional, feedback de usuarios desde el producto.
- Documentación pública: Notion (manuales, centro de ayuda y API pública), publicada como sitio de Notion de la organización.

Cuánto cuesta en cada etapa, de cero a volumen grande: [`COSTOS.md`](docs/architecture/COSTOS.md).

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

**El camino del código.** De la rama del issue a producción, con los controles de cada punto.

![El camino del código](docs/assets/camino-del-codigo.svg)

## Dónde está cada cosa

| Para… | Leé |
|---|---|
| Que un agente sepa cómo trabajar | [`AGENTS.md`](AGENTS.md) |
| Arrancar un proyecto | [`BOOTSTRAP_AGENT.md`](docs/setup/BOOTSTRAP_AGENT.md) (con agente) o [`PRIMEROS_PASOS.md`](docs/setup/PRIMEROS_PASOS.md) (a mano) |
| Stack, patrones, seguridad, despliegue y convenciones | [`ENGINEERING_GUIDELINES.md`](docs/guidelines/ENGINEERING_GUIDELINES.md) |
| Elegir la arquitectura de un proyecto | [`PLANTILLAS.md`](docs/architecture/PLANTILLAS.md) y [`PROVEEDORES.md`](docs/architecture/PROVEEDORES.md) |
| Saber cuánto cuesta | [`COSTOS.md`](docs/architecture/COSTOS.md) |
| Roles y code review | [`TEAM.md`](docs/team/TEAM.md) y [`CODE_REVIEW.md`](docs/team/CODE_REVIEW.md) |

```
/
├─ AGENTS.md                         → punto de entrada para cualquier agente: reglas, equipo, flujo
├─ README.md                         → este archivo
├─ docs/
│  ├─ setup/PRIMEROS_PASOS.md        → arranque de un proyecto con checklist, para hacerlo a mano
│  ├─ setup/BOOTSTRAP_AGENT.md       → arranque guiado: el agente te lleva paso a paso hasta dejar todo listo
│  ├─ setup/bootstrap-state.template.yaml → estado del bootstrap, para retomar
│  ├─ business/README.md             → plantilla de la definición de negocio y producto
│  ├─ business/FUNCIONAL.md          → plantilla opcional del documento funcional (módulos, casos de uso)
│  ├─ architecture/README.md         → plantilla de la arquitectura del producto
│  ├─ architecture/PLANTILLAS.md     → plantillas de arquitectura propuestas, por tipo de proyecto
│  ├─ architecture/PROVEEDORES.md    → catálogo de proveedores opcionales
│  ├─ architecture/COSTOS.md         → costos por servicio y por volumen, y costo de IA
│  ├─ adr/0000-plantilla.md          → decisiones de producto y de arquitectura (ADRs), siempre en el repo
│  ├─ guidelines/ENGINEERING_GUIDELINES.md  → stack, patrones, seguridad, despliegue, testing, convenciones
│  ├─ team/TEAM.md                   → roles, responsabilidades y flujo de trabajo del equipo
│  ├─ team/CODE_REVIEW.md            → proceso de code review entre roles
│  └─ assets/                        → diagramas (SVG)
├─ .claude/skills/<rol>/SKILL.md     → un skill por rol del equipo
├─ .claude/settings.json + hooks/    → hooks de Claude Code: checks antes de terminar y bloqueo de --no-verify
├─ .husky/pre-commit, pre-push       → hooks de git: lint, typecheck y tests antes de commitear y de subir
└─ .github/pull_request_template.md  → plantilla de PR
```
