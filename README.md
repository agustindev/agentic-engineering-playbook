# Agentic Engineering Playbook

Un manual listo para que un equipo de agentes de IA, con una persona a cargo, arme y opere una plataforma completa: web, backend y, si el producto lo pide, app mobile y escritorio.

Lo copiás a la raíz de un repo vacío y trae resuelto lo que en cada proyecto se vuelve a decidir desde cero:

- **La infraestructura.** Una sola, definida de antemano, segura desde el primer día, que arranca gratis y se paga por uso.
- **El proceso.** Primero el problema de negocio y la arquitectura; después, cada funcionalidad del issue al código en producción, con roles, revisión y pruebas.
- **El arranque.** Un agente te lleva de las cuentas vacías a la primera funcionalidad lista para desarrollar.

Así cada proyecto se construye igual, cualquier agente sabe cómo trabajar en él y nada se improvisa.

![Infraestructura en Cloudflare](playbook/assets/infraestructura-v3.svg)

**En este README:** [Cómo arrancar](#cómo-arrancar-un-proyecto-paso-a-paso) · [Stack y procesos](#stack-y-procesos) · [Diagramas](#cómo-funciona-en-diagramas) · [Dónde está cada cosa](#dónde-está-cada-cosa)

## Cómo arrancar un proyecto, paso a paso

> **Regla: no se desarrolla sin relevamiento y arquitectura acordada.** Primero las cuentas, después el problema de negocio, después la arquitectura, y recién ahí la configuración y el código.

**Abrís Claude Code y decís “iniciar”.** Nada más:

```
git clone <url-de-este-repo> <nombre-del-proyecto>
cd <nombre-del-proyecto>
claude
```

y escribís **iniciar**. Si el repo del proyecto ya existe, abrís Claude Code en él y escribís: *“Traé el playbook de <url-de-este-repo> a este repo y después iniciar”*.

Desde ahí te guía el agente, de a **un paso por vez**: te dice qué sigue, hace lo que puede por CLI y MCP, en lo que es tuyo te dice exactamente qué tocar y, si conectás Claude in Chrome, lo hace con vos en el navegador (los paneles de Cloudflare, GitHub, Linear y Sentry); lo que nunca hace por vos es crear cuentas, aprobar permisos, pagar ni escribir secretos, verifica cada paso antes de pasar al siguiente y deja registro en **`SETUP_STATUS.md`**, en la raíz del proyecto: cada paso con su estado, la fecha y cómo se comprobó. Si cortás, volvés a decir **iniciar** y sigue donde quedó; si el proyecto ya tenía cosas hechas, las detecta, las verifica y las marca. Cómo lo conduce: [`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md). Qué hace en cada paso: [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md). Si preferís hacerlo a mano, la misma lista con checklist está en [`PRIMEROS_PASOS.md`](playbook/setup/PRIMEROS_PASOS.md).

Cada proyecto lleva su copia del playbook. Cuando el playbook cambia, decís **actualizar el playbook** y el agente trae lo nuevo sin pisar lo que es del proyecto ([`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md), sección 7).

Los pasos, en orden:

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
- Cada tarea la toma el rol que corresponde (ver `playbook/team/TEAM.md`), cargando su skill.
- Todo cambio pasa por el flujo de code review (`playbook/team/CODE_REVIEW.md`) antes de mergear.
- Los documentos de `playbook/business/` y `playbook/architecture/` evolucionan con el producto; los specs de cada feature van en Linear y las decisiones, en `playbook/adr/`.

## Stack y procesos

**Stack que asume**
- Frontend: React o Vue (Vite + TypeScript) en Cloudflare Workers con archivos estáticos. El framework no viene fijo: se elige en el arranque según el producto. Mobile (nativo, React Native, Capacitor o PWA) y escritorio (Electron o Tauri) también son opciones.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive.
- Auth: Neon Auth; la API valida el JWT con `jose`.
- Proveedores opcionales, solo si el producto los usa: notificaciones (Resend, FCM, APNs), gateway de IA (OpenRouter, AI Gateway) y transcripción (Groq, Workers AI). Ver [`PROVEEDORES.md`](playbook/architecture/PROVEEDORES.md).
- Tooling: monorepo pnpm + Turborepo, GitHub Actions, Playwright para pruebas end to end, Sentry, IA vía AI Gateway.
- Gestión: Linear (un workspace por proyecto) para tickets, proyectos, cycles, specs y tablero del equipo de agentes; Sentry integrado con Linear para los bugs y, opcional, feedback de usuarios desde el producto.
- Documentación pública: Notion (manuales, centro de ayuda y API pública), publicada como sitio de Notion de la organización.

