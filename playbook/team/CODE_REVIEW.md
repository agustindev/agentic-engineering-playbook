# Code Review

**Ningún cambio se mergea sin la revisión de al menos un rol distinto al autor.** El autor no puede aprobar su propio PR.

## Revisores obligatorios según lo que toca el PR

| El PR toca... | Revisa |
|---|---|
| Cualquier código | **Code Reviewer** (siempre) |
| Migraciones, tablas, RLS | Dev de Datos (si no es el autor) + **Revisor de Seguridad** |
| Auth, permisos, archivos, secretos, endpoints públicos | **Revisor de Seguridad** |
| Estructura, nuevas piezas de infra, cambios a guidelines | **Arquitecto** |
| CI/CD, `wrangler.jsonc`, entornos | **DevOps** |
| UI | **Diseñador UX/UI** (visual y accesibilidad) |
| Comportamiento visible para el usuario | **QA** verifica criterios de aceptación en dev |

## Antes de pedir review (autor)

- Checks locales en verde antes de commitear, sin `--no-verify` (guidelines, sección 14.7).
- CI en verde (lint, typecheck, tests, docs).
- Plantilla de PR completa: qué cambia, por qué, cómo se probó, migraciones, docs, riesgos, rollback.
- PR chico y de un solo tema.

## Checklist del revisor

**Correctitud**
- [ ] Hace lo que dice la historia y cumple los criterios de aceptación.
- [ ] Casos borde y errores manejados.

**Guidelines**
- [ ] Respeta estructura de carpetas, nombres y capas (lógica en `core`, handlers finos, componentes sin fetch).
- [ ] Un router por recurso en `apps/api` (y Worker propio solo para crons, colas, webhooks o lo pesado), validación con zod, formato de error estándar.

**Seguridad**
- [ ] `requireAuth` en rutas nuevas; acceso a datos por `withUser`.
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

- **Aprobado**: se puede mergear cuando todos los revisores obligatorios aprobaron.
- **Cambios pedidos**: comentarios concretos, con referencia a la sección de las guidelines.
- Cada comentario se marca como `bloqueante` o `sugerencia`.
