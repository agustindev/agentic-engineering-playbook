# Code Review

**Ningún cambio llega a `main` sin la revisión de al menos un rol distinto al autor.** Como a `develop` se sube sin PR (guidelines, sección 8.1), la revisión se hace sobre el diff de los commits y el resultado queda en el issue. El autor no puede aprobar su propio cambio. En dev se revisa después del push, salvo lo que no se puede deshacer (abajo). Antes del pase a prod se revisa todo junto, y el PR `develop → main` se revisa entero antes de que la persona lo mergee.

## Cuándo se revisa: después del push a dev, todo junto antes de prod

Dev es para probar rápido: lo que frena el push es lo que no se puede deshacer, no la revisión.

| El cambio | Cuándo se revisa |
|---|---|
| **Migraciones nuevas** (`database/migrations`): una vez subidas no se editan y `migrate.yml` las aplica en dev enseguida | **Antes del push:** Dev de Datos y Revisor de Seguridad, con los tests de base corridos en local (`TEST_DATABASE_URL=… npm test -w @<scope>/api`) |
| Todo lo demás: código, UI, auth y permisos, CI, documentos y tests | **Después del push:** un solo subagente revisor en segundo plano, con los roles de la tabla de abajo que correspondan. Lo bloqueante se arregla en el commit siguiente, antes de seguir con otra cosa |

**Antes del pase a prod, siempre:** antes de `npm run release`, los revisores que correspondan revisan juntos todo lo que entró desde el último tag (`git log -p <último tag>..HEAD`; sin tag todavía, toda la historia). Lo bloqueante se arregla antes de abrir el PR `develop → main`, y el resultado queda en el PR. Prod no pierde ningún control: `release-checks` corre todo de cero, las migraciones de prod las aplica el CI y `release` verifica prod.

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

Cada revisor es un rol con su skill (`.claude/skills/<rol>/SKILL.md`). Para que la revisión sea de alguien distinto al autor y no frene, el autor lanza **un subagente revisor** con la herramienta Agent, en segundo plano, y sigue trabajando:

1. Arma el diff de lo que pusheó: `git diff <commit anterior al push>..HEAD` (y el issue con su spec).
2. El subagente carga el SKILL.md de cada rol de la tabla de arriba que corresponda (siempre Code Reviewer; Seguridad si toca auth, permisos o datos; y así) y devuelve hallazgos `bloqueante` o `sugerencia`, o “aprobado”. En las migraciones nuevas y en el pase a prod, un subagente por revisor, en paralelo.
3. El autor arregla los bloqueantes en el commit siguiente y deja el resultado en el issue.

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
- [ ] Listados con el patrón de las guidelines (3.1 y 4.7): cursor opaco y helper compartido, resumen en la lista y detalle por `GET /:id`, `useInfiniteList`, y selectores con buscador, sin `<select>` nativo.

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

- **Aprobado**: en dev, el issue pasa a En QA; en una migración nueva, recién ahí se pushea; en el pase a prod, recién ahí se abre el PR `develop → main`.
- **Cambios pedidos**: comentarios concretos, con referencia a la sección de las guidelines.
- Cada comentario se marca como `bloqueante` o `sugerencia`.
