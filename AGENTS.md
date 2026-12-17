# AGENTS.md

Leé esto antes de tocar el repo.

Este playbook es un manual para armar una plataforma completa (web, backend y, si el producto lo pide, app mobile y escritorio): define la infraestructura y lleva el proceso de desarrollo de punta a punta, del relevamiento del negocio al código en producción.

Si la persona dice **iniciar** (o `start`, `init`), o el proyecto es nuevo y te pidieron levantarlo desde cero, seguí `playbook/setup/GUIDED_SETUP.md`: la llevás de a un paso por vez, verificás cada uno y dejás registro en `SETUP_STATUS.md`, en la raíz del repo. Qué se hace en cada paso está en `playbook/setup/BOOTSTRAP_AGENT.md`. La versión para personas es `playbook/setup/GETTING_STARTED.md`. Regla: no se desarrolla sin relevamiento del negocio y arquitectura acordada (pasos 1 y 2 de la guía). Para probar el playbook sin eso existe el modo rápido (sección 1 de `GUIDED_SETUP.md`), que no deja un proyecto listo para desarrollar. Conversá en el idioma de la persona, aunque los documentos estén en español.

## Fuente de verdad

1. `playbook/guidelines/ENGINEERING_GUIDELINES.md` → cómo se construye (genérico, no se cambia sin un ADR aprobado).
2. `playbook/architecture/` → cómo está compuesto este producto.
3. `playbook/business/` → qué hace el producto y por qué (lo estable).
4. Specs de cada feature → documentos de Linear vinculados al project o issue (guidelines, sección 18.7).
5. `playbook/adr/` → decisiones tomadas, de producto y de arquitectura (guidelines, sección 12.2). Quedan siempre en el repo, aunque el spec esté en Linear.

Si algo no está en estos documentos, se propone y se espera aprobación. No se inventan piezas de infraestructura.

## Equipo y skills

Todo trabajo lo hace un rol. Cada rol es un skill de Claude Code (`.claude/skills/<rol>/SKILL.md`) que se carga en la sesión. **Por defecto trabaja un solo agente que cambia de skill según la fase** (spec, UX/UI, datos, back, front) y deja escrita la entrega de cada una. Los cambios chicos y medianos los hace el agente principal, sin subagentes, y sin extras que nadie pidió. Los agentes separados se usan solo para trabajo grande e independiente que puede ir en paralelo, con un encargo acotado y coordinados por el agente principal (`playbook/team/TEAM.md`, “Un agente por defecto, varios solo en paralelo”). La revisión (code review, seguridad, QA) se hace con subagentes (herramienta Agent) que cargan el skill de su revisor y reciben el diff (`playbook/team/CODE_REVIEW.md`). Ver `playbook/team/TEAM.md`.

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

Skill transversal: `.claude/skills/estandar-ui`, que cargan UX/UI y Frontend antes de cualquier pantalla. Si el proyecto todavía no tiene `playbook/design/UI_STANDARD.md` aprobado, definirlo es lo primero (guidelines, sección 4.6). Cuándo se reparte el trabajo entre agentes y cómo se coordina: `playbook/team/TEAM.md`.

## Reglas de oro

