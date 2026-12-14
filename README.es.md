# Agentic Engineering Playbook

[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml)

[English](README.md) · **Español**

El playbook de la **empresa de una persona**: vos y un equipo de agentes de IA arman y operan una plataforma completa (web, backend y, si el producto lo pide, app mobile y escritorio) sobre Cloudflare y Neon.

Lo copiás a la raíz de un repo vacío y trae resuelto lo que en cada proyecto se vuelve a decidir desde cero:

- **La infraestructura.** Una sola, definida de antemano: segura desde el primer día, lista para escalar, que arranca gratis y se paga por uso.
- **El código.** Un starter funcionando (web, panel de gestión, API y base de datos) con la arquitectura y los patrones ya decididos.
- **El proceso.** Primero el problema de negocio y la arquitectura; después, cada funcionalidad del issue al código en producción, con roles, revisión, pruebas y versiones.
- **El arranque.** Un agente te lleva de las cuentas vacías a la primera funcionalidad lista para desarrollar.

Vos decidís y aprobás; los agentes hacen. Así cada proyecto se construye igual, cualquier agente sabe cómo trabajar en él y nada se improvisa. Si se suman más personas, el proceso es el mismo.

![Infraestructura en Cloudflare](playbook/assets/infrastructure.svg)

**En este README:** [Cómo arrancar](#cómo-arrancar) · [Los pasos](#los-pasos) · [Stack y procesos](#stack-y-procesos) · [Cómo fluye el trabajo](#cómo-fluye-el-trabajo) · [Dónde está cada cosa](#dónde-está-cada-cosa)

## Cómo arrancar

```bash
git clone https://github.com/beaglecoder/agentic-engineering-playbook mi-proyecto
cd mi-proyecto
claude
```

y escribís **iniciar**. Nada más. También podés usar **Use this template** en GitHub y hacer lo mismo en tu repo nuevo.

Desde ahí te guía el agente, de a **un paso por vez**. Hace lo que puede por CLI y MCP, y en lo que es tuyo te dice exactamente qué tocar; con [Claude in Chrome](https://claude.com/chrome) te ayuda en el navegador. Verifica cada paso antes de pasar al siguiente y lo anota en `SETUP_STATUS.md`. Si cortás, volvés a decir **iniciar** y sigue donde quedó. Lo que nunca hace por vos: crear cuentas, aprobar permisos, pagar ni escribir secretos.

¿Querés verlo andando primero? Escribí **modo rápido**: el starter publicado en `*.workers.dev` en unos 30 minutos, sin Linear, Sentry, Neon ni dominio.

**Necesitás** Claude Code (plan pago de Claude o créditos de API: es el costo principal), Node 22, git, `gh` y bash (macOS, Linux o WSL), y cuentas gratis en GitHub, Cloudflare, Neon, Linear y Sentry. El dominio es opcional. Detalle en las [preguntas frecuentes](playbook/FAQ.md).

## Los pasos

> **Regla: no se desarrolla sin relevamiento y arquitectura acordada.** Primero las cuentas, después el problema de negocio, después la arquitectura, y recién ahí la configuración y el código.

0. **Cuentas.** GitHub, Linear, Cloudflare, Neon y Sentry. Registrarte y aceptar términos lo hacés vos; el agente te guía y después conecta todo.
1. **Relevamiento del negocio.** Qué problema resuelve, para quién y qué tiene que cubrir. Te pide los documentos que tengas y pregunta lo que falte.
2. **Arquitectura.** Elegís entre las [plantillas propuestas](playbook/architecture/TEMPLATES.md) (web institucional, back office, mobile, escritorio, combinado), con el framework del frontend, las piezas de Cloudflare y los [proveedores opcionales](playbook/architecture/PROVIDERS.md). Produce el documento de arquitectura y el ADR `0001`.
3. **GitHub y el código.** Repo, ramas `develop` (dev) y `main` (prod), y el monorepo salido del [starter](playbook/starter/STARTER.md).
4. **Linear.** Workspace, estados, labels, vistas estándar y conexión con GitHub.
5. **Sentry.** Proyectos y la alerta que convierte cada error nuevo en un issue de Linear.
6. **Cloudflare y Neon.** Workers, prod en tu dominio y dev como Preview `dev` de cada Worker, bases y Hyperdrive, secretos y el health check.
7. **CI/CD.** Workflows listos para copiar (checks, migraciones, versiones con tag y verificación del deploy), hooks locales y Playwright.
8. **Feedback desde la app** (opcional).
9. **Notion** para la documentación pública, si hace falta.
10. **Agentes.** Claude Code con sus skills y los documentos iniciales actualizados con lo configurado.
11. **Ciclo de prueba.** Una feature chica recorre todo el flujo hasta prod, más un error de prueba de Sentry a Linear.
12. **Listo para desarrollar.** La primera funcionalidad queda con su spec aprobado en Listo.

**Después del arranque**
- Cada tarea la toma el rol que corresponde ([`TEAM.md`](playbook/team/TEAM.md)), con su skill cargado.
- Todo cambio pasa por el code review por rol, una sola vez y todo junto antes de prod: todo lo que entró desde la última versión. En dev no se revisa cada cambio; las migraciones nuevas se prueban contra una base antes del push.
- Los errores nuevos de prod llegan de Sentry a Linear; `/health` dice qué versión corre; un pase a prod que salió mal se vuelve atrás con `wrangler rollback` y un `git revert`.
- Para traer una versión nueva del playbook, decís **actualizar el playbook**: el agente trae lo nuevo sin pisar lo que es tuyo.

## Stack y procesos

**Stack**
- Frontend: React o Vue (Vite + TypeScript), elegido según el producto, en Cloudflare Workers con archivos estáticos. Mobile y escritorio, si el producto los pide.
- Backend: Cloudflare Workers con Hono, Cron Triggers, Queues, R2 y Durable Objects.
- Datos: Neon Postgres (pgvector + RLS) vía Hyperdrive. Auth: Neon Auth; la API valida el JWT con `jose`.
- Tooling: workspaces de npm y Turborepo, GitHub Actions, Playwright y Sentry.
- Trabajo: Linear (un workspace por proyecto) para issues, specs, estados y tiempo. Documentación pública en Notion.

**Procesos que resuelve**
- Dev y prod separados: un push a `develop` despliega dev; un único PR `develop → main` pasa a prod como versión `vX.Y.Z`, con tag, changelog, migración, verificación y vuelta atrás.
- Seguro por defecto: toda ruta de la API exige sesión, los datos se protegen con RLS y los secretos nunca van en el código.
- Nada roto llega al repo: lint, typecheck y tests corren antes de cada commit y push, y de nuevo en CI.
- Code review por rol: nadie revisa su propio código.
- Specs escritos por los agentes como documentos de Linear: vos solo los revisás y los aprobás.
- El modelo justo para cada rol y fase: nivel alto para definir el pedido, modelos más livianos para construir en piezas chicas.
- Tiempo registrado en cada issue, que se junta en un reporte mensual de horas.

**Cuánto cuesta.** La infraestructura arranca en **0**: dev siempre, y prod mientras entre en los planes gratis. Después se paga a medida que crece. El costo principal es el agente. Detalle: [`COSTS.md`](playbook/architecture/COSTS.md).

> **Si tu stack es otro**, el playbook no aplica tal cual: primero hay que adaptar las guidelines y los skills.

## Cómo fluye el trabajo

Todo trabajo es un issue de Linear. Vos aprobás qué se construye y qué pasa a producción; los agentes hacen el resto. Los diagramas están en inglés, con los nombres de los estados tal como se ven en Linear.

![Flujo de desarrollo de punta a punta](playbook/assets/linear-flow.svg)

## Dónde está cada cosa

| Para… | Leé |
|---|---|
| Que un agente sepa cómo trabajar | [`AGENTS.md`](AGENTS.md) |
| Arrancar un proyecto | Decir **iniciar** en Claude Code ([`GUIDED_SETUP.md`](playbook/setup/GUIDED_SETUP.md)) o a mano con [`GETTING_STARTED.md`](playbook/setup/GETTING_STARTED.md) |
| Ver el código de partida | [`STARTER.md`](playbook/starter/STARTER.md) |
| Stack, patrones, seguridad, despliegue y convenciones | [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md) |
| Ramas, dev y prod, CI/CD, versiones y vuelta atrás | [`CI_CD.md`](playbook/setup/CI_CD.md) |
| Elegir la arquitectura de un proyecto | [`TEMPLATES.md`](playbook/architecture/TEMPLATES.md) y [`PROVIDERS.md`](playbook/architecture/PROVIDERS.md) |
| Saber cuánto cuesta | [`COSTS.md`](playbook/architecture/COSTS.md) |
| Roles y code review | [`TEAM.md`](playbook/team/TEAM.md) y [`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md) |
| Requisitos, preguntas frecuentes, errores y glosario | [`FAQ.md`](playbook/FAQ.md) |

## Contribuir

Las mejoras son bienvenidas, sobre todo las que salen de un proyecto real: [`CONTRIBUTING.md`](CONTRIBUTING.md). Lo pendiente está en el [`ROADMAP.md`](ROADMAP.md) y lo que cambió, en el [`CHANGELOG.md`](CHANGELOG.md). Vulnerabilidades: [`SECURITY.md`](SECURITY.md).

Licencia: [MIT](LICENSE).
