# Code Review

**Ningún cambio llega a `main` sin la revisión de al menos un rol distinto al autor.** Como a `develop` se sube sin PR (guidelines, sección 8.1), la revisión se hace sobre el diff de los commits locales y el resultado queda en el issue. El autor no puede aprobar su propio cambio. Cuándo se revisa depende del riesgo del cambio (abajo). El PR `develop → main` se revisa entero antes de que la persona lo mergee.

## Cuándo se revisa: antes del push o agrupada

| El cambio | Cuándo se revisa |
|---|---|
| Código de la app (salvo los arreglos de la fila de abajo); migraciones y datos; auth, permisos, archivos y secretos; CI/CD, hooks, `wrangler.jsonc` e infraestructura; UI y todo lo que ve el usuario; documentos que definen reglas o instrucciones para agentes (`AGENTS.md`, `CLAUDE.md`, las guidelines, `playbook/team/`, `.claude/`, los ADR); tests que se borran, se saltean (`skip`) o se aflojan, y la configuración de los tests | **Antes del push**, con los revisores de la tabla de abajo |
| Docs que no definen reglas (README, guías de uso, comentarios, el changelog); tests nuevos o más estrictos, sin tocar el código de la app; arreglos de una o dos líneas sin cambio de comportamiento ni de lo que ve el usuario (un tipeo en un comentario, un nombre interno) | **Agrupada, antes del pase a prod**: el commit lleva al final la línea `Revisión: agrupada` |

Si un cambio toca algo de la primera fila, va antes del push aunque sea de una línea. Ante la duda, antes del push. Revisar cada cambio chico por separado frena el push más de lo que aporta; agruparlos mantiene la revisión de otro rol sin frenar.

**La revisión agrupada:** antes de `npm run release`, el autor lanza un subagente Code Reviewer, y los revisores de la tabla de abajo que correspondan, con todos los commits marcados desde el último tag: `git log -p --grep "Revisión: agrupada" <último tag>..HEAD` (sin tag todavía, toda la historia). El revisor verifica también que cada commit admitía ir agrupado: si no, es bloqueante. Lo bloqueante se arregla antes de abrir el PR, y el resultado queda en el PR `develop → main`.

## Revisores obligatorios según lo que toca el cambio

| El cambio toca... | Revisa |
|---|---|
| Cualquier código | **Code Reviewer** (siempre) |
| Migraciones, tablas, RLS | Dev de Datos (si no es el autor) + **Revisor de Seguridad** |
| Auth, permisos, archivos, secretos, endpoints públicos | **Revisor de Seguridad** |
| Estructura, nuevas piezas de infra, cambios a guidelines | **Arquitecto** |
| CI/CD, `wrangler.jsonc`, entornos | **DevOps** |
| UI | **Diseñador UX/UI** (visual, accesibilidad y apego al estándar de UI del proyecto) |
| Comportamiento visible para el usuario | **QA** verifica criterios de aceptación en dev |

## Cómo se corre la revisión

Cada revisor es un rol con su skill (`.claude/skills/<rol>/SKILL.md`). Para que la revisión sea de alguien distinto al autor y vaya rápido, el autor lanza **un subagente por revisor obligatorio**, en paralelo, con la herramienta Agent:

1. Arma el diff de lo que va a pushear: `git diff origin/develop...HEAD` (y el issue con su spec).
2. Lanza un subagente por cada revisor de la tabla de arriba: cada uno carga el SKILL.md de su rol, recibe el diff y el issue, y devuelve hallazgos `bloqueante` o `sugerencia`, o “aprobado”.
3. Corrige los bloqueantes, vuelve a pedir la revisión de lo que cambió y deja el resultado de cada revisor en el issue.

Si el agente no tiene subagentes, cada revisión se hace en una sesión aparte con el skill del revisor cargado. La persona puede pedir una revisión humana además de esta.

## Antes de pedir review (autor)

- Checks locales en verde antes de commitear, sin `--no-verify` (guidelines, sección 14.7).
- Commits que nombran su issue (`feat(api): … (ABC-123)`), en Conventional Commits: con ellos se calcula la versión.
- En el issue: qué cambia, por qué, cómo se probó, migraciones, docs, riesgos y cómo se vuelve atrás.
- Cambio chico y de un solo tema.

## Checklist del revisor

**Correctitud**
- [ ] Hace lo que dice la historia y cumple los criterios de aceptación.
- [ ] Casos borde y errores manejados.

**Guidelines**
- [ ] Respeta estructura de carpetas, nombres y capas (lógica en `core`, handlers finos, componentes sin fetch).
- [ ] En UI: sigue el estándar de UI del proyecto (`playbook/design/UI_STANDARD.md`, guidelines 4.6) y usa los patrones compuestos que existen en vez de reimplementarlos.
- [ ] Un router por recurso en `apps/api` (y Worker propio solo para crons, colas, webhooks o lo pesado), validación con zod, formato de error estándar.

**Seguridad**
- [ ] Rutas nuevas cubiertas por el control de sesión (patrón 5.6; sin sumarlas a la lista de rutas públicas salvo justificación); acceso a datos por `withUser` y conexión por el módulo compartido de la base (14.8), sin credenciales en el código.
- [ ] Tablas nuevas con RLS forzado y tests de aislamiento.
- [ ] Sin secretos ni datos personales en código, logs o Sentry.

**Tests y docs**
- [ ] Tests: caso feliz, input inválido, sin auth, recurso ajeno.
- [ ] Si toca un flujo crítico, trae o actualiza su e2e de Playwright (sección 10.1).
- [ ] OpenAPI, TSDoc, README/AGENTS.md y ADR actualizados.

**Operación**
- [ ] Migraciones compatibles hacia atrás.
- [ ] Sentry/logs con contexto; sin `console.log`.
- [ ] Plan de rollback claro.

## Resultado

- **Aprobado**: se puede pushear a `develop` cuando todos los revisores obligatorios aprobaron.
- **Cambios pedidos**: comentarios concretos, con referencia a la sección de las guidelines.
- Cada comentario se marca como `bloqueante` o `sugerencia`.