Cuánto cuesta en cada etapa, de cero a volumen grande: [`COSTOS.md`](playbook/architecture/COSTOS.md).

**Procesos que resuelve**
- Entornos dev y prod separados, deploy automático desde GitHub y manejo de secretos: push directo a `develop` despliega dev; un único PR `develop → main` pasa a prod como versión `vX.Y.Z`, con tag, changelog, verificación y vuelta atrás.
- Seguridad de APIs, autenticación y datos (RLS).
- Testing obligatorio, con Playwright después de cada deploy a dev y en el pase a prod, documentación automática y observabilidad con Sentry.
- Documentación en dos lugares: la interna en el repo (ADRs, READMEs, OpenAPI) y la pública en Notion, con quién la actualiza y cuándo.
- Specs en Linear y decisiones en el código: cada cambio de definición de producto o de arquitectura deja su ADR en el repo, enlazado al spec.
- Nada roto llega al repo: lint, typecheck y tests corren en la máquina antes de cada commit y push (hooks de git y de Claude Code), y de nuevo en CI.
- Code review con revisores obligatorios según lo que toca cada cambio, antes de subirlo.
- Qué modelo de IA usar en cada rol y fase: nivel alto para definir el pedido, modelos más simples para implementar en piezas chicas.
- Specs escritos por los agentes (PO y Arquitecto) como documentos de Linear: la persona solo los revisa y los aprueba.
- Gestión del trabajo en Linear para una empresa de una sola persona o un equipo muy chico: cada tarea es un ticket que los agentes toman y cierran con sus commits, resumen y tiempo, y con esos tiempos se arma un reporte mensual de horas, con aprobación humana para lo que se construye y lo que va a prod.

> **Si tu stack es otro**, este playbook no aplica tal cual: hay que adaptar las guidelines (`playbook/guidelines/`) y los skills antes de usarlo.

## Cómo funciona, en diagramas

Los diagramas están en inglés, con los nombres de los estados tal como se ven en Linear.

**La infraestructura** (el diagrama del principio). Todo corre sobre Cloudflare: dominio y DNS, la web y la API en Workers (la web, con archivos estáticos), colas, crons, archivos, la conexión a la base, y la pareja de Workers con Cron: el health check, que vigila que todo responda, y el backup, que desde prod fase 2 copia cada noche la base cifrada a R2. En la entrada, la seguridad perimetral. Fuera de Cloudflare quedan Neon (Postgres y Neon Auth), Sentry, y las notificaciones y el proveedor de IA si el producto los usa. Abajo, la cadena de entrega: issue en Linear, Claude Code sube el cambio a `develop`, Cloudflare lo despliega en dev y GitHub aplica las migraciones en Neon; el PR `develop → main` lo pasa a prod. Dev y prod son dos copias completas y separadas.

**El flujo completo.** Organizado por los estados del issue en Linear: qué pasa en cada uno y quién lo hace.

![Flujo completo de desarrollo](playbook/assets/flujo-completo.svg)

**El equipo.** Una persona decide y aprueba; diez agentes definen, construyen y verifican (la verificación corre en paralelo para que sea rápida).

![El equipo: una persona y diez agentes](playbook/assets/equipo.svg)

**El camino del código.** De la rama del issue a producción, con los controles de cada punto.

![El camino del código](playbook/assets/camino-del-codigo.svg)

## Dónde está cada cosa

