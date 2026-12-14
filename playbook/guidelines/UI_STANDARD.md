# Estándar de UI de cada proyecto: qué hay que definir antes de construir pantallas

> El playbook **no trae** una estética ni un sistema de diseño cerrado: eso se elige en cada proyecto. Lo que sí trae es **la lista de lo que hay que decidir**, con opciones y criterios, para que ningún proyecto arranque a construir pantallas sin su estándar y cada desarrollador no termine resolviendo lo mismo diez veces de diez formas distintas.
>
> Es parte de la sección 4 de las [guidelines](ENGINEERING_GUIDELINES.md) (4.6). Lo usan el Diseñador UX/UI (lo define) y el Dev Frontend (arma la arquitectura de componentes y lo sigue), con el skill `estandar-ui`.

Versión 2 · 14/12/2026

## Índice

1. [La regla](#1-la-regla)
2. [Cuándo se define y quién](#2-cuándo-se-define-y-quién)
3. [Qué hay que decidir (checklist)](#3-qué-hay-que-decidir-checklist)
4. [Opciones y criterios por tema](#4-opciones-y-criterios-por-tema)
5. [Arquitectura de componentes reutilizables](#5-arquitectura-de-componentes-reutilizables)
6. [Plantilla del estándar del proyecto](#6-plantilla-del-estándar-del-proyecto)

---

## 1. La regla

**Ninguna pantalla se construye sin el estándar de UI del proyecto aprobado.** El estándar vive en el repo del proyecto, en `playbook/design/UI_STANDARD.md` (es un archivo **del proyecto**: actualizar el playbook nunca lo pisa), y dice tres cosas:

1. **Cómo se ve:** estética, tokens y librería de componentes.
2. **Cómo se comporta:** qué superficie se usa para cada tipo de tarea (inline, popover, modal, modal ancho de dos o tres columnas, modal con pasos, modal de ajustes, página), cómo son los listados, los formularios, las confirmaciones, los estados y la navegación.
3. **Cómo se construye:** qué componentes reutilizables existen, en qué capa vive cada uno y cuál usar para cada caso.

Si alguien (persona o agente) llega a una pantalla y el estándar no existe o no cubre el caso, **no lo resuelve por su cuenta**: lo eleva al Diseñador UX/UI, que suma la decisión al estándar y después se construye.

## 2. Cuándo se define y quién

| Momento | Qué pasa | Quién |
|---|---|---|
| Antes de la primera historia con UI | Se crea `playbook/design/UI_STANDARD.md` desde la plantilla (sección 6), recorriendo la checklist de la sección 3 con la persona | Diseñador UX/UI, con el PO para lo que es de producto |
| En la misma etapa | Se define la arquitectura de componentes (sección 5) y se dejan armados los componentes base y los patrones compuestos que el estándar nombra, con sus stories | Dev Frontend, revisado por UX/UI |
| Al aprobarse | Las decisiones estructurales (librería de componentes, navegación principal, React o Vue) quedan en un ADR | Arquitecto |
| Durante el proyecto | Cada caso nuevo que el estándar no cubre se decide y **se suma al estándar en el mismo commit** que lo usa | UX/UI decide, Front implementa |

En Linear es un issue propio ("Estándar de UI", `rol:ux` y `rol:front`) y **la primera historia con pantallas no pasa a Listo sin ese issue en Hecho** (guidelines, sección 18).

## 3. Qué hay que decidir (checklist)

El Diseñador UX/UI recorre esta lista; cada punto queda decidido en el estándar o marcado explícitamente "no aplica".

**Cómo se ve**
- [ ] Público: quién lo usa (edad, si lo usa todo el día o de vez en cuando, en qué equipo). De ahí salen los tamaños de letra y de controles y el contraste (sección 4.8).
- [ ] Estética y referencia visual (marca, tono, 2 o 3 productos de referencia).
- [ ] Tokens: colores (incluido modo oscuro sí o no), tipografía, espaciado, radios, sombras, densidad.
- [ ] Librería base de componentes (o propia), del ecosistema del framework que eligió el proyecto (React o Vue, decidido en el paso 2 del arranque).
- [ ] Iconografía.
- [ ] Preferencias de apariencia que elige cada persona (tamaño de letra, color de acento, tema claro u oscuro): sí o no, y dónde se guardan.

**Cómo se comporta**
- [ ] Navegación principal: lateral o superior; breadcrumb; búsqueda global o paleta de comandos.
- [ ] Superficies: cuándo edición inline, tooltip, popover, menú de acciones, modal (chico, mediano o ancho, con cuántas columnas cada uno), modal con pasos, modal de ajustes y página completa (tamaños y comportamiento de cierre). Si se usan drawers para algo más que el menú en mobile (default sugerido: no; ver 4.1).
- [ ] Regla de capas: cuántas superficies se pueden apilar.
- [ ] Listados: estructura de la página, tabla, búsqueda, filtros rápidos y avanzados, vistas guardadas, selección y acciones masivas, estado en la URL. La carga de a tandas, el detalle al abrir y los selectores ya los fija la sección 4.7 de las guidelines.
- [ ] Ficha de un registro: página, modal ancho o los dos; ver vs editar; historial.
- [ ] Formularios: orden de carga, secciones, grilla (cuántas columnas por ancho de superficie y cuánto ocupa cada campo), validación, errores, obligatorios/opcionales, guardado explícito o automático, cambios sin guardar.
- [ ] Confirmaciones y **borrado lógico**: cómo se llama la acción, cuándo deshacer y cuándo confirmar, cómo se ve y se restaura lo archivado.
- [ ] Feedback: carga, éxito, vacíos (primer uso, sin resultados, sin permisos) y errores por tipo.
- [ ] Botones: jerarquía, ubicación, etiquetas.
- [ ] Permisos en la UI: qué se oculta y qué se deshabilita.
- [ ] Accesibilidad y teclado, atajos.
- [ ] Responsive: qué es cada superficie en mobile.

**Cómo se construye**
- [ ] Capas de componentes y dónde vive cada una (sección 5).
- [ ] Catálogo inicial de patrones compuestos (página de listado, barra de filtros, modal ancho de ficha, confirmación de archivado, estados vacíos…).
- [ ] Dónde se documenta cada componente (Storybook).

## 4. Opciones y criterios por tema

Son **opciones, no decisiones**: el proyecto elige y lo escribe en su estándar. Donde dice "Default sugerido" es un punto de partida razonable para un sistema de gestión (backoffice), que el proyecto puede cambiar.

### 4.1 Elegir la superficie

Un árbol de decisión que suele funcionar (el proyecto lo ajusta y lo copia en su estándar):

```
¿Se ve o cambia en el lugar (toggle, estado, renombrar)?        → edición inline (o popover si son 1 a 3 campos)
¿Es ayuda o un dato extra sin acción?                            → tooltip
¿Es un conjunto de acciones sobre un elemento?                   → menú desplegable (⋯)
¿Pide confirmar algo con consecuencias?                          → diálogo de confirmación (o deshacer, ver 4.3)
¿Es corta y enfocada (≈ hasta 6-8 campos, menos de un minuto)?   → modal
¿Hay que ver o editar un registro sin salir del listado, o
  necesita contexto al lado (datos + lista, matriz o detalle)?   → modal ancho, dos o tres columnas
¿Son pasos que dependen uno del otro?                            → modal con pasos (stepper arriba)
¿Son ajustes con varias secciones independientes?               → modal de ajustes (secciones a la izquierda)
¿Es larga, con secciones o tabs, lleva minutos o se comparte?    → página completa
```

| Superficie | Sirve para | No sirve para | Referencia de tamaño |
|---|---|---|---|
| Tooltip | Explicar un ícono, un valor truncado, por qué algo está deshabilitado | Cualquier cosa clickeable o importante (no llega en touch) | Una línea |
| Popover ("flotante chiquito con un botón secundario") | Asignar, cambiar fecha, renombrar, filtro de una columna, tarjeta con un dato y una acción | Más de 3 campos, scroll, acciones destructivas o masivas | 240–360 px |
| Menú de acciones | Acciones de una fila o ficha, variantes de un botón | La acción principal de la vista | 3 a ~8 ítems |
| Modal | Alta o edición de algo simple, elegir, pedir un dato para seguir | Formularios largos, varios pasos, comparar con lo de atrás | 480–640 px |
| Modal ancho (dos o tres columnas) | Ver o editar el detalle de una fila sin salir del listado (maestro-detalle); datos + una lista o matriz (por ejemplo, un perfil y sus permisos); elegir de una lista + ver detalle; formulario + vista previa; muchos datos cortos en tres columnas; resolver un duplicado | "Partir un formulario largo en dos" (eso es una página) | 800–1040 px; dos bloques en proporción ~1/3–2/3 o una grilla de tres columnas |
| Modal con pasos | Un alta en pasos que dependen uno del otro: stepper arriba con los pasos numerados y su nombre, Cancelar a la izquierda, Atrás y Siguiente a la derecha, y el último botón dice la acción ("Crear turno") | Pasos que no dependen uno del otro (eso es un formulario con secciones) o más de ~4 pasos (eso es una página) | Como el modal ancho |
| Modal de ajustes | Preferencias o ajustes con varias secciones independientes: la lista de secciones a la izquierda y el contenido de la elegida a la derecha | Ajustes que se comparten por URL o crecen mucho (eso es una página con la misma forma) | Como el modal ancho |
| Drawer (panel lateral) | Default sugerido: **no se usa para contenido**, solo para el menú de navegación en mobile. El detalle, los formularios y los filtros avanzados van en un modal ancho, que se ve centrado, aprovecha la pantalla y deja una sola forma de abrir cosas | Detalle, formularios, asistentes, un drawer sobre otro | Solo el menú: el ancho del sidebar |
| Página completa | Altas y fichas complejas, configuración, reportes, flujos largos | Cambiar un solo campo | Todo el contenido |

Decisiones que el estándar tiene que cerrar sí o sí:
- **Capas:** default sugerido, página → una superficie → como mucho una confirmación. Nunca modal sobre modal.
- **Cierre:** si clic afuera y `Esc` cierran, y qué pasa con cambios sin guardar (default sugerido: se pregunta antes de descartar).
- **URL:** qué superficies tienen URL propia (default sugerido: páginas siempre; el modal ancho de detalle y los filtros también, para recargar, compartir y volver con "atrás").
- **Anchos de modal:** cuántos tamaños hay (default sugerido: chico de una columna, mediano de dos, ancho de dos o tres) y qué grilla usa cada uno, para que los formularios tomen las columnas del modal donde están.
- **Drawers:** si el proyecto los usa para algo más que el menú en mobile (default sugerido: no). Si los usa, para qué casos, y si con overlay o sin él, igual en todo el sistema.

Señales de que una superficie está mal elegida: modal angosto con scroll largo o tabs (pasa a modal ancho o a página), pasos sin stepper, página para un solo campo, popover con cinco campos, tooltip con un link.

### 4.2 Navegación

| | Lateral (sidebar) | Superior (top bar) |
|---|---|---|
| Conviene si | Más de ~6 secciones, crecen con el producto, hay subsecciones, uso intensivo | Pocas secciones (≤ 5–6) y estables, producto simple |
| A favor | Escala, agrupa, se colapsa a íconos | Deja todo el ancho para tablas anchas |
| En contra | Ocupa ancho | No escala: termina en "Más ▾" |

Default sugerido para un backoffice: lateral colapsable, con breadcrumb y búsqueda global (`Ctrl/⌘ + K`) si hay muchas secciones. La elección queda en un ADR.

### 4.3 Confirmaciones y borrado lógico

En sistemas con **borrado lógico** (el registro se marca y se puede recuperar), el estándar define:
- **Nombre de la acción:** "Archivar", "Dar de baja", "Desactivar" o "Eliminar" (este solo si no se ve más sin ir a una papelera). Nunca "Eliminar definitivamente" si no lo es.
- **Cuándo deshacer y cuándo confirmar.** Opciones habituales:

| Caso | Opción sugerida |
|---|---|
| Un registro, sin efectos sobre otros | Se hace y aparece un toast con **Deshacer** |
| Con efectos sobre otros registros | Diálogo de confirmación que dice qué más se afecta |
| Masivo | Confirmación con la cantidad, después toast con deshacer |
| Irreversible (vaciar papelera, borrado físico) | Confirmación destructiva; si es grave y masivo, escribir el nombre o la cantidad |

- **Cómo se ve y se restaura lo archivado:** filtro de estado, vista "Archivados" o papelera general; badge en el registro; acción "Restaurar"; fuera de selectores y búsquedas por defecto.
- El diálogo de confirmación: título en pregunta con el objeto, qué pasa y si se recupera, botón con el verbo concreto ("Archivar cliente"), nunca dos confirmaciones seguidas.

### 4.4 Listados

Qué cerrar: estructura de la página (título y acción principal, búsqueda, filtros rápidos, chips de filtros activos, tabla), acción principal de la fila (default sugerido: abrir el detalle; el resto en `⋯`), filtros rápidos vs avanzados (barra vs modal), vistas guardadas sí o no, selección y barra de acciones masivas, columnas configurables, densidad, y **qué parte del estado va en la URL** (sugerido: búsqueda, filtros, orden y registro abierto).

Lo que no se decide en cada proyecto, porque lo fijan las guidelines (secciones 3.1 y 4.7):

- **Carga de a tandas con scroll infinito:** `useInfiniteList` contra el cursor de la API, un centinela al pie que pide la tanda siguiente y un botón “Cargar más” siempre visible. Sin páginas numeradas ni total: se busca (`search`, con una espera corta mientras se escribe) y se filtra. Al cambiar un filtro, se sigue viendo el resultado anterior hasta que llega el nuevo.
- **Virtualización** cuando la lista se hace larga, resuelta en el patrón de tabla y no en cada pantalla.
- **Resumen en la lista, detalle al abrir:** la fila muestra lo que trae el resumen; lo que abre una fila pide la entidad completa y, mientras llega, muestra lo que ya tiene y el resto con su estado de carga.

### 4.5 Formularios

Qué cerrar: una o dos columnas (sugerido: una; dos solo para campos cortos relacionados), secciones y cuándo pasa a página, etiquetas, cómo se marcan obligatorios u opcionales, cuándo se valida (sugerido: al salir del campo y al enviar, con el mismo esquema zod que la API), dónde van los errores (junto al campo y resumen arriba en formularios largos), el botón con verbo concreto, guardado explícito o automático, qué pasa después de crear, aviso de cambios sin guardar.

Criterios que funcionan (sugeridos), porque son los que más se rompen cuando cada pantalla los decide sola:

- **Orden de carga:** se carga en el orden en que se piensa. Primero quién o qué es (por ejemplo Nombre | Apellido), después lo que depende de eso (acceso, contacto) y al final lo específico. El primer campo recibe el foco.
- **El mismo dato se carga igual en todas las pantallas:** un grupo que aparece en dos formularios (los datos de una persona en el alta, la edición y "Mi perfil") es un componente, con las mismas etiquetas, orden, ayudas y anchos.
- **Pares en la misma fila y en su orden natural** (Nombre a la izquierda, Apellido a la derecha). Un campo nunca cambia de columna según cuántos campos haya antes: cada sección tiene su propia grilla.
- **Grilla según el ancho de la superficie** (por ejemplo: modal chico, 1 columna; mediano, 2; grande, 3; en mobile, siempre 1), y **cada campo ocupa lo que pide su contenido**: 1 columna para un dato corto (nombre, teléfono, fecha), 2 para uno largo, la fila entera para texto libre o una dirección.
- **Filas que no se desalinean:** todos los campos de una línea miden lo mismo, las celdas se alinean arriba y la ayuda o el error empujan solo hacia abajo, sin mover la etiqueta ni el campo de al lado.
- **Lo que no se edita se muestra como dato**, en una caja de la altura de un campo, no como un campo deshabilitado.
- **Lo que se puede deducir se propone** (un usuario a partir de nombre y apellido) y no se pisa si la persona lo cambió.
- **Selectores con buscador, nunca `<select>` nativo** (guidelines, sección 4.7): un `Combobox` que filtra en el navegador si hay pocas opciones y busca en el servidor si el listado es grande.

### 4.6 Feedback

Qué cerrar: skeleton vs spinner, actualizaciones optimistas sí o no, cuándo hay toast (sugerido: acciones con deshacer o que no cambian de pantalla), los tres vacíos distintos (primer uso con acción, sin resultados con "limpiar filtros", sin permisos), y cómo se muestra cada error (campo, acción, carga de una vista, `401`, `403`, `404`, `409`).

### 4.7 Responsive

Qué es cada cosa en mobile. Equivalencias habituales: sidebar → menú off-canvas; modal → pantalla completa u hoja desde abajo; modal ancho → columnas apiladas; modal con pasos → pantalla completa con el stepper arriba; modal de ajustes → la lista de secciones arriba (o primero la lista y después la sección); popover → hoja desde abajo; tabla → tarjetas o scroll horizontal con la primera columna fija; filtros → botón "Filtros (2)".

### 4.8 Accesibilidad

Mínimo WCAG 2.2 AA (skill de UX/UI). Para estas superficies: el foco entra al abrir, queda atrapado y vuelve al disparador al cerrar; `Esc` cierra la capa de arriba; roles correctos (`dialog`, `alertdialog`, `menu`); todo usable con teclado; estados nunca solo por color.

**Legibilidad según el público.** Una herramienta de trabajo que se usa todo el día, con personas de distintas edades, tiene que poder leerse sin esfuerzo y seguir viéndose moderna. Legible no es letra gigante: tamaños cómodos (de referencia, 15 px lo que se escribe, 14 px etiquetas y texto, 13 px ayudas con buen contraste), controles de 40 px o más, y nada para leer en mayúsculas chicas. Si alguien necesita más, se resuelve con una preferencia de tamaño de letra que escale toda la interfaz (medidas en `rem`), no agrandando pantallas sueltas.

### 4.9 Librería de componentes

| Opción | Conviene si |
|---|---|
| **shadcn/ui** (React, sobre Radix) / **shadcn-vue** (sobre Reka UI) + Tailwind | Se quiere controlar el código y la estética (los componentes se generan dentro del repo), con el stack de la sección 4.1 |
| Mantine, MUI, Ant Design / PrimeVue, Vuetify | Se prioriza tener muchos componentes resueltos (tablas, fechas) y se acepta su estética |
| Propia sobre primitivas sin estilo (Radix, Headless UI, Reka) | Marca muy fuerte o necesidades muy particulares |

Si se elige shadcn/ui, una correspondencia de referencia: `Tooltip`, `Popover` (+ `Command`, sobre `cmdk`, para el `Combobox`, el único selector), `DropdownMenu`, `Dialog`, `AlertDialog`, `Sheet` (solo el menú off-canvas en mobile, si no se usan drawers para contenido), `Drawer` de vaul (hoja en mobile), `Table` + TanStack Table, `Form` + React Hook Form + zod, `Sonner` (toast), `Alert`, `Skeleton`, `Sidebar`, `Breadcrumb`, `Command` (paleta), `Tabs`, `Badge`. Es referencia, no código para copiar (como en 5.6).

## 5. Arquitectura de componentes reutilizables

El objetivo es que **cada patrón del estándar exista una sola vez en código** y las features lo usen, en vez de reimplementarlo. Lo define el Dev Frontend al arrancar, junto con el estándar, en el framework que eligió el proyecto (`TEMPLATES.md`, sección 6). El ejemplo está en React; en Vue es lo mismo con componentes, composables y slots.

### 5.1 Capas

| Capa | Dónde vive | Qué tiene | Conoce el negocio | Llama a la API |
|---|---|---|---|---|
| 1. Tokens | Tema (variables CSS / config de Tailwind) | Colores, tipografía, espaciado, radios, densidad | No | No |
| 2. Componentes base | `components/ui` (o `packages/ui` si los comparten varias apps) | Button, Input, Dialog, Sheet (menú en mobile), Popover, Table, Badge… de la librería elegida, con las variantes del estándar | No | No |
| 3. Patrones compuestos | `components/patterns` (o `packages/ui/patterns`) | Página de listado, barra de filtros con chips, tabla con scroll infinito, virtualización, selección y acciones masivas, modal ancho de ficha, formulario en modal (con sus anchos), modal con pasos, modal de ajustes, confirmación de archivado con deshacer, estados vacío/error/sin permisos, layout con navegación | No: reciben datos, columnas y acciones por props | No |
| 4. Features | `features/<feature>` (guidelines 4.2) | Pantallas que **componen** los patrones con los datos de su recurso (hooks de TanStack Query) | Sí | Sí, por sus hooks |

Reglas:
- Una feature **no** arma con componentes base algo que ya existe como patrón compuesto: si `ListPage`, `FilterBar` o `ConfirmArchive` existen, se usan. Si un patrón no alcanza, se extiende el patrón (props, slots), no se copia.
- Un patrón nuevo nace cuando el mismo armado aparece en **dos** features: se extrae a la capa 3 y se suma al estándar.
- Los patrones se configuran por props declarativas (columnas, filtros, acciones con su permiso) y emiten eventos; no hacen `fetch` (guidelines 4.3).
- Lo que cruza patrones va en hooks compartidos: estado en la URL (`useUrlState`), cambios sin guardar (`useUnsavedChanges`), confirmar con deshacer (`useUndoableAction`), permisos efectivos (`usePermissions`).
- Cada componente de las capas 2 y 3 tiene su story en Storybook con todos sus estados, y es lo primero que mira un agente antes de construir una pantalla.

### 5.2 Ejemplo de la forma (no es código para copiar)

```tsx
// features/clientes/pages/ClientesPage.tsx — la feature solo compone
export function ClientesPage() {
  const query = useClientes(useListParams());           // capa 4: datos
  return (
    <ListPage                                           // capa 3: patrón
      title="Clientes"
      primaryAction={{ label: "Nuevo cliente", onClick: abrirAlta, permission: "clientes:crear" }}
      filters={clientesFilters}
      columns={clientesColumns}
      rowActions={[archivarCliente]}                    // usa ConfirmArchive / deshacer del estándar
      detail={(id) => <ClienteDialog id={id} />}         // modal ancho con URL (?cliente=123)
      query={query}                                     // carga, vacío, error y sin resultados los resuelve el patrón
    />
  );
}
```

## 6. Plantilla del estándar del proyecto

Copiar a `playbook/design/UI_STANDARD.md` del proyecto y completar. Lo que no aplica se marca "no aplica".

```markdown
# Estándar de UI — <producto>

Estado: borrador | aprobado (fecha) · ADR: <link al ADR de librería y navegación>

## 1. Cómo se ve
- Estética y referencias: …
- Tokens (link al tema): colores, tipografía, espaciado, radios, densidad, modo oscuro: …
- Librería de componentes: … (por qué)
- Íconos: …
- Público (edad, uso) y qué sale de eso (tamaños, contraste): …
- Preferencias de apariencia (letra, color, tema; dónde se guardan): … | no aplica

## 2. Cómo se comporta
### 2.1 Navegación
### 2.2 Superficies (árbol de decisión, tamaños, cierre, capas, URL)
### 2.3 Listados
### 2.4 Ficha de un registro
### 2.5 Formularios
### 2.6 Confirmaciones y borrado lógico
### 2.7 Feedback y estados
### 2.8 Botones y acciones
### 2.9 Permisos en la UI
### 2.10 Accesibilidad y atajos
### 2.11 Responsive

## 3. Cómo se construye
- Capas y carpetas: …
- Catálogo de patrones compuestos (nombre → cuándo se usa → story): …
- Hooks compartidos: …

## 4. Checklist de revisión de una pantalla
- [ ] La superficie sale del árbol de 2.2.
- [ ] Usa los patrones compuestos que existen; no reimplementa ninguno.
- [ ] Los listados cargan de a tandas con el patrón de tabla y abren el detalle por `GET /:id`; los selectores son el `Combobox` con buscador (guidelines, 4.7).
- [ ] Los formularios siguen el orden de carga de 2.5, los campos quedan alineados entre columnas y un dato que ya se carga en otra pantalla se carga igual (mismo componente).
- [ ] Carga, primer uso, sin resultados, error y sin permisos resueltos.
- [ ] Borrado lógico según 2.6, con forma de ver y restaurar.
- [ ] Teclado, foco y mobile probados.

## 5. Registro de decisiones nuevas
| Fecha | Caso | Decisión | Issue |
|---|---|---|---|
```
