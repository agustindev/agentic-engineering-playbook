# Plantillas de arquitectura (propuestas)

> **Son propuestas de referencia, no decisiones.** La arquitectura de cada proyecto se elige recién en el paso 2 de la guía de arranque ([`BOOTSTRAP_AGENT.md`](../setup/BOOTSTRAP_AGENT.md) o [`PRIMEROS_PASOS.md`](../setup/PRIMEROS_PASOS.md)), después del relevamiento del negocio, según lo que el proyecto tenga que cubrir. Se parte de la plantilla que más se parece, se ajusta, y lo elegido queda en `playbook/architecture/README.md` y en el ADR `0001`.

Todas usan el stack de las guidelines (sección 1.1). Los proveedores opcionales salen de [`PROVEEDORES.md`](PROVEEDORES.md) y se suman solo si el producto los usa. Todas pasan por la seguridad perimetral de Cloudflare (guidelines, sección 6.1).

## 1. Web institucional / landing

- **Cuándo:** sitio público de contenido, sin usuarios ni datos propios, o con un formulario de contacto.
- **Componentes:** Worker con archivos estáticos en `apps/site`, construido con Vite: HTML estático, o **React** (o Vue) prerenderizado, con el HTML de cada página generado en el build para que buscadores y redes lo lean sin JavaScript (por ejemplo, React + React Router con prerender). Si hay formulario: la API (`apps/api`, Worker con Hono) lo recibe y, si hace falta, Resend para avisar por mail. Turnstile en el formulario.
- **Notas:** sin base ni auth mientras no haga falta. Contenido editable en Markdown en el repo. Cuidar SEO, performance y headers de seguridad (sección 4.5).

## 2. Sistema de administración / back office

- **Cuándo:** usuarios que entran con login y gestionan datos (ABMs, reportes, flujos internos).
- **Componentes:** Worker con archivos estáticos (React o Vue) en `apps/backoffice`, la API en `apps/api` (Worker con Hono, un router por recurso, patrón controller), Neon + Neon Auth vía Hyperdrive, R2 para archivos, Queues y Cron Triggers para lo pesado o programado.
- **Notas:** roles y permisos desde el día uno (secciones 5 y 6), RLS en las tablas con datos de usuario (sección 7), auditoría de cambios en lo sensible. Los paneles internos piden login con Neon Auth en la app (no se usa Cloudflare Access).

## 3. App mobile (Android / iOS)

- **Cuándo:** el producto se usa sobre todo desde el teléfono, o necesita cámara, notificaciones push o uso sin conexión.
- **Componentes:** la misma API (Workers con Hono, Neon + Neon Auth). La tecnología de la app sale de la sección 7 (opciones de mobile): **nativa** (Android con Kotlin, iOS con Swift), **React Native con Expo**, la **web empaquetada con Capacitor** o una **PWA**. Push con FCM y APNs (opcionales).
- **Notas:** la app no tiene lógica de negocio propia: consume la API. Versionar la API, porque hay versiones viejas instaladas. Sentry también en la app.

## 4. App de escritorio (Windows, Linux y macOS)

- **Cuándo:** hace falta acceso al sistema de archivos, uso sin conexión o integración con el sistema operativo.
- **Componentes:** el mismo frontend web empaquetado con **Electron** (sección 7) y la misma API.
- **Notas:** firmar los instaladores de cada sistema y definir cómo se actualiza la app. Nada de secretos dentro de la app: todo pasa por la API.

## 5. Producto combinado (web + mobile y/o escritorio)

- **Cuándo:** el mismo producto en varias plataformas.
- **Componentes:** una sola API (Workers con Hono) y una sola base (Neon + Neon Auth) para todos los clientes; web en Workers con archivos estáticos, mobile y escritorio como en las plantillas 3 y 4. Monorepo con paquetes compartidos (tipos, cliente de la API, validaciones).
- **Notas:** el contrato de la API (OpenAPI) es la fuente de verdad entre clientes. Las funcionalidades se habilitan por plataforma cuando hace falta, sin duplicar lógica.

## Regla para todas: archivos en R2, datos en Neon

Los **archivos** (adjuntos de tareas, PDFs, imágenes, exportaciones) van a un bucket de **R2**. La **base de Neon** guarda los datos y, para cada archivo, **solo su ruta** en el bucket (la clave del objeto) y sus metadatos: nombre, tipo, tamaño, quién lo subió y a qué registro pertenece. Nunca el archivo dentro de la base: la agranda, la encarece y la hace lenta, mientras que R2 cobra poco por GB y no cobra la descarga. Para que alguien lo baje, la API lo lee de R2 a través del binding (y controla permisos) o genera un link firmado con vencimiento.

