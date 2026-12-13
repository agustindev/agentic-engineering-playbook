# Plantillas de arquitectura (propuestas)

> **Son propuestas de referencia, no decisiones.** La arquitectura de cada proyecto se elige recién en el paso 2 de la guía de arranque ([`BOOTSTRAP_AGENT.md`](../setup/BOOTSTRAP_AGENT.md) o [`PRIMEROS_PASOS.md`](../setup/PRIMEROS_PASOS.md)), después del relevamiento del negocio, según lo que el proyecto tenga que cubrir. Se parte de la plantilla que más se parece, se ajusta, y lo elegido queda en `playbook/architecture/README.md` y en el ADR `0001`.

Todas usan el stack de las guidelines (sección 1.1). Los proveedores opcionales salen de [`PROVEEDORES.md`](PROVEEDORES.md) y se suman solo si el producto los usa. Todas pasan por la seguridad perimetral de Cloudflare (guidelines, sección 6.1).

## 1. Web institucional / landing

- **Cuándo:** sitio público de contenido, sin usuarios ni datos propios, o con un formulario de contacto.
- **Componentes:** Worker con archivos estáticos (sitio estático o SPA) en `apps/site`. Si hay formulario: la API (`apps/api`, Worker con Hono) lo recibe y, si hace falta, Resend para avisar por mail. Turnstile en el formulario.
- **Notas:** sin base ni auth mientras no haga falta. Contenido editable en Markdown en el repo. Cuidar SEO, performance y headers de seguridad (sección 4.5).

## 2. Sistema de administración / back office

- **Cuándo:** usuarios que entran con login y gestionan datos (ABMs, reportes, flujos internos).
- **Componentes:** Worker con archivos estáticos (React o Vue) en `apps/backoffice`, la API en `apps/api` (Worker con Hono, un router por recurso, patrón controller), Neon + Neon Auth vía Hyperdrive, R2 para archivos, Queues y Cron Triggers para lo pesado o programado.
- **Notas:** roles y permisos desde el día uno (secciones 5 y 6), RLS en las tablas con datos de usuario (sección 7), auditoría de cambios en lo sensible. Los paneles internos piden login con Neon Auth en la app (no se usa Cloudflare Access).

## 3. App mobile (Android / iOS)

- **Cuándo:** el producto se usa sobre todo desde el teléfono, o necesita cámara, notificaciones push o uso sin conexión.
- **Componentes:** la misma API (Workers con Hono, Neon + Neon Auth). App en **React Native con Expo** para las dos plataformas con un solo código, o **nativa** (Android con Kotlin, iOS con Swift) si necesita mucho del hardware o rendimiento máximo. Push con FCM y APNs (opcionales).
- **Notas:** la app no tiene lógica de negocio propia: consume la API. Versionar la API, porque hay versiones viejas instaladas. Sentry también en la app.

## 4. App de escritorio (Windows, Linux y macOS)

- **Cuándo:** hace falta acceso al sistema de archivos, uso sin conexión o integración con el sistema operativo.
- **Componentes:** **Electron** con el mismo frontend web (React o Vue) y la misma API.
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
