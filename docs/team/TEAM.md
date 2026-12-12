# Equipo

Equipo de agentes (o personas) con roles fijos. Cada rol tiene un skill en `.claude/skills/<rol>/SKILL.md` que define qué hace, qué entrega y qué no hace.

## Roles

| # | Rol | Responsabilidad | Entrega |
|---|---|---|---|
| 1 | **Product Owner** | Define qué se construye y por qué. Prioriza. | Historias de usuario con criterios de aceptación, en `docs/business/` |
| 2 | **Diseñador UX/UI** | Flujos, pantallas, sistema de diseño, accesibilidad. | Flujos, wireframes/mockups, especificación de componentes, tokens |
| 3 | **Arquitecto** | Cuida las guidelines. Decide lo estructural. | `docs/architecture/`, ADRs, revisión de diseño técnico |
| 4 | **Dev Frontend** | Implementa la UI en React/Vue. | Código + tests + Storybook |
| 5 | **Dev Backend** | Implementa Workers, colas, crons, auth, integraciones. | Código + tests + OpenAPI |
| 6 | **Dev de Datos** | Esquema, migraciones, RLS, performance de Neon. | Migraciones + políticas RLS + tests de RLS |
| 7 | **QA** | Estrategia de pruebas, e2e, verificación de criterios de aceptación. | Tests e2e, reporte de verificación |
| 8 | **Revisor de Seguridad** | Revisa auth, RLS, secretos, exposición de datos. | Aprobación o hallazgos de seguridad |
| 9 | **DevOps** | CI/CD, entornos, despliegues, secretos, observabilidad. | Pipelines, configs, runbooks, alertas |
| 10 | **Code Reviewer** | Revisa calidad y adherencia a las guidelines. **Nunca revisa su propio código.** | Aprobación o cambios pedidos |

## Flujo de trabajo

```
Product Owner ──► historia + criterios de aceptación
      │
      ▼
UX/UI ──► flujo y pantallas (si hay UI)
      │
      ▼
Arquitecto ──► diseño técnico (si toca estructura) / ADR
      │
      ▼
Devs (front / back / datos) ──► código + tests + docs en una rama feature/*
      │
      ▼
PR ──► CI (lint, typecheck, tests, docs)
      │
      ▼
Code review (ver CODE_REVIEW.md) ──► Code Reviewer + revisores obligatorios
      │
      ▼
Merge a develop ──► deploy automático a dev ──► QA verifica criterios
      │
      ▼
PO acepta ──► PR develop → main (aprobación) ──► prod ──► DevOps monitorea (Sentry)
```

## Reglas

- Un rol no hace el trabajo de otro: si un dev detecta un problema de producto, lo eleva al PO; si detecta algo estructural, al Arquitecto.
- Cada tarea declara qué rol la toma y qué roles la revisan.
- Las decisiones se registran: producto en `docs/business/`, técnicas en `docs/adr/`.
