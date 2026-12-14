# Roadmap

Lo que falta, ordenado por tema. Cada ítem dice por qué importa. Si querés tomar uno, comentalo en un issue (o abrí uno de [mejora](https://github.com/beaglecoder/agentic-engineering-playbook/issues/new/choose)) para que no lo tomen dos personas a la vez, y seguí [`CONTRIBUTING.md`](CONTRIBUTING.md).

Los ítems que vienen de un proyecto real (algo que se probó y falló, o que se confirmó en pantalla) valen doble.

## 1. Confirmar lo marcado “(verificar)”

En el playbook hay puntos marcados **(verificar)**: cosas que no se pudieron confirmar en la documentación del proveedor. Mientras sigan así, el agente tiene que frenar y preguntar en esos pasos. Confirmar cada uno hace el arranque más rápido y más confiable. Se buscan con:

```bash
grep -rn "(verificar)" --include=*.md .
```

Agrupados por tema, con ejemplos (la lista completa sale del comando):

| Tema | Qué falta confirmar (ejemplos) | Dónde |
|---|---|---|
| **API de Workers Builds** | Formato exacto del cuerpo de `POST /builds/workers`, de los IDs y de `path_includes`; nombres de los permisos de Hyperdrive y Queues en el formulario del token | [`CLOUDFLARE_AUTOMATION.md`](playbook/setup/CLOUDFLARE_AUTOMATION.md) |
| **Workers y Wrangler** | Si Workers Builds respeta el `name` de un archivo pasado con `-c`; si `keep_vars` conserva las variables del panel | [`MONOREPO_CLOUDFLARE.md`](playbook/setup/MONOREPO_CLOUDFLARE.md) |
| **CLI de Neon** | Nombre del paquete, flags de `projects create`, `branches` y `connection-string --pooled` | [`WRANGLER_AND_NEON.md`](playbook/setup/WRANGLER_AND_NEON.md), sección 2 |
| **Neon: base y Auth** | Lo no probado del ejemplo de base; pasar de Neon Auth a Better Auth propio; cómo se mide el tamaño de un snapshot; dev en una organización aparte en Free | [`DATABASE.md`](playbook/setup/DATABASE.md), [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md) (3.9), [`COSTS.md`](playbook/architecture/COSTS.md) |
| **Linear** | Si el MCP crea vistas de workspace; si una regla de commits mueve el issue en la rama por defecto; si los archivados cuentan para el límite de 250 issues; permisos mínimos de la clave de API; el nombre de la app de GitHub; si las integraciones entran a Triage; cómo aplica la conexión GitHub ↔ Linear a cuentas personales | [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md), [`GETTING_STARTED.md`](playbook/setup/GETTING_STARTED.md), [`CI_CD.md`](playbook/setup/CI_CD.md), guidelines (18) |
| **Sentry** | Si la API o el MCP crean la alerta con acción Linear; si Seer requiere plan pago | [`BOOTSTRAP_AGENT.md`](playbook/setup/BOOTSTRAP_AGENT.md), guidelines (18.4) |
| **Seguridad perimetral** | Límites del plan gratis de WAF y de rate limiting en el borde | guidelines (6.1) |
| **Costos** | Precio del dominio según la extensión; cupo mensual de builds de Workers Builds; precio de GitHub Team; límites de Cron Triggers por plan | [`COSTS.md`](playbook/architecture/COSTS.md) |
| **Proveedores y Notion** | Usar OpenRouter detrás de AI Gateway; cómo se transfiere la propiedad de un workspace de Notion | [`PROVIDERS.md`](playbook/architecture/PROVIDERS.md), guidelines (12.1) |

**Cómo tomarlo:** elegí un tema, confirmalo en la documentación oficial o, mejor, en un proyecto real, sacá la marca y contá en el PR cómo lo confirmaste.

## 2. Pendientes a confirmar de las guidelines

Vienen de la sección 19 de [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md). Algunos son decisiones del playbook; otros, decisiones que cada proyecto tiene que tomar y que el playbook podría guiar mejor.

| Pendiente | Por qué importa |
|---|---|
| Límites exactos de Cron Triggers por plan | Define cuándo un proyecto con muchos crons pasa a Workers Paid. |
| Plan y costos de Neon a la escala esperada | Neon es el costo que más crece con los usuarios; la tabla de `COSTS.md` es una proyección. |
| React o Vue como default | Hoy se elige por proyecto; un default haría el starter y los skills más precisos. |
| Límites de minutos de GitHub Actions y de builds de Cloudflare por plan | Un CI pesado puede dejar de ser gratis sin aviso. |
| Monorepo o repos separados, y patrón de CI/CD, por proyecto | El playbook asume monorepo; falta guía para el caso de repos separados. |
| Idioma del código (inglés o español) por proyecto | Afecta nombres, mensajes de commit y documentación interna. |
| Proveedor y modelos de IA por proyecto, con presupuesto y cuotas | La IA del producto puede ser el costo más alto de todos. |
| Plan de Sentry según eventos y replays; objetivos de crash-free | Sin objetivo, las alertas no dicen cuándo algo está mal. |
| Plan de Linear cuando el límite de issues de Free no alcance | Si cada pieza es un issue, 250 se llenan rápido. |
| Plan de Notion y dominio propio para la documentación pública | Define el costo y la URL de la ayuda pública. |

## 3. Ideas

| Idea | Por qué importa |
|---|---|
| **Modo sin Linear**, con GitHub Issues y Projects | Linear es hoy obligatorio en el arranque completo. Con GitHub Issues, quien ya vive en GitHub arranca con una cuenta menos. Hay que mapear estados, labels, specs, aprobaciones y registro de tiempo. |
| **Más soporte para otros agentes** (Codex, Cursor y otros) | Los skills y hooks de `.claude/` son de Claude Code. Llevar los roles y el bloqueo de `--no-verify` a otros agentes abre el playbook a más gente. |
| **README y documentos completos en inglés** | Hoy la portada ([`README.md`](README.md)) está en inglés y el resto, en español. El agente habla en tu idioma, pero quien lee los documentos para decidir si lo usa necesita entenderlos. |
| **Mobile y escritorio en detalle** | Las plantillas de arquitectura los nombran, pero el detalle técnico es para web. Falta stack, CI/CD y publicación en tiendas. |
| **Proyecto de ejemplo público y desplegado** | Ver un producto real hecho con el playbook (repo, Linear de ejemplo, dev y prod andando) convence más que cualquier README. |
| **El starter con el patrón de listados** | Las guidelines fijan el patrón desde la v42 (secciones 3.1 y 4.7), pero el starter todavía usa el id crudo como cursor, repite la lógica de `limit + 1` y tiene un `<select>` nativo en tareas. Alinearlo (`database/src/pagination.ts`, `useInfiniteList`, `Combobox`) deja el patrón listo para copiar. |
| **Video o GIF de una sesión de “iniciar”** | Muestra en un minuto cómo trabaja el agente: un paso por vez, qué hace él y qué hacés vos. |

## Cómo sumar un ítem

Si encontrás algo que falta, abrí un [issue de mejora](https://github.com/beaglecoder/agentic-engineering-playbook/issues/new/choose) con el problema y, si podés, la propuesta. Si viene de un proyecto real, contalo: es la mejor señal de que hace falta.