- **Código en inglés** (guidelines 14.4): identificadores, comentarios, nombres de los tests, URLs de la API, tablas, columnas, valores guardados y herramientas (MCP, CLI). Lo que lee la persona (pantallas, errores, mails, URLs visibles, documentación) va en el idioma del producto. Se guarda el valor en inglés y su etiqueta va aparte.
- Nada se sube a `develop` sin: tests, documentación actualizada y checks locales en verde. Todo cambio tiene **code review de un rol distinto al autor, una sola vez y todo junto antes del pase a prod**: todo lo que entró desde el último tag. En dev no hay revisión por cambio; una **migración nueva** se prueba con los tests de base antes del push (una vez subida no se edita y se aplica en dev enseguida). Detalle en `playbook/team/CODE_REVIEW.md`. Nada se mergea a `main` sin CI en verde (y `e2e`, si el proyecto tiene e2e).
- Nunca commitees sin checks en verde en tu máquina: hacé el cambio, corré lint y typecheck de lo afectado (`npx turbo run lint typecheck --filter=...[origin/develop]`; con pnpm, lo mismo con `pnpm`: lo decide el lockfile) y los tests de lo que tocaste (`npm test -w @<scope>/<app>` o `npx vitest run <archivo>`; con una migración nueva, también los de base, con `TEST_DATABASE_URL`: sin ella se saltean), y recién si pasan commiteá en `develop` y pusheá. La suite completa, con base, la corre el CI en cada push con el caché de turbo (guidelines, sección 8.5): no se corre en local ni se espera al CI o al deploy de dev con la sesión frenada; se mira al final y, si el CI falla, se arregla enseguida, antes de seguir con otra cosa. No se abren PRs a `develop`: el único PR es `develop → main` (guidelines, sección 8.1). Nunca uses `--no-verify` ni `HUSKY=0`: si un hook falla, arreglá la causa. Los hooks de `.husky/` y de `.claude/settings.json` lo controlan (guidelines, sección 14.7), y después CI vuelve a correr todo.
- Nunca se despliega a prod a mano: prod solo por merge del PR `develop → main`, que se abre con `npm run release` cuando la persona lo pide y lo mergea ella (merge commit). Dev se despliega solo con cada push a `develop`.
- Nunca secretos en el código, logs ni respuestas.
- No se construyen pantallas sin el estándar de UI del proyecto aprobado, y las pantallas componen los patrones reutilizables del estándar en vez de reimplementarlos (guidelines, sección 4.6).
- Todo listado sigue un solo patrón (guidelines, secciones 3.1 y 4.7): cursor opaco con `limit` y `search`, resumen en la lista y entidad completa en `GET /:id`, `useInfiniteList` con scroll infinito y “Cargar más”, y selectores con buscador, nunca `<select>` nativo.
- Scripts estándar en todas las apps: `dev`, `build`, `deploy`, `upload:preview`, `test`, `lint`, `typecheck` (`npm run <script>`, desde la raíz con turbo o con `-w @<scope>/<app>`).
- El modelo se elige por rol y fase (guidelines, sección 17): se entiende el pedido con un nivel alto, se implementa en piezas chicas con el nivel más liviano que alcance y se escala ante fallas o ambigüedad.
- Todo trabajo es un issue de Linear (guidelines, sección 18): se toma solo si está en **Listo**, cada commit lleva su ID, y al cerrar se comentan commits, resumen y nivel de modelo (y tiempo, si el proyecto lo registra). Vos movés a En revisión y En QA con el MCP; **Hecho** lo pone la integración de GitHub al mergear el PR `develop → main`, cuando el cambio llega a prod (guidelines, sección 18.2). Los agentes no aprueban: mover a Listo, aceptar, descartar y pasar a prod es humano.
- Un arreglo rápido pedido sin issue se anota en el issue semanal de ajustes rápidos de Linear a medida que se hace: una línea con qué cambió y el commit (y el tiempo, si se registra; guidelines, sección 18.3).
- Registro de tiempo (recomendado; obligatorio si el proyecto factura o reporta horas): **sobre la marcha, no solo al final**: cada vez que cerrás un avance (un commit, un paso del issue) o pasó más o menos una hora, dejá en el issue un comentario que **empiece** con `⏱ Tiempo: 40m · 14:10–14:50 · presencia: 12m · sesión del AAAA-MM-DD · sesión: <nombre corto> · rol: <rol> · <qué se hizo en ese tramo>`. El horario es el de inicio y fin del tramo, tomado del reloj (el inicio es el ⏱ anterior de esa sesión o el mensaje que pidió el trabajo), no estimado, y sin tiempos muertos (máquina suspendida, esperas sin trabajo): si los hubo, van varios horarios. La **presencia** es el tiempo de la persona en ese tramo y sale de `npm run hours -- --span 14:10-14:50`. La sesión es un nombre corto y fijo, el mismo en todos sus ⏱; con varias sesiones en paralelo, cada una registra su propio tramo, y un tramo va en un solo issue. El reporte da tres cifras: la **presencia** (el tiempo de la persona), el **neto** (la unión de los horarios: lo que se pisa cuenta una vez) y el **bruto** (la suma del trabajo de cada sesión); vive en el documento **Reporte de horas** de Linear y se actualiza reemplazando su contenido con la salida de `npm run hours -- --md`. Si la sesión se corta sin aviso, lo hecho ya queda registrado. El detalle está en `HOURS.md` (guidelines, sección 18.3).
- Linear del proyecto: solo por el servidor MCP `linear` del `.mcp.json` del repo, nunca por el conector de Linear de claude.ai (admite un solo workspace y puede estar en el de otro proyecto). Antes de escribir, confirmá con `get_workspace` que es el workspace de `linear.workspace` en `infra.properties`; si no coincide, no escribas y avisá (guidelines, sección 18.3).
- La documentación interna vive en el repo. La pública (manuales, ayuda, API pública), si el producto la tiene, va recomendada en Notion (guidelines, sección 12.1). La spec OpenAPI del repo manda sobre lo que diga Notion.
- Los specs los escriben el PO (producto) y el Arquitecto (técnico) en nivel Máximo, cuando se piden, y se publican como documentos de Linear. Ningún issue pasa a Listo sin su spec aprobado.
- Si tu cambio cambia una definición de producto o de arquitectura, creá o actualizá el ADR en `playbook/adr/` **en ese mismo commit** (copiando `playbook/adr/0000-template.md`). El ADR enlaza el spec o issue de Linear, y vos agregás el enlace al ADR en el spec. Un ADR aceptado no se reescribe: si la decisión cambia, va uno nuevo que lo reemplaza.

## Con otro agente (Codex, Cursor u otro)

El playbook está pensado para Claude Code, pero se puede usar con otro agente.

- **Funciona igual:** este `AGENTS.md`, las guidelines y todos los documentos de `playbook/`. Los hooks de git (`.husky/`) siguen frenando commits con checks rotos y commits o pushes a `main`, sea cual sea el agente.
- **Se pierde:** los hooks de `.claude/` (el bloqueo de `--no-verify`, los checks antes de terminar, `permissions.deny`), la carga automática de skills y el skill `iniciar`.
- **Cómo suplirlo:** para tomar un rol, leé a mano su `.claude/skills/<rol>/SKILL.md` y seguilo. Para el arranque, la persona pega el mensaje de “Con otro agente” de `playbook/setup/BOOTSTRAP_AGENT.md` y vos seguís `playbook/setup/GUIDED_SETUP.md`. Las reglas que ponían los hooks de `.claude/` las cumplís vos: nunca `--no-verify`, nunca push a `main`, checks en verde antes de terminar.