## Cómo elegir

| Si el proyecto… | Partí de |
|---|---|
| Solo muestra información | 1 |
| Tiene usuarios que gestionan datos | 2 |
| Se usa sobre todo en el teléfono | 3 (con la API de la 2) |
| Necesita correr como programa instalado | 4 (con la API de la 2) |
| Va a estar en varias plataformas | 5 |

## 6. Opciones de frontend web

El framework del frontend **no viene fijo**: se elige en el paso 2 de la guía de arranque, con estos criterios, y queda en el ADR `0001` junto con el resto del stack. Los patrones de las guidelines (sección 4: estructura por feature, componentes sin fetch, TanStack Query, zod) valen igual para las dos opciones.

| | **Vue** | **React** |
|---|---|---|
| Conviene si | El producto es acotado (ABMs, formularios, reportes) y se busca simple y rápido; equipo chico o que ya conoce Vue | El producto tiene un sistema de componentes amplio, pantallas muy interactivas, o necesita bibliotecas específicas que en React están más maduras |
| A favor | Curva corta, menos decisiones (todo viene más integrado), plantillas legibles | El ecosistema más grande: componentes (shadcn/ui, Radix), grillas de datos, gráficos, editores, calendarios, mapas, y más bibliotecas de nicho por industria; comparte forma y código con React Native |
| En contra | Menos bibliotecas de nicho y de componentes avanzados | Más decisiones que tomar (ruteo, estado, formularios); más fácil que cada uno lo haga distinto si no hay estándar (guidelines 4.6) |

**Cómo se decide (lo hace el Arquitecto con la persona, a partir del relevamiento):**
1. **Recorrer el documento funcional** (`playbook/business/FUNCIONAL.md`) módulo por módulo y caso de uso por caso de uso, y anotar los que dependen de una pieza de UI difícil: grilla editable con miles de filas, agenda o calendario de turnos, editor de texto rico, visor de imágenes o documentos especiales, mapas, firmas, gráficos complejos, drag and drop, trabajo sin conexión.
2. **Buscar para cada una la biblioteca** en cada ecosistema: si existe, está mantenida y su licencia sirve. Si un módulo clave del negocio depende de una biblioteca que solo está bien resuelta en uno, eso decide.
3. **Mirar las otras plataformas:** si va a haber app con React Native, React en la web permite compartir hooks, tipos y forma de trabajo; con Capacitor o Electron se reusa la web tal cual, sea cual sea el framework.
4. **Mirar quién lo mantiene:** lo que el equipo ya domina pesa, salvo que el punto 2 diga otra cosa.
5. **Sin una razón de los puntos 1 a 3, cualquiera de los dos sirve:** se elige el que el equipo prefiera y se anota por qué.

Otras opciones (Svelte, Solid, Angular) se pueden proponer con un ADR, pero las guidelines solo traen el detalle de React y Vue. Para un sitio de contenido (plantilla 1), el framework importa poco: puede ser estático o prerenderizado con cualquiera de los dos.

## 7. Opciones de mobile y escritorio

| Plataforma | Opción | Conviene si | En contra |
|---|---|---|---|
| Mobile | **Nativa** (Android con Kotlin, iOS con Swift) | Uso intenso del hardware (cámara avanzada, Bluetooth, sensores), rendimiento máximo, experiencia 100 % nativa | Dos códigos y dos equipos |
| Mobile | **React Native con Expo** | Una sola base de código con experiencia casi nativa; más todavía si la web es React | Módulos nativos a veces hay que escribirlos igual |
| Mobile | **Web empaquetada con Capacitor** | La app es sobre todo la misma web (formularios, consultas) y se quiere estar en las tiendas con acceso a cámara, push y archivos; funciona con React o Vue | Se siente menos nativa en pantallas muy interactivas |
| Mobile | **PWA** (la web instalable) | Alcanza con abrirla desde el teléfono, sin tiendas | Push y acceso al hardware limitados, sobre todo en iOS |
| Escritorio | **Electron** | La misma web como app de Windows, macOS y Linux, con acceso al sistema de archivos; el más probado | Instaladores pesados |

Todas usan la misma API y no llevan lógica de negocio propia. La elección queda en un ADR, como el framework web.

