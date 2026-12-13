# Equipo

Equipo de agentes (o personas) con roles fijos. El caso ideal es la empresa de una persona: una sola persona decide y aprueba (mueve a Listo, descarta, pasa a prod) y los agentes cubren todos los roles. Con más personas el proceso no cambia: cada una trabaja con sus agentes y la regla de que nadie revisa lo propio se cumple entre roles, no entre personas. Cada rol es un skill de Claude Code en `.claude/skills/<rol>/SKILL.md`, que define qué hace, qué entrega y qué no hace. Un rol se toma cargando su skill en la sesión; la misma sesión cambia de rol cargando otro. Las revisiones que pueden ir en paralelo (code review, seguridad, QA) se hacen con subagentes (herramienta Agent), cada uno con el skill de su revisor ([`CODE_REVIEW.md`](CODE_REVIEW.md)). Con otro agente que no carga skills, el SKILL.md se lee a mano (`AGENTS.md`, “Con otro agente”).

## Roles

| # | Rol | Responsabilidad | Entrega |
|---|---|---|---|
| 1 | **Product Owner** | Define qué se construye y por qué. Prioriza. | Spec de producto en Linear e historias con criterios de aceptación |
| 2 | **Diseñador UX/UI** | Flujos, pantallas, sistema de diseño, accesibilidad. | Flujos, wireframes/mockups, especificación de componentes, tokens |
| 3 | **Arquitecto** | Cuida las guidelines. Decide lo estructural. | Spec técnico en Linear, `playbook/architecture/`, ADRs |
| 4 | **Dev Frontend** | Implementa la UI en React/Vue. | Código + tests + Storybook |
| 5 | **Dev Backend** | Implementa Workers, colas, crons, auth, integraciones. | Código + tests + OpenAPI |
| 6 | **Dev de Datos** | Esquema, migraciones, RLS, performance de Neon. | Migraciones + políticas RLS + tests de RLS |
| 7 | **QA** | Estrategia de pruebas, e2e, verificación de criterios de aceptación. | Tests e2e, reporte de verificación |
| 8 | **Revisor de Seguridad** | Revisa auth, RLS, secretos, exposición de datos. | Aprobación o hallazgos de seguridad |
| 9 | **DevOps** | CI/CD, entornos, despliegues, secretos, observabilidad. | Pipelines, configs, runbooks, alertas |
| 10 | **Code Reviewer** | Revisa calidad y adherencia a las guidelines. **Nunca revisa su propio código.** | Aprobación o cambios pedidos |

## Flujo de trabajo

Todo el flujo vive en Linear (sección 18 de las guidelines): cada paso es un cambio de estado de un issue. Entre corchetes, el estado.

```
Idea / bug de Sentry ──► [Triage] ──► PO acepta mirarlo [Idea]
      │
      ▼
Product Owner ──► spec de producto en Linear + historias [En refinamiento]
      │
      ▼
UX/UI ──► estándar de UI del proyecto (una vez, antes de la primera pantalla) ──► flujo y pantallas (si hay UI)
      │
      ▼
Arquitecto ──► spec técnico en Linear (si toca estructura) / ADR
      │
      ▼
Aprobación humana del spec ──► [Listo]
      │
      ▼
Devs (front / back / datos) ──► código + tests + docs en commits locales sobre develop, con su ID [En curso]
      │
      ▼
Checks locales (hooks) + code review del diff (ver CODE_REVIEW.md) ──► Code Reviewer + revisores obligatorios [En revisión]
      │
      ▼
Push a develop ──► CI + deploy automático a dev ──► QA verifica criterios [En QA]
      │
      ▼
PO acepta en dev (comentario de aceptación; sigue En QA)
      │
      ▼
npm run release ──► PR develop → main (la persona mergea) ──► prod vX.Y.Z [Hecho] ──► DevOps monitorea (Sentry → Linear)
```

## Reglas

- Un rol no hace el trabajo de otro: si un dev detecta un problema de producto, lo eleva al PO; si detecta algo estructural, al Arquitecto.
- Cada tarea es un issue de Linear con el label `rol:*` del rol que la toma, y declara qué roles la revisan.
- Un agente solo toma issues en **Listo**; al terminar deja el comentario de cierre (commits, resumen, nivel de modelo y, si el proyecto lo registra, tiempo). **Hecho** quiere decir en prod: lo pone la integración de GitHub con Linear al mergear el PR `develop → main` (sección 18.2 de las guidelines). Las puertas de aprobación humana están en la sección 18.6 de las guidelines.
- Los specs los escriben los agentes (PO y Arquitecto) como documentos de Linear cuando se les pide; la persona los revisa y los aprueba (sección 18.7 de las guidelines).
- Las decisiones se registran: specs en Linear, lo estable del producto en `playbook/business/`, decisiones de producto y de arquitectura en `playbook/adr/`, siempre en el repo y en el mismo commit que las aplica.
- La documentación interna vive en el repo. La pública, si el producto la tiene, va recomendada en Notion (sección 12.1 de las guidelines): el PO es dueño de los manuales, el Dev Backend de la API pública y DevOps del workspace. El PO no acepta un cambio visible para el usuario sin su página preparada; se publica cuando llega a prod.
- Cada rol usa el modelo que le corresponde según la fase (ver sección 17 de las guidelines): nivel alto para definir, niveles más livianos para implementar piezas chicas.
- Antes de la primera pantalla del proyecto, UX/UI y Front dejan definido el estándar de UI (`playbook/design/ESTANDAR_UI.md`) y armados sus componentes reutilizables (sección 4.6 de las guidelines). Ningún rol lo trae resuelto de otro proyecto: se decide en cada uno.

## ¿Un agente por rol o uno que cambia de skill?

Los dos sirven; se elige según el tamaño del trabajo. Lo que no cambia: **quien revisa nunca es la misma sesión que hizo el trabajo**.

| Trabajo | Cómo | Por qué |
|---|---|---|
| Grande o nuevo: el estándar de UI, una feature con pantallas nuevas, un flujo, algo que toca estructura | **Agentes separados**, uno por rol y cada uno con su skill (por ejemplo, subagentes o sesiones distintas): UX/UI diseña y entrega `playbook/design/<feature>.md`, Front implementa desde ese documento, y UX/UI y el Code Reviewer revisan | Cada uno trabaja con el contexto de su rol sin mezclar criterios, la entrega entre roles queda escrita, y la revisión es de verdad cruzada |
| Chico y ya cubierto por el estándar: una variante, un ajuste de una pantalla, un estado que faltaba | **Un solo agente que cambia de skill**: carga `ux-ui-designer` + `estandar-ui` para decidir, deja la decisión escrita, y carga `frontend-dev` para implementar | Separar sesiones cuesta más que el cambio; la decisión ya está tomada en el estándar |
| Cualquier tamaño, al revisar | Siempre **otra sesión** con el skill del revisor (Code Reviewer, UX/UI, Seguridad) | Una sesión no revisa con objetividad lo que acaba de producir |

Señales para pasar de un agente a varios: el cambio necesita decidir algo que el estándar no cubre, toca más de una feature, o el agente lleva dos intentos fallidos con el mismo enfoque.