| Para… | Leé |
|---|---|
| Que un agente sepa cómo trabajar | [`AGENTS.md`](AGENTS.md) |
| Arrancar un proyecto | Decir **iniciar** en Claude Code ([`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md) y [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md)) o a mano con [`PRIMEROS_PASOS.md`](playbook/setup/PRIMEROS_PASOS.md) |
| Stack, patrones, seguridad, despliegue y convenciones | [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md) |
| Ramas, dev y prod, CI/CD, versiones y vuelta atrás | [`CI_CD.md`](playbook/setup/CI_CD.md) |
| Elegir la arquitectura de un proyecto | [`PLANTILLAS.md`](playbook/architecture/PLANTILLAS.md) y [`PROVEEDORES.md`](playbook/architecture/PROVEEDORES.md) |
| Saber cuánto cuesta | [`COSTOS.md`](playbook/architecture/COSTOS.md) |
| Roles y code review | [`TEAM.md`](playbook/team/TEAM.md) y [`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md) |

```
/
├─ AGENTS.md                         → punto de entrada para cualquier agente: reglas, equipo, flujo
├─ CLAUDE.md                         → lo carga Claude Code: importa AGENTS.md y activa “iniciar”
├─ README.md                         → este archivo
├─ playbook/
│  ├─ setup/PRIMEROS_PASOS.md        → arranque de un proyecto con checklist, para hacerlo a mano
│  ├─ setup/ARRANQUE_GUIADO.md       → cómo te guía el agente al decir “iniciar”: un paso por vez, verificación, registro y actualización del playbook
│  ├─ setup/BOOTSTRAP_AGENT.md       → qué se hace en cada paso del arranque
│  ├─ setup/SETUP_STATUS.template.md → plantilla del registro del arranque (SETUP_STATUS.md en el proyecto)
│  ├─ setup/detectar-estado.sh       → inventario de solo lectura de lo que ya está hecho
│  ├─ setup/CI_CD.md                 → ramas develop y main, dev con Worker Previews, CI/CD, versiones, Sentry y Linear: de cero a funcionando
│  ├─ setup/plantillas/              → archivos listos para copiar a la raíz: workflows ci, migrate y release, y scripts release, upload-preview y verify-deploy
│  ├─ setup/CLOUDFLARE_WORKERS_BUILDS.md → ficha campo por campo del panel de Cloudflare: Root directory, comandos, ramas, previews y errores típicos
│  ├─ setup/CLOUDFLARE_AUTOMATIZADO.md → lo mismo hecho por el agente con Wrangler y la API: token, Workers, secretos, Neon, Hyperdrive, R2, dominio
│  ├─ setup/WRANGLER_Y_NEON.md       → referencia de comandos de Wrangler y del CLI de Neon, cuándo usar cada uno y trampas conocidas
│  ├─ setup/BASE_DE_DATOS.md         → ejemplo completo y verificado: Neon en dos proyectos, app_user por SQL, Hyperdrive por entorno, dev (Worker Previews) contra la base de dev, packages/db y /health
│  ├─ setup/scripts/                 → scripts bash del bloque 6: cf-check, cf-workers, cf-builds, cf-secrets, neon-hyperdrive
│  ├─ setup/infra.properties.example → formato de infra.properties: todos los IDs de infraestructura del proyecto, a mano
│  ├─ setup/MONOREPO_CLOUDFLARE.md   → guía de monorepo con un Worker por app
│  ├─ business/README.md             → plantilla de la definición de negocio y producto
│  ├─ business/FUNCIONAL.md          → plantilla opcional del documento funcional (módulos, casos de uso)
│  ├─ architecture/README.md         → plantilla de la arquitectura del producto
│  ├─ architecture/PLANTILLAS.md     → plantillas de arquitectura propuestas, por tipo de proyecto
│  ├─ architecture/PROVEEDORES.md    → catálogo de proveedores opcionales
│  ├─ architecture/COSTOS.md         → costos por servicio y por volumen, y costo de IA
│  ├─ adr/0000-plantilla.md          → decisiones de producto y de arquitectura (ADRs), siempre en el repo
│  ├─ guidelines/ENGINEERING_GUIDELINES.md  → stack, patrones, seguridad, despliegue, testing, convenciones
│  ├─ guidelines/ESTANDAR_DE_UI.md   → qué define cada proyecto de su UI antes de construir pantallas: opciones, componentes reutilizables y plantilla
│  ├─ team/TEAM.md                   → roles, responsabilidades y flujo de trabajo del equipo
│  ├─ team/CODE_REVIEW.md            → proceso de code review entre roles
│  └─ assets/                        → diagramas (SVG)
├─ .claude/skills/<rol>/SKILL.md     → un skill por rol del equipo, más estandar-ui, iniciar y actualizar-playbook
├─ .claude/settings.json + hooks/    → hooks de Claude Code: checks antes de terminar y bloqueo de --no-verify
├─ .husky/pre-commit, pre-push       → hooks de git: lint, typecheck y tests antes de commitear y de subir
└─ .github/pull_request_template.md  → plantilla del PR develop → main
```
