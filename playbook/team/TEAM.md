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
Checks locales (lint, typecheck y tests de lo tocado; una migración nueva, además, tests de base y revisión de Datos y Seguridad)
      │
      ▼
Push a develop ──► CI + deploy automático a dev; revisor en segundo plano (ver CODE_REVIEW.md) [En revisión]
      │
      ▼
Sin bloqueantes (o arreglados en el commit siguiente) ──► QA verifica criterios en dev [En QA]
      │
      ▼
PO acepta en dev (comentario de aceptación; sigue En QA)
      │
      ▼
Revisión de todo lo que entró desde el último tag ──► npm run release ──► PR develop → main (la persona mergea) ──► prod vX.Y.Z [Hecho] ──► DevOps monitorea (Sentry → Linear)
```

## Reglas

- Un rol no hace el trabajo de otro: si un dev detecta un problema de producto, lo eleva al PO; si detecta algo estructural, al Arquitecto.
- Cada tarea es un issue de Linear con el label `rol:*` del rol que la toma, y declara qué roles la revisan.
- Un agente solo toma issues en **Listo**; al terminar deja el comentario de cierre (commits, resumen, nivel de modelo y, si el proyecto lo registra, tiempo). **Hecho** quiere decir en prod: lo pone la integración de GitHub con Linear al mergear el PR `develop → main` (sección 18.2 de las guidelines). Las puertas de aprobación humana están en la sección 18.6 de las guidelines.
- Los specs los escriben los agentes (PO y Arquitecto) como documentos de Linear cuando se les pide; la persona los revisa y los aprueba (sección 18.7 de las guidelines).
- Las decisiones se registran: specs en Linear, lo estable del producto en `playbook/business/`, decisiones de producto y de arquitectura en `playbook/adr/`, siempre en el repo y en el mismo commit que las aplica.
- La documentación interna vive en el repo. La pública, si el producto la tiene, va recomendada en Notion (sección 12.1 de las guidelines): el PO es dueño de los manuales, el Dev Backend de la API pública y DevOps del workspace. El PO no acepta un cambio visible para el usuario sin su página preparada; se publica cuando llega a prod.
- Cada rol usa el modelo que le corresponde según la fase (ver sección 17 de las guidelines): nivel alto para definir, niveles más livianos para implementar piezas chicas.
- Antes de la primera pantalla del proyecto, UX/UI y Front dejan definido el estándar de UI (`playbook/design/UI_STANDARD.md`) y armados sus componentes reutilizables (sección 4.6 de las guidelines). Ningún rol lo trae resuelto de otro proyecto: se decide en cada uno.

## Un agente por defecto, varios solo en paralelo

**Por defecto trabaja un solo agente que cambia de skill según la fase.** La misma sesión toma el issue y recorre los roles en orden: carga `product-owner` o `architect` para el spec, `ux-ui-designer` (con `estandar-ui`) para las pantallas, `data-dev` para el esquema, `backend-dev` para la API y `frontend-dev` para la UI. Al cambiar de rol carga el skill nuevo y deja escrita la entrega de la fase que cierra: el spec en Linear, el diseño en `playbook/design/<feature>.md`, el contrato en el OpenAPI, la decisión en un ADR. La fase siguiente trabaja sobre esa entrega escrita, no sobre lo que el agente recuerda.

**Se usan agentes separados solo cuando hay trabajo que puede ir en paralelo.** Son tres casos:

| Caso | Qué se reparte | Condición |
|---|---|---|
| **Revisión** (siempre) | Después del push, un subagente revisor en segundo plano con los roles que correspondan; en una migración nueva y antes del pase a prod, un subagente por revisor ([`CODE_REVIEW.md`](CODE_REVIEW.md)) | Ninguna: la revisión siempre es de otro agente, porque nadie revisa lo que acaba de hacer |
| **Piezas independientes de un mismo trabajo** | Por ejemplo, backend y frontend de una feature, o dos módulos que no se tocan | El contrato entre las piezas ya está escrito y aprobado antes de repartir (OpenAPI, esquema, diseño) y cada pieza tiene sus propios archivos |
| **Investigación que no bloquea** | Relevar documentación, un inventario del repo, comparar opciones | El resultado es un informe; no cambia código |

**Cómo coordina el playbook cuando se reparte.** El agente principal es el coordinador y sigue siendo el responsable del issue:

1. **Prepara antes de repartir.** Termina la fase de definición (spec, contrato, diseño) con un solo agente. Si el contrato no está cerrado, no se reparte.
2. **Escribe un encargo por subagente.** Cada encargo dice el rol y el skill que carga, el issue y el spec, qué archivos o carpetas puede tocar y cuáles no, qué tiene que devolver y cómo se verifica.
3. **Lanza los subagentes juntos y espera.** No hace él mismo el trabajo que delegó, ni le pide a un subagente lo que depende de otro.
4. **Los subagentes no cierran nada.** No commitean, no pushean ni mueven estados en Linear: devuelven el cambio y un resumen.
5. **Integra y verifica.** Junta los cambios, corre lint, typecheck y los tests de lo que se tocó, pushea y lanza la revisión en segundo plano.
6. **Registra.** El comentario de cierre y el tiempo en Linear los deja el coordinador, con lo que hizo cada subagente.

Pocos a la vez: dos a cuatro subagentes alcanzan. Cada uno cuesta contexto y tokens, y más agentes no hacen mejor un trabajo que no es independiente.

**Los cambios chicos y medianos los hace el agente principal, sin subagentes.** Cada subagente cuesta minutos de arranque, contexto y la integración de lo que devuelve: para un cambio chico o mediano eso tarda más que hacerlo. Los subagentes en paralelo quedan para trabajo de verdad grande e independiente, con un encargo acotado: no corren la suite completa ni escriben documentación que nadie pidió.

**Sin extras por defecto.** Si el pedido es simple, se hace lo pedido: nada de virtualización, guías ni tests exhaustivos que nadie pidió. Lo que falte se propone en una línea al cerrar.

**Cuándo no se reparte:** las piezas dependen una de otra en secuencia, el contrato todavía se está decidiendo, o el trabajo es chico o mediano. Si el agente lleva dos intentos fallidos con el mismo enfoque, la respuesta no es sumar agentes: se vuelve a la fase de definición (UX/UI o Arquitecto dejan escrita la decisión) y se sube el nivel del modelo (sección 17 de las guidelines).
