# AGENTS.md

Leé esto antes de tocar el repo.

Este playbook es un manual para armar una plataforma completa (web, backend y, si el producto lo pide, app mobile y escritorio): define la infraestructura y lleva el proceso de desarrollo de punta a punta, del relevamiento del negocio al código en producción.

Si la persona dice **iniciar**, o el proyecto es nuevo y te pidieron levantarlo desde cero, seguí `playbook/setup/ARRANQUE_GUIADO.md`: la llevás de a un paso por vez, verificás cada uno y dejás registro en `SETUP_STATUS.md`, en la raíz del repo. Qué se hace en cada paso está en `playbook/setup/BOOTSTRAP_AGENT.md`. La versión para personas es `playbook/setup/PRIMEROS_PASOS.md`. Regla: no se desarrolla sin relevamiento del negocio y arquitectura acordada (pasos 1 y 2 de la guía).

## Fuente de verdad

1. `playbook/guidelines/ENGINEERING_GUIDELINES.md` → cómo se construye (genérico, no se cambia sin un ADR aprobado).
2. `playbook/architecture/` → cómo está compuesto este producto.
3. `playbook/business/` → qué hace el producto y por qué (lo estable).
4. Specs de cada feature → documentos de Linear vinculados al project o issue (guidelines, sección 18.7).
5. `playbook/adr/` → decisiones tomadas, de producto y de arquitectura (guidelines, sección 12.2). Quedan siempre en el repo, aunque el spec esté en Linear.

Si algo no está en estos documentos, se propone y se espera aprobación. No se inventan piezas de infraestructura.

## Equipo y skills

Todo trabajo lo hace un rol, con su skill cargado. Ver `playbook/team/TEAM.md`.

| Rol | Skill |
|---|---|
| Product Owner | `.claude/skills/product-owner` |
| Diseñador UX/UI | `.claude/skills/ux-ui-designer` |
| Arquitecto | `.claude/skills/architect` |
| Dev Frontend | `.claude/skills/frontend-dev` |
| Dev Backend | `.claude/skills/backend-dev` |
| Dev de Datos | `.claude/skills/data-dev` |
| QA | `.claude/skills/qa` |
| Revisor de Seguridad | `.claude/skills/security-reviewer` |
| DevOps | `.claude/skills/devops` |
| Code Reviewer | `.claude/skills/code-reviewer` |

Skill transversal: `.claude/skills/estandar-ui`, que cargan UX/UI y Frontend antes de cualquier pantalla. Si el proyecto todavía no tiene `playbook/design/ESTANDAR_UI.md` aprobado, definirlo es lo primero (guidelines, sección 4.6). Cuándo trabajar con agentes separados por rol y cuándo con uno que cambia de skill: `playbook/team/TEAM.md`.

## Reglas de oro

- Nada se sube a `develop` sin: tests, documentación actualizada, checks locales en verde y **code review de un rol distinto al autor**. Nada se mergea a `main` sin CI en verde.
- Nunca commitees sin checks en verde en tu máquina: hacé el cambio, corré `pnpm lint`, `pnpm typecheck` y `pnpm test` (o solo lo afectado: `pnpm turbo run lint typecheck test --filter=...[origin/develop]`), y recién si pasan commiteá en `develop` y, con el code review del diff aprobado, pusheá. No se abren PRs a `develop`: el único PR es `develop → main` (guidelines, sección 8.1). Nunca uses `--no-verify` ni `HUSKY=0`: si un hook falla, arreglá la causa. Los hooks de `.husky/` y de `.claude/settings.json` lo controlan (guidelines, sección 14.7), y después CI vuelve a correr todo.
- Nunca se despliega a prod a mano: prod solo por merge del PR `develop → main`, que se abre con `npm run release` cuando la persona lo pide y lo mergea ella (merge commit). Dev se despliega solo con cada push a `develop`.
- Nunca secretos en el código, logs ni respuestas.
- No se construyen pantallas sin el estándar de UI del proyecto aprobado, y las pantallas componen los patrones reutilizables del estándar en vez de reimplementarlos (guidelines, sección 4.6).
- Comandos estándar en todas las apps: `pnpm dev`, `build`, `test`, `lint`, `typecheck`.
- El modelo se elige por rol y fase (guidelines, sección 17): se entiende el pedido con un nivel alto, se implementa en piezas chicas con el nivel más liviano que alcance y se escala ante fallas o ambigüedad.
- Todo trabajo es un issue de Linear (guidelines, sección 18): se toma solo si está en **Listo**, cada commit lleva su ID, y al cerrar se comentan commits, resumen, nivel de modelo y tiempo. Los agentes no aprueban: mover a Listo, descartar y pasar a prod es humano.
- Un arreglo rápido pedido sin issue se anota en el issue semanal de ajustes rápidos de Linear a medida que se hace: una línea con qué cambió, el commit y el tiempo (guidelines, sección 18.3).
- El tiempo se registra **sobre la marcha, no solo al final**: cada vez que cerrás un avance (un commit, un paso del issue) o pasó más o menos una hora, dejá en el issue un comentario `⏱ Tiempo: 40m · sesión del AAAA-MM-DD · rol: <rol> · <qué se hizo en ese tramo>`, con el tiempo de ese tramo. Si la sesión se corta sin aviso, lo hecho ya queda registrado. Con esos comentarios se arma el reporte mensual de horas (guidelines, sección 18.3).
- Linear del proyecto: solo por el servidor MCP `linear` del `.mcp.json` del repo, nunca por el conector de Linear de claude.ai (admite un solo workspace y puede estar en el de otro proyecto). Antes de escribir, confirmá con `get_workspace` que es el workspace de `linear.workspace` en `infra.properties`; si no coincide, no escribas y avisá (guidelines, sección 18.3).
- La documentación pública (manuales, ayuda, API pública) va en Notion; la interna, en el repo (guidelines, sección 12.1). La spec OpenAPI del repo manda sobre lo que diga Notion.
- Los specs los escriben el PO (producto) y el Arquitecto (técnico) en nivel Máximo, cuando se piden, y se publican como documentos de Linear. Ningún issue pasa a Listo sin su spec aprobado.
- Si tu cambio cambia una definición de producto o de arquitectura, creá o actualizá el ADR en `playbook/adr/` **en ese mismo commit** (copiando `playbook/adr/0000-plantilla.md`). El ADR enlaza el spec o issue de Linear, y vos agregás el enlace al ADR en el spec. Un ADR aceptado no se reescribe: si la decisión cambia, va uno nuevo que lo reemplaza.
