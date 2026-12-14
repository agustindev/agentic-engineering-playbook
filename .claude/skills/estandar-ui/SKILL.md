---
name: estandar-ui
description: Estándar de UI del proyecto. Usar antes de diseñar o construir cualquier pantalla, al decidir si algo va en un modal, modal ancho de dos o tres columnas, modal con pasos, modal de ajustes, popover o página, al definir navegación, listados, formularios, confirmaciones o estados, y al arrancar la UI de un proyecto nuevo.
---

# Estándar de UI

Lo cargan el Diseñador UX/UI y el Dev Frontend. La guía completa está en `playbook/guidelines/UI_STANDARD.md` (sección 4.6 de las guidelines).

## Primero: ¿el proyecto tiene su estándar?

Abrí `playbook/design/UI_STANDARD.md`.

- **No existe o está en borrador:** no se construyen pantallas todavía. Avisá que falta y que es lo primero (issue "Estándar de UI", `rol:ux` y `rol:front`).
  - Si sos **UX/UI**: creálo desde la plantilla (sección 6 de la guía) y recorré con la persona la checklist de la sección 3, presentando las opciones de la sección 4 con su criterio y tu recomendación para este producto. No cierres decisiones de estética ni de navegación sin la persona.
  - Si sos **Front**: definí la arquitectura de componentes (sección 5 de la guía) y, cuando el estándar esté aprobado, armá los componentes base y los patrones compuestos que nombra, con sus stories, antes de la primera feature.
- **Existe y está aprobado:** seguílo. Es la fuente de verdad sobre cómo se ve, cómo se comporta y cómo se construye la UI.

## Al diseñar o construir una pantalla

1. Elegí la superficie con el árbol de decisión **del estándar del proyecto** (inline, tooltip, popover, menú, confirmación, modal, modal ancho, modal con pasos, modal de ajustes, página; drawer solo si el estándar lo admite).
2. Buscá en el catálogo de patrones compuestos y en Storybook lo que ya existe; usálo antes de armar nada.
3. Resolvé todos los estados: carga, primer uso, sin resultados, error, sin permisos.
4. Si el caso **no está cubierto** por el estándar: no lo inventes en la feature. UX/UI decide, se suma al estándar (sección "Registro de decisiones nuevas") en el mismo commit que lo usa, y si el armado se repite en dos features se extrae a patrón compuesto.
5. Antes del review, pasá la checklist de revisión del estándar.

## Qué no hacés

- No traés decisiones de otro proyecto como si fueran del playbook: la guía da opciones; el estándar de cada proyecto las elige.
- No reimplementás un patrón que ya existe, ni copiás uno para cambiarle un detalle: se extiende.
