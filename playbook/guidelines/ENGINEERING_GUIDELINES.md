# Engineering Guidelines

> Metodología de desarrollo y baseline técnico **genérico y reutilizable** para plataformas completas (web, backend y, si el producto lo pide, app mobile y escritorio) sobre Cloudflare + Neon.
> Define **infraestructura, patrones de diseño, frontend, autenticación, seguridad, entornos y despliegue**. No define la arquitectura de ningún producto: eso va en un documento aparte de **Arquitectura del producto**, que se apoya en este.
> Se copia a cada proyecto nuevo, en la misma versión en todos sus repos. Es contexto para personas y para cualquier LLM que construya: si algo no está acá, se propone y se aprueba antes de sumarlo.
> Alcance: el detalle técnico es para **web**. Si el producto suma una app móvil o de escritorio, la tecnología se elige al arrancar el proyecto (paso 2, arquitectura, de `playbook/setup/BOOTSTRAP_AGENT.md`, con las propuestas de `playbook/architecture/TEMPLATES.md`) y queda en un ADR.

Versión 47 · 2026-12-17

> Para dejar un proyecto nuevo con todas las herramientas creadas y conectadas: `playbook/setup/BOOTSTRAP_AGENT.md` (lo ejecuta un agente) o `playbook/setup/GETTING_STARTED.md` (a mano).

---

## Índice

Agrupado por tema. La numeración de las secciones no cambia, para que las referencias sigan valiendo.

Documentos relacionados: plantillas de arquitectura ([`TEMPLATES.md`](../architecture/TEMPLATES.md)), proveedores opcionales ([`PROVIDERS.md`](../architecture/PROVIDERS.md)) y costos ([`COSTS.md`](../architecture/COSTS.md)).

**Base**
- [1. Infraestructura](#1-infraestructura)
- [2. Principios](#2-principios)

**Construir**
- [3. Patrones de diseño (backend)](#3-patrones-de-diseño-backend)
- [4. Frontend (React / Vue)](#4-frontend-react--vue)
- [5. Autenticación](#5-autenticación)
- [13. Integración con modelos de IA](#13-integración-con-modelos-de-ia)
- [14. Convenciones de código y estructura de carpetas](#14-convenciones-de-código-y-estructura-de-carpetas)
- [15. Desarrollo local](#15-desarrollo-local)

**Seguridad**
- [6. Seguridad de las APIs](#6-seguridad-de-las-apis)
- [7. Seguridad de los datos](#7-seguridad-de-los-datos)
- [9. Manejo de secretos](#9-manejo-de-secretos)

**Entregar y operar**
- [8. Entornos y despliegue](#8-entornos-y-despliegue)
- [10. Testing](#10-testing)
- [11. Observabilidad (Sentry)](#11-observabilidad-sentry)
- [11.6 Operación, soporte y mejora continua](#116-operación-soporte-y-mejora-continua)

**Trabajo, documentación y agentes**
- [12. Documentación automática, ADRs y documentación pública (Notion)](#12-documentación-automática-adrs-y-documentación-pública-notion)
- [16. Reglas para la LLM](#16-reglas-para-la-llm)
- [17. Uso de modelos por responsabilidad](#17-uso-de-modelos-por-responsabilidad)
- [18. Gestión del trabajo con Linear](#18-gestión-del-trabajo-con-linear)
- [19. Pendientes a confirmar](#19-pendientes-a-confirmar)

---

## 1. Infraestructura

### 1.1 Componentes

| Capa | Componente | Rol |
|---|---|---|
| Frontend | React o Vue (Vite, TypeScript) en Cloudflare Workers con archivos estáticos (Workers Static Assets) | SPA o sitio prerenderizado. Preview por rama con Workers Builds. No se usa Pages: Cloudflare lo marca como legacy. |
| Dominio, DNS y seguridad perimetral | Cloudflare Registrar + DNS + proxy | Dominio y DNS en el mismo lugar. Proxy activo: DDoS, WAF, rate limiting, Turnstile y TLS (sección 6.1). |
| API / backend | Cloudflare Workers + Hono | TypeScript. Todo en `apps/api`: un Worker HTTP con un router por recurso, y Workers propios para crons, colas, webhooks y lo pesado. |
| Comunicación interna | Service Bindings | Worker → Worker sin pasar por internet. |
| Tareas programadas | Cron Triggers | Declarados en el repo. |
| Procesos en segundo plano | Cloudflare Queues | Productor/consumidor, reintentos, dead letter queue. |
| Base de datos | Neon (Postgres) | pgvector, RLS. Una base de **dev** y una de **prod**. |
| Conexión a la base | Hyperdrive | Pool y caché de conexiones desde Workers. Uno por entorno. |
| Autenticación | Neon Auth (Better Auth gestionado por Neon) | Usuarios y sesiones en Neon. La API valida el JWT con el JWKS de Neon Auth. Alternativas: Better Auth propio en un Worker, o Clerk. |
| Storage | Cloudflare R2 | API S3. Buckets privados, uno por entorno. |
| Realtime (si hace falta) | Durable Objects + WebSockets | Única pieza fuertemente atada a Cloudflare. |
| Código y CI/CD | GitHub + GitHub Actions | Push → checks → migración → deploy automático. |
| Secretos | Wrangler secrets + GitHub Environments | Nunca en el repo. |
| Observabilidad | Sentry + Workers Logs | Errores, performance, crash-free por release, alertas. Logs estructurados (JSON). |
| IA | Proveedor a definir por proyecto, vía Cloudflare AI Gateway | Caché, logs, costos y límites de las llamadas a modelos. |
| Notificaciones (opcional) | Resend (email), Firebase Cloud Messaging (push en Android) y APNs (push en iOS) | Se suman solo los canales que el producto usa, desde el catálogo `playbook/architecture/PROVIDERS.md`. El envío sale de una cola, no del request. |

El diagrama de cómo se conectan estas piezas está en [`playbook/assets/infrastructure.svg`](../assets/infrastructure.svg) (lo muestra el README).

### 1.2 Entornos

Dos entornos, **dev** y **prod**. Nada en el medio. Detalle en la sección 8.

| | dev | prod |
|---|---|---|
| Rama de Git | `develop` | `main` |
| Cómo llega el código | Push directo a `develop` (sin PR) | Único PR `develop → main`, con versión `vX.Y.Z` (8.7) |
| Frontend | Worker Preview `dev` del Worker de estáticos → `dev-<producto>-<app>.<subdominio>.workers.dev` | Worker de estáticos `<producto>-<app>`, rama `main` → `<dominio>` |
| Workers | Worker Preview `dev` del mismo Worker (`wrangler preview --name dev`), con el bloque `previews` del `wrangler.jsonc` | `wrangler deploy`, la raíz del `wrangler.jsonc` (`<worker>`) |
| API | `dev-<producto>-api.<subdominio>.workers.dev` | `api.<dominio>` |
| Auth | Neon Auth del proyecto `<producto>-dev` | Neon Auth del proyecto `<producto>-prod` |
| Base | Neon `<producto>-dev` | Neon `<producto>-prod` |
| Storage | Bucket R2 `<producto>-<recurso>-dev` | Bucket R2 `<producto>-<recurso>` |
| Colas | `<producto>-<recurso>-dev` | `<producto>-<recurso>` |
| Secretos y claves de firma | Propios de dev (`wrangler preview secret`) | Propios de prod (`wrangler secret`) |
| Desarrollo local | `wrangler dev` + `vite dev` contra la rama `dev` de Neon (o una rama personal creada desde **dev**) (sección 15) | — |

Dev no son Workers aparte: es el **Worker Preview `dev`** de cada Worker, que Workers Builds publica en cada push a `develop` (sección 8.3). Vive siempre en `*.workers.dev`; prod usa el subdominio gratis `*.workers.dev` hasta comprar el dominio (prod fase 1). Dev cuesta 0 siempre. Los Previews no corren crons ni consumen colas: si un cron o un consumer tiene que correr de verdad en dev, cómo se hace se decide con un ADR. La guía para dejar todo esto andando es `playbook/setup/CI_CD.md`.

**Nombres.** `<producto>` es el nombre corto del producto y `<app>` la carpeta de la app (`site`, `backoffice`, `api`). Los Workers no llevan un prefijo obligatorio: el `name` del `wrangler.jsonc` es el nombre del Worker en Cloudflare. El ejemplo de este playbook es `<producto>-<app>`; si la cuenta de Cloudflare es solo de ese producto, alcanza con el nombre de la app. Lo elige el proyecto y queda en `infra.properties` (sección 14.4).

### 1.3 Estrategia de repositorios

Cada proyecto declara en su documento de arquitectura si va con **monorepo** o con **repos separados**. Estas guías definen el criterio y las reglas de cada opción; el proyecto elige.

| Criterio | Monorepo | Repos separados |
|---|---|---|
| Las apps son de un mismo producto y comparten tipos, contratos de API o componentes | ✔ | |
| Lo mantiene un mismo equipo, o agentes de IA que necesitan ver todo junto | ✔ | |
| Un cambio suele tocar front, back y base a la vez (un solo commit) | ✔ | |
| Productos de clientes distintos, con accesos o ciclos de vida distintos | | ✔ |
| Una pieza se reutiliza en varios productos como librería versionada | | ✔ (publicada como paquete) |
| Equipos distintos con permisos distintos sobre cada parte | | ✔ |

**Default: monorepo por producto.** Un producto = un repo con todas sus apps (sistema, web institucional, Workers, migraciones). Productos distintos = repos distintos.

Beneficios del monorepo:
- Tipos, esquemas zod y contratos de API compartidos sin publicar paquetes: si cambia un Worker, el front que lo consume falla en el mismo commit y no en producción.
- Una sola versión de dependencias y una sola config de lint, TypeScript y CI.
- Cambios atómicos: front + back + migración en un solo commit.
- Un solo lugar para estas guías (`AGENTS.md` y `/playbook` en la raíz) y para el contexto de los agentes.

Reglas del monorepo:
- **Deploy por carpeta:** cada app se despliega solo cuando cambian sus archivos o los paquetes que usa (sección 8.5). Un commit en la web institucional no redespliega el sistema.
- Workspace con npm workspaces (o pnpm, si el proyecto lo elige: lo decide el lockfile) + Turborepo (caché y ejecución solo de lo afectado).
- Las apps no importan archivos internos de otras apps; comparten solo por `/packages/*`.

Reglas de repos separados:
- Contratos de API versionados (OpenAPI o un paquete `contracts` publicado) para que front y back no se rompan sin aviso.
- Estas guías se copian en cada repo en la **misma versión** (la que figura arriba de este documento) y se actualizan juntas, en un commit por repo. No se editan por separado en un repo.

### 1.4 Estructura del monorepo (resumen; detalle en la sección 14)

```
/apps
  /site           → web institucional (Worker de estáticos), si el producto tiene una
  /backoffice     → web de gestión con login (Worker de estáticos), si el producto tiene una
  /web            → app web para los usuarios finales (Worker de estáticos), si el producto tiene una
  /api            → todo el backend (Workers + Hono)
    /src/routes   → un router por recurso (controllers), dentro del Worker HTTP
    /src/workers  → los demás Workers: crons, consumers, webhooks, backup, auth, realtime
/packages
  /core           → lógica de negocio pura (sin Cloudflare)
  /db             → la base entera: cliente, esquema, repositorios, migraciones con RLS, seeds y config de Drizzle y Neon (sección 14.8)
  /auth-guard     → middleware de sesión (JWT y rutas públicas) y permisos (5.3, 5.6)
  /queue          → interfaz encolar/consumir
  /storage        → interfaz de archivos (R2/S3)
  /shared         → tipos, esquemas zod, errores (compartido con el frontend)
  /ui             → componentes de UI reutilizables (opcional)
/.github/workflows → CI/CD
```

Gestor de paquetes: **npm workspaces** (o pnpm, si el proyecto lo elige: lo decide el lockfile). El monorepo arranca copiando `playbook/starter/` (paso 3.4 del arranque guiado). Los frontends se nombran por su función (`site`, `backoffice`, `web`), nunca por la tecnología. Cada Worker de `apps/api` tiene su propio archivo de Wrangler: `wrangler.jsonc` el Worker HTTP y `wrangler.<worker>.jsonc` cada uno de `src/workers/` (sección 14.2).

### 1.5 Límites y costos

- **Workers gratis:** 100.000 requests/día, 10 ms de CPU por request (esperar a la base o a una API no cuenta). Si se pasa, el request falla.
- **Sentry:** plan gratis para arrancar; el volumen de eventos, trazas y replays define el plan.
- **Workers pago (5 USD/mes):** 10 M requests incluidos, más CPU, Queues y más Cron Triggers. Se activa en prod fase 2 para los backups diarios (3.8), o antes si el uso lo pide.
- **Fases de costo:** dev cuesta 0 siempre; prod fase 1 suma el dominio; prod fase 2 suma los backups diarios. Detalle en `playbook/architecture/COSTS.md`.
- **Neon:** arranca gratis; plan Launch por uso.
- **R2:** 10 GB gratis, sin costo de salida.
- **Frontends (Workers con archivos estáticos):** los requests a archivos estáticos son gratis y sin límite; los builds de Workers Builds tienen un cupo de 3.000 minutos por mes en el plan gratis (`playbook/setup/MONOREPO_CLOUDFLARE.md`, sección 6).

---

## 2. Principios

1. **Arquitectura hexagonal (Ports & Adapters).** El negocio vive en `/packages/core` y no conoce a Cloudflare.
2. **Todo pasa por la API.** El cliente nunca habla directo con la base ni con el bucket.
3. **Seguridad en capas.** Autenticación en el borde, autorización en el código, RLS en la base, URLs firmadas en el storage.
4. **Deny by default.** Todo endpoint, tabla y bucket arranca cerrado.
5. **El cron no trabaja: reparte.** El trabajo pesado va por colas.
6. **Piezas propietarias detrás de una interfaz propia** (colas, realtime).
7. **Twelve-Factor App.** Config por entorno, procesos sin estado, logs a stdout.
8. **Infraestructura como código.** Bindings, crons, colas y entornos en `wrangler.jsonc`.
9. **Nada se despliega a mano en prod.** Prod solo se toca por merge a `main`.

---

## 3. Patrones de diseño (backend)

| Patrón | Dónde se usa |
|---|---|
| REST orientado a recursos | API (3.1) |
| Resource Controller | Un router por recurso en el Worker de la API (3.1) |
| Router (Hono, estándar Web Request/Response) | Dentro de cada Worker (3.1) |
| Middleware / Chain of responsibility | Auth, validación, rate limit (6) |
| Hexagonal / Ports & Adapters | Toda la solución (2) |
| Repository | Acceso a datos (3.4) |
| Unit of Work (transacción con contexto de usuario) | RLS (7.1) |
| Scheduler + Fan-out | Crons (3.2) |
| Producer / Consumer + Message Queue | Colas (3.3) |
| Idempotent consumer + Retry + Dead Letter Queue | Colas (3.3) |
| Pre-signed URLs | Storage (3.5) |
| Webhook signature verification + async processing | Webhooks (3.7) |
| Token-based auth (JWT + JWKS) | Autenticación (5) |
| Protección por defecto (middleware de sesión + lista de rutas públicas) | Toda la API y el backoffice (5.6) |
| Backup programado (Cron Trigger → Worker de backup → R2) | Backups de la base (3.8) |
| Health check (endpoint `/health` + Cron Trigger) | Salud de la infraestructura (3.10) |

### 3.1 API REST y controllers

- **REST orientado a recursos:** `GET /v1/tasks` · `GET /v1/tasks/:id` · `POST /v1/tasks` · `PATCH /v1/tasks/:id` · `DELETE /v1/tasks/:id`
- **Un Worker HTTP para toda la API** (`apps/api`, en `api.<dominio>`), con **un router por recurso o dominio** (el "controller") en `src/routes/<recurso>.ts`, con todas sus rutas adentro. Nunca un Worker ni un router por endpoint.
- **Worker propio para:** webhooks, crons, consumidores, auth, y lo que tenga dependencias pesadas, permisos o bindings distintos. Viven en `apps/api/src/workers/<worker>/` y se despliegan por separado (sección 14.2). Si un recurso de la API llega a necesitar eso, su router pasa a un Worker propio ahí mismo.
- **Hono** como router: estándar Web, corre en Workers, Deno, Node y Bun.
- **Contrato:** JSON, códigos HTTP estándar, errores con formato único (`{ error: { code, message } }`), paginación por cursor (abajo), versionado `/v1`.
- **Listados, todos igual:**
  - **Paginación por keyset con cursor opaco.** El cursor es base64url de los valores de las columnas de orden y el id de la última fila. Uno que no se puede decodificar o no tiene la forma esperada es un `400` con `invalid_cursor`.
  - **Query:** `limit` de 1 a 100 (50 por defecto) y `cursor`, definidos una sola vez y extendidos por cada listado con sus filtros. La búsqueda de texto se llama siempre `search`.
  - **Respuesta:** `{ data, nextCursor }`, con `nextCursor: null` en la última tanda.
  - **Orden útil para la persona** (apellido y nombre, fecha, clave) y el id al final, para que sea total. Se piden `limit + 1` filas para saber si hay más. Codificar y decodificar el cursor y armar la tanda vive en un solo helper compartido del paquete de la base (`database/src/pagination.ts`, sección 14.8), no en cada repositorio.
  - **Resumen en la lista, entidad completa en el detalle:** `GET /v1/x` devuelve un resumen con lo que muestra la pantalla de lista y lo que necesitan sus acciones de fila; `GET /v1/x/:id` devuelve la entidad completa.
  - Los catálogos chicos y fijos (por ejemplo, la lista de permisos) pueden ir sin paginar.
- **Validación** con zod antes de llegar al core. Los esquemas viven en `/packages/shared` y los usa también el frontend.
- **Handlers finos:** validan, llaman al core y responden.

```ts
// apps/api/src/routes/tasks.ts → the resource's controller
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { TaskInput } from "@pkg/shared/schemas";
import * as tasks from "@pkg/core/tasks";

export const taskRoutes = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>()
  .get("/", async (c) => c.json(await tasks.list(c.get("user"), c.env)))
  .get("/:id", async (c) => c.json(await tasks.get(c.get("user"), c.req.param("id"), c.env)))
  .post("/", zValidator("json", TaskInput), async (c) =>
    c.json(await tasks.create(c.get("user"), c.req.valid("json"), c.env), 201))
  .patch("/:id", zValidator("json", TaskInput.partial()), async (c) =>
    c.json(await tasks.update(c.get("user"), c.req.param("id"), c.req.valid("json"), c.env)))
  .delete("/:id", async (c) => {
    await tasks.remove(c.get("user"), c.req.param("id"), c.env);
    return c.body(null, 204);
  });
```

```ts
// apps/api/src/index.ts → the HTTP Worker: middleware and one router per resource
import { Hono } from "hono";
import { sessionGuard } from "@pkg/auth-guard";
import { PUBLIC_ROUTES } from "./public-routes";
import { authRoutes } from "./routes/auth";
import { taskRoutes } from "./routes/tasks";

const app = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>().basePath("/v1");
app.use("*", sessionGuard(PUBLIC_ROUTES));   // all of /v1 requires a session, except PUBLIC_ROUTES (5.6)
app.route("/auth", authRoutes);
app.route("/tasks", taskRoutes);

export default app;
```

### 3.2 Crons

- Cron Triggers en `wrangler.jsonc`, versionados, por entorno.
- **El cron solo consulta qué hay que hacer y encola** (scheduler + fan-out). Termina en milisegundos.
- Un mensaje por usuario o por lote, con `user_id` / `workspace_id` adentro.

```ts
// apps/api/src/workers/crons/index.ts
export default {
  async scheduled(_evt: ScheduledEvent, env: Env) {
    const ids = await jobsRepo.idsPendientes(env);
    await encolar(env, "procesar-resumenes", ids.map((id) => ({ id })));
  },
};
```

### 3.3 Colas

```
Cron / API ──encolar()──► Cloudflare Queue ──lotes──► Worker consumidor ──► core.procesarX()
                                                         │ falla → reintento
                                                         ▼ falla N veces
                                                    Dead Letter Queue → alerta / revisión
```

- **Producer / Consumer:** Cloudflare llama al consumidor con lotes. Sin polling.
- **Mensajes chicos:** IDs y contexto, no datos pesados.
- **Idempotencia:** procesar dos veces el mismo mensaje no rompe nada.
- **Reintentos y DLQ** configurados en cada cola.
- **ack / retry por mensaje.**
- **Contexto de seguridad:** el consumidor ejecuta las queries con el `user_id` del mensaje (ver 7.1).

```ts
// packages/queue/index.ts — interfaz propia (anti lock-in)
export async function encolar<T>(env: Env, cola: ColaNombre, mensajes: T[]) {
  await env[cola].sendBatch(mensajes.map((body) => ({ body })));
}

// apps/api/src/workers/consumers/index.ts
export default {
  async queue(batch: MessageBatch<{ id: string }>, env: Env) {
    for (const msg of batch.messages) {
      try { await core.procesarResumen(msg.body.id, env); msg.ack(); }
      catch (e) { log.error("job_failed", { id: msg.body.id, e }); msg.retry(); }
    }
  },
};
```

### 3.4 Acceso a datos

- Workers → Hyperdrive → Neon.
- **Repository** en `/database`. El core no escribe SQL suelto. Estructura del paquete, cliente y scripts: sección 14.8.
- **Toda operación de usuario corre en una transacción con contexto de usuario** (7.1).
- **ORM y migraciones: Drizzle** (Drizzle ORM + drizzle-kit), no Prisma: es liviano, corre en Workers con el driver serverless de Neon o Hyperdrive, y genera migraciones en SQL plano revisable.
- **Migraciones versionadas** en `/database/migrations`, incluidas las políticas RLS. Se aplican solo por CI: el agente o quien desarrolle escribe la migración en el cambio, y GitHub Actions la aplica en Neon (dev al pushear a `develop`, prod al mergear a `main`). Nunca a mano ni desde una sesión local contra prod (sección 8).
- **pgvector:** `CREATE EXTENSION vector;`, columnas `vector(n)`, índices HNSW.
- **Queries parametrizadas siempre.**

### 3.5 Storage de archivos (R2)

Patrón: **metadatos en Postgres (con RLS) + binarios en R2 privado + URL firmada.**

- Buckets **privados**, uno por entorno.
- **Key con prefijo de dueño:** `workspaces/{workspace_id}/files/{file_id}`. El cliente nunca elige la key.
- **Tabla `files`** (`id`, `workspace_id`, `owner_id`, `key`, `mime`, `size`, `status`) con RLS: fuente de verdad de quién ve qué.
- **Subida:**
  1. `POST /v1/files` (con JWT) con nombre, tipo y tamaño.
  2. El Worker valida, crea la fila (`pending`) y devuelve una **URL firmada de PUT** (≤ 5 min) para esa key.
  3. El cliente sube directo a R2.
  4. `POST /v1/files/:id/complete`: el Worker verifica el objeto y marca `ready`.
- **Descarga:**
  1. `GET /v1/files/:id` (con JWT).
  2. El Worker busca la fila **bajo RLS**: si no es del usuario, no existe → 404.
  3. Devuelve una **URL firmada de GET** (≤ 5 min) o hace streaming vía binding.
- La autorización de archivos **se hereda de la tabla `files`**: el mismo JWT que da acceso a las filas da acceso a los archivos.

```ts
app.get("/files/:id", async (c) => {
  const user = c.get("user");
  const file = await withUser(c.env, user, (tx) => filesRepo.obtener(tx, c.req.param("id")));
  if (!file) return c.json({ error: { code: "not_found" } }, 404);
  const url = await storage.urlFirmadaGet(c.env, file.key, { expiresIn: 300 });
  return c.json({ url });
});
```

### 3.6 Realtime (si se necesita)

- Un Durable Object por "sala". El cliente pide un ticket corto (`POST /v1/realtime/ticket`) y conecta con él; el Worker valida antes de pasar la conexión.
- Detrás de `/packages/realtime`.

### 3.7 Webhooks

- Worker separado por proveedor. **Verificar firma** (HMAC) y timestamp antes de todo.
- Responder 200 rápido y **encolar**. Idempotencia por ID de evento.

### 3.8 Backups de la base (patrón)

Patrón: **Cron Trigger → Worker de backup → R2**, la pareja del health check (3.10). Es scheduler + fan-out (3.2) y consumidor idempotente (3.3) aplicados a la base. El historial de Neon no alcanza como backup: en el plan gratis cubre 6 horas.

- **Cuándo se activa:** en **prod fase 2**, cuando el producto ya creció. Solo en prod: dev no tiene backup y sigue en 0.
- **Dónde vive:** `apps/api/src/workers/backup/` (con `apps/api/wrangler.backup.jsonc`), un Worker con su Cron Trigger (`scheduled`) y su consumidor de cola (`queue`). Bucket R2 privado `<producto>-backups` de prod.
- **Requiere Workers Paid (5 USD/mes):** comprimir y cifrar pasa los 10 ms de CPU del plan gratis. En Paid cada invocación puede usar hasta 5 minutos de CPU (`cpu_ms` en `wrangler.jsonc`) y hasta 15 minutos de reloj **(verificar el límite de CPU para consumidores de cola)**.
- **Disparo:** el Cron corre de noche, crea una rama de Neon del momento (API de Neon, clave en `wrangler secret`) para que todas las tablas salgan del mismo instante, y encola un mensaje por tabla y bloque con el `run_id` del día.
- **Trabajo:** el consumidor lee el bloque desde esa rama, lo comprime (gzip), lo **cifra** (AES-GCM con Web Crypto, clave en secretos) y lo sube a R2. El esquema no se copia: sale de las migraciones del repo.
- **Nombres y tipos de copia:** `completo/AAAA-MM-DD/<tabla>-<bloque>.json.gz.enc` (semanal, o mensual en Free y en bases grandes) e `incremental/AAAA-MM-DD/...` cada noche, con las filas cuyo `updated_at` es posterior a la última copia. Las bajas se ven por borrado lógico.
- **Idempotencia:** la clave de cada archivo es `run_id` + tabla + bloque, así que un reintento pisa el mismo archivo. Un manifiesto `manifest.json` por corrida lista tablas, filas, tamaño y hora; se escribe al final, y solo una corrida con manifiesto cuenta como backup.
- **Cierre:** el último mensaje borra la rama de Neon. Si la rama no se borró, el próximo Cron la borra antes de empezar.
- **Fallas:** reintentos y DLQ de la cola (3.3); un mensaje en la DLQ o una corrida sin manifiesto se reporta a **Sentry**, que crea el issue en Linear (11.4).
- **Retención:** reglas de ciclo de vida de R2 por prefijo: `incremental/` 7 días, `completo/` semanales 4 semanas y mensuales 3 meses.
- **Vigilancia:** el health check (3.10) avisa si el último manifiesto tiene más de 26 horas.
- **Egress de Neon:** cada copia sale por red pública (Free: 5 GB por mes, y al pasarlo suspende la base; Launch y Scale: 500 GB incluidos). Costos y frecuencias en `playbook/architecture/COSTS.md`, sección 6.
- **Restauración:** script `npm run db:restore` que crea una rama o base vacía, aplica las migraciones, descifra y carga la última completa y los incrementales en orden, y compara filas con el manifiesto. **Se prueba una vez por mes** y antes de cada migración riesgosa; el resultado queda en el issue semanal de ajustes rápidos (18.3).
- **Complemento:** la restauración instantánea de Neon (6 horas en Free, hasta 7 días en Launch y 30 en Scale) para deshacer un error reciente.
- **Alternativa** para bases muy grandes o si hace falta un `pg_dump` completo: workflow programado de GitHub Actions que corre `pg_dump` y sube al mismo bucket.

### 3.9 Portabilidad (anti lock-in)

| Pieza | Portabilidad | Mitigación |
|---|---|---|
| Postgres (Neon) | Total | Postgres estándar |
| R2 | Alta | API S3 |
| API con Hono | Alta | Estándar Web |
| `/core` | Total | Sin dependencias de infraestructura |
| Frontend (Vite SPA) | Total | Estático, se sirve desde cualquier CDN |
| Auth (Neon Auth) | Alta | Basado en Better Auth, open source; se puede pasar a Better Auth propio **(verificar)** |
| Queues | Baja | `/packages/queue` |
| Durable Objects | Baja | `/packages/realtime` |

### 3.10 Health check (patrón)

Buena práctica para saber que la infraestructura responde, gratis y dentro de Cloudflare:

- **Cada servicio expone `GET /health`**, sin auth y sin datos sensibles. Prueba sus dependencias con lo mínimo: un `SELECT 1` a la base vía Hyperdrive, una llamada liviana a cada API externa que usa y la hora en que procesó por última vez su cola o su cron. Responde `200` si todo está bien y `503` con el detalle si algo falla.
- **Cómo se arma en la api** (ejemplo completo en `playbook/setup/DATABASE.md`, sección 6):
  - Un router propio, `apps/api/src/routes/health.ts`, montado en la **raíz** (`app.route('/health', healthRoutes)`), fuera de `/v1`: el health check no tiene versión.
  - El SQL vive en `database/`: `ping(db)` hace el `select 1`. El handler no importa `drizzle-orm`.
  - Cada dependencia pasa por un `check()` con timeout de 5 segundos que nunca tira: devuelve `{ ok, ms }`, manda el error al log y no a la respuesta.
  - La respuesta dice el entorno y la versión: `{ "ok": true, "env": "prod", "version": { "app": "1.4.0", "id": "<id de la versión del Worker>" }, "checks": { "db": { "ok": true, "ms": 12, "project": "<producto>-prod" } } }`. `env` sale de la variable `APP_ENV` (`prod`, `dev`, `local` o `test`); `version.app` es la versión del producto, leída del `package.json` de la raíz (sección 8.7); `version.id` es el de la versión del Worker en Cloudflare (binding `version_metadata`), el mismo que usan Sentry y `wrangler rollback`.
  - Dice también de qué proyecto de Neon son la base y Neon Auth, y si no coinciden con `env` esa prueba falla: un dev contra la base de prod (o al revés) es una caída, no un detalle. Así se ve contra qué base corre cada deploy, y el CI lo usa para verificar dev y prod después de cada deploy (`scripts/verify-deploy.mjs`, sección 8.7).
  - Tests: sin base, `503` con `checks.db.ok: false`; con la rama efímera de Neon, `200` (sección 10).
- **Un Worker de health check con Cron Trigger** (`apps/api/src/workers/crons`) llama a esos endpoints cada pocos minutos y reporta cada falla a **Sentry**, que ya alerta y crea el issue en Linear (sección 11.4).
- Cada llamada tiene un timeout corto (unos 5 segundos) y se reporta recién después de dos fallas seguidas, para no generar ruido. El reporte lleva el entorno y el servicio.
- **También vigila el backup** (desde prod fase 2): lee el último manifiesto de `<producto>-backups` y reporta si tiene más de 26 horas (3.8).
- Entra en el plan gratis de Workers: esperar respuestas no consume CPU.
- No se suma ninguna otra herramienta de monitoreo.

---

## 4. Frontend (React / Vue)

El framework **no viene fijo**: cada proyecto elige **React o Vue** en el paso 2 del arranque (arquitectura), recorriendo su documento funcional con los criterios de [`TEMPLATES.md`, sección 6](../architecture/TEMPLATES.md#6-opciones-de-frontend-web) (por ejemplo, Vue por simple y rápido; React si el producto pide un sistema de componentes amplio o bibliotecas del negocio que en React están mejor resueltas), y lo deja en su arquitectura y en el ADR `0001`. Los patrones de esta sección son los mismos para los dos.

### 4.1 Stack de frontend

| Tema | React | Vue |
|---|---|---|
| Build | Vite + TypeScript | Vite + TypeScript |
| Ruteo | React Router (o TanStack Router) | Vue Router |
| Datos del servidor | TanStack Query | TanStack Query (Vue) |
| Estado de cliente | Zustand (solo si hace falta) | Pinia |
| Formularios | React Hook Form + zod | VeeValidate + zod |
| Estilos | Tailwind CSS | Tailwind CSS |
| Tests | Vitest + Testing Library; Playwright para e2e | Vitest + Vue Testing Library; Playwright |

### 4.2 Estructura por feature

```
/apps/backoffice/src   (igual en apps/web y en apps/site si tiene lógica)
  /app            → arranque, router, providers, layout raíz
  /features
    /tasks
      /components → componentes propios de la feature
      /api        → hooks/composables de datos (useTasks, useCreateTask)
      /pages      → pantallas (rutas)
      index.ts    → lo único que la feature exporta
  /components/ui  → componentes base reutilizables (Button, Input, Modal, Table)
  /lib            → cliente de API, auth, utilidades
  /styles
```

- **Organizar por feature (vertical slices), no por tipo de archivo.** Una feature no importa archivos internos de otra; solo lo que exporta su `index.ts`.
- `components/ui` no conoce el negocio ni llama a la API.

### 4.3 Patrones de componentización

- **Componentes de presentación vs. contenedores:** los de presentación reciben props y emiten eventos; los contenedores (páginas) traen datos y los pasan.
- **Lógica en hooks (React) o composables (Vue):** `useTasks()`, `useAuth()`. Los componentes no hacen `fetch`.
- **Composición antes que herencia:** slots (Vue) / children y render props (React).
- **Componentes chicos y de una responsabilidad.** Si pasa ~200 líneas, se parte.
- **Props tipadas** con TypeScript. Nada de `any`.
- **Design system mínimo** en `components/ui` (o `/packages/ui`) con variantes, accesible (roles ARIA, foco, teclado).
- **Estado del servidor ≠ estado de la UI:** lo que viene de la API vive en TanStack Query (caché, reintentos, invalidación). El store global queda solo para estado de UI que cruza pantallas.
- **Lazy loading por ruta** (code splitting).
- **Manejo uniforme** de carga, vacío y error en cada pantalla.

```tsx
// React: features/tasks/api/useTasks.ts (keys from the feature's factory, list with useInfiniteList, 4.7)
export const useTasks = (filters: TaskFilters) =>
  useInfiniteList(tasksKeys.list(filters), "/v1/tasks", filters);

// features/tasks/pages/TasksPage.tsx (container)
export function TasksPage() {
  const { rows, isLoading, error, hasNextPage, fetchNextPage } = useTasks({});
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState error={error} />;
  return <TasksList tasks={rows} hasMore={hasNextPage} onLoadMore={fetchNextPage} />;   // presentational, no fetch
}
```

### 4.4 Cliente de API y auth en el front

- Un único cliente en `/lib/api.ts` que agrega `Authorization: Bearer <JWT>`, renueva el JWT cuando vence y traduce errores al formato estándar.
- El JWT se guarda **en memoria**, nunca en `localStorage`. La sesión larga vive en la cookie HttpOnly de Neon Auth.
- Rutas protegidas con un guard de router que redirige a login si no hay sesión.
- Tipos y esquemas de request/response se importan de `/packages/shared` (una sola fuente de verdad con el backend).
- Archivos: el front pide la URL firmada a la API y sube o descarga directo con ella.

### 4.5 Configuración y seguridad del front

- Variables `VITE_*` son **públicas** (quedan en el bundle): solo URLs y claves públicas. Ningún secreto en el frontend.
- La URL de la API y la de Neon Auth son distintas en dev y prod: el frontend las elige según `VITE_APP_ENV`, que define el `vite.config` en el build de Workers Builds (sección 8.4). No se cargan como variables de GitHub.
- Headers en `public/_headers` (Workers con archivos estáticos, mismo formato que tenía Pages): CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- SPA: `public/_redirects` con `/* /index.html 200`.
- No usar `dangerouslySetInnerHTML` / `v-html` con contenido de usuarios sin sanitizar.

### 4.6 Estándar de UI del proyecto

El playbook no fija una estética ni un sistema de diseño: cada proyecto define el suyo **antes de construir la primera pantalla**, y después todas las pantallas lo siguen. Qué hay que decidir, con opciones y criterios, una arquitectura de componentes reutilizables y la plantilla están en [`UI_STANDARD.md`](UI_STANDARD.md).

- El estándar vive en `playbook/design/UI_STANDARD.md` del proyecto (archivo del proyecto: actualizar el playbook no lo pisa). Lo define el Diseñador UX/UI; la arquitectura de componentes, el Dev Frontend; la librería de componentes y la navegación principal quedan en un ADR.
- Cubre cómo se ve (estética, tokens, librería), cómo se comporta (cuándo inline, popover, modal, modal ancho de dos o tres columnas, modal con pasos, modal de ajustes o página; sin drawers para contenido por default; navegación; listados; formularios; confirmaciones y borrado lógico; estados; responsive) y cómo se construye (capas de componentes y catálogo de patrones compuestos).
- La primera historia con pantallas no pasa a **Listo** sin el issue "Estándar de UI" en Hecho.
- Cada patrón existe una sola vez en código (`components/ui` y patrones compuestos) y las features lo componen; un caso que el estándar no cubre lo decide UX/UI y se suma al estándar en el mismo commit que lo usa.

### 4.7 Listados y selectores

El contrato de la API es el de la sección 3.1. En el front, todos los listados se resuelven igual:

- **Un solo hook o composable, `useInfiniteList`** (en `lib/`), sobre `useInfiniteQuery` de TanStack Query: pide `limit` y `cursor`, junta las tandas y expone las filas, si hay más y cómo pedir la siguiente. El tipo de la página (`{ data, nextCursor }`) se define una sola vez.
- **Scroll infinito:** el patrón de tabla pide la tanda siguiente cuando un centinela al pie entra en pantalla (`IntersectionObserver`, con margen para que llegue antes). Abajo queda siempre un botón **“Cargar más”** visible, de respaldo y para quien navega con teclado. No hay páginas numeradas ni total: se busca y se filtra. Si un listado necesita un total, va en un endpoint de conteo aparte.
- **Virtualización solo cuando hace falta:** cuando un listado llega a tener muchas filas en pantalla, el patrón de tabla dibuja solo las que se ven (por ejemplo, `@tanstack/react-virtual` o `@tanstack/vue-virtual`). Lo resuelve el patrón, no cada pantalla.
- **Detalle al abrir:** al abrir una fila se pide `GET /v1/x/:id`. Mientras llega, se muestra lo que ya trae el resumen y el resto con su estado de carga.
- **Claves de query por feature:** una fábrica por feature (`tasksKeys.list(filtros)`, `tasksKeys.detail(id)`). Las claves no se escriben a mano, y las mutaciones invalidan el listado y el detalle con ella.
- **Selectores con buscador, nunca `<select>` nativo:** un `Combobox` en `components/ui` (con shadcn/ui, `Popover` + `Command`, sobre `cmdk`; con shadcn-vue o con otra librería, su combobox con búsqueda). Con pocas opciones filtra en el navegador. Con un listado grande busca en el servidor: lo que se escribe va como `search` a `useInfiniteList` y al llegar al final pide la tanda siguiente.

---

## 5. Autenticación

### 5.1 Modelo

- **Neon Auth** (Better Auth gestionado por Neon) es el estándar: se activa en el proyecto de Neon de cada entorno y da una URL de auth por entorno (`<NEON_AUTH_URL>`). Usuarios y sesiones quedan en Neon.
- Alternativas: Better Auth propio en un Worker (`apps/api/src/workers/auth`, en `auth.<dominio>` y su Preview `dev`), o Clerk.
- Métodos: email + contraseña, magic link y/o OAuth; MFA cuando se necesite.
- **Activarlo no alcanza.** En cada proyecto (dev y prod) hay que revisar la configuración de Neon Auth, porque los valores por defecto no sirven para una app real: el método de login puede venir apagado, la lista de dominios de confianza viene vacía (Better Auth rechaza el login con `INVALID_ORIGIN`) y `localhost` puede venir permitido también en prod. Qué se configura y con qué comandos: `playbook/setup/WRANGLER_AND_NEON.md`, sección 2.1.
- **La URL de Neon Auth es pública**, no un secreto: va en `vars` del `wrangler.jsonc` (sección 8.3) y en `infra.properties`. Se lee sin credenciales de la base con `neon api /projects/<proyecto>/branches/<rama>/auth` (campos `base_url` y `jwks_url`); `neon env pull` de prod no se usa para esto, porque escribe las credenciales de prod en la máquina.

### 5.2 Flujo de login

```
1. Usuario → frontend → inicio de sesión contra <NEON_AUTH_URL>
2. Neon Auth valida credenciales → crea la sesión en Neon
3. Devuelve cookie de sesión (HttpOnly, Secure, SameSite=Lax)
4. Frontend pide un JWT de acceso corto (≤ 15 min)
5. Frontend llama a la API con  Authorization: Bearer <JWT>
6. Al vencer, el JWT se renueva usando la sesión (cookie)
7. Logout → se revoca la sesión y se borra la cookie
```

- **JWT de acceso:** firmado con clave asimétrica (EdDSA/RS256), claims mínimos: `sub`, `workspace_id`, `role`, `exp`, `iss`, `aud`. El de Neon Auth trae `sub`, `email` y `name`, pero **no** el rol ni el workspace de la app: esos salen de la base (sección 5.5).
- **JWKS** en `<NEON_AUTH_URL>/.well-known/jwks.json`, rotación por `kid`. Claves distintas en dev y prod. Con Neon Auth el JWT es EdDSA, dura 15 minutos y su `iss` y `aud` son el origen de `<NEON_AUTH_URL>` (verificado en la documentación de Neon). Si el JWT no trae `workspace_id` y `role`, la API los busca en la base.
- **Cookies mientras no hay dominio propio.** `workers.dev` está en la Public Suffix List: `<producto>-backoffice.<sub>.workers.dev` y la URL de Neon Auth (o la de la API) son **sitios distintos** para el navegador, y algunos (Safari) bloquean esa cookie de sesión por ser de terceros. Con el dominio propio (`<dominio>`, `api.<dominio>`) el problema desaparece. Si el producto necesita login antes de tener dominio, una salida es que la API reenvíe a endpoints fijos de Neon Auth (`/v1/auth/*`), y se decide con un ADR.

### 5.3 Verificación en los Workers

- Todos los Workers usan `/packages/auth-guard`, verificación local con **`jose`** (`createRemoteJWKSet` + `jwtVerify`): firma, `exp`, `iss`, `aud`.
- **Una sola variable: `NEON_AUTH_URL`**, en `vars` del `wrangler.jsonc` (raíz y `previews`). Issuer, audience y JWKS se derivan en código de esa URL: el `iss` y el `aud` son su origen y el JWKS está en `<NEON_AUTH_URL>/.well-known/jwks.json` (sección 5.2). No hay `AUTH_ISSUER`, `AUTH_AUDIENCE` ni `AUTH_JWKS_URL` aparte.
- **El JWKS se crea una vez, a nivel de módulo**, no dentro del middleware: `createRemoteJWKSet` cachea las claves entre requests del mismo isolate, y si se crea en cada request las vuelve a bajar en cada llamada.

```ts
// packages/auth-guard/index.ts
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { createMiddleware } from "hono/factory";

// One JWKS per URL, at module level: keys stay cached across requests.
const jwksPorUrl = new Map<string, JWTVerifyGetKey>();
function jwks(url: string) {
  let set = jwksPorUrl.get(url);
  if (!set) jwksPorUrl.set(url, (set = createRemoteJWKSet(new URL(url))));
  return set;
}

// Everything comes from NEON_AUTH_URL: iss and aud are its origin; the JWKS hangs off the URL.
function authDe(neonAuthUrl: string) {
  const base = neonAuthUrl.replace(/\/$/, "");
  const origen = new URL(base).origin;
  return { jwksUrl: `${base}/.well-known/jwks.json`, issuer: origen, audience: origen };
}

export const requireAuth = createMiddleware(async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (!token) return c.json({ error: { code: "unauthorized" } }, 401);
  try {
    const { jwksUrl, issuer, audience } = authDe(c.env.NEON_AUTH_URL);
    const { payload } = await jwtVerify(token, jwks(jwksUrl), { issuer, audience });
    c.set("user", { id: payload.sub!, workspaceId: payload.workspace_id as string, role: payload.role as string });
  } catch {
    return c.json({ error: { code: "unauthorized" } }, 401);
  }
  await next();
});

// Only if the JWT carries the app role (Clerk, or a self-hosted Better Auth with custom claims).
// Neon Auth does not include it: use requirePermission (section 5.5).
export const requireRole = (...roles: string[]) =>
  createMiddleware(async (c, next) => {
    if (!roles.includes(c.get("user").role)) return c.json({ error: { code: "forbidden" } }, 403);
    await next();
  });
```

### 5.4 Comunicación entre servicios

- Worker → Worker por **Service Bindings**, propagando el usuario cuando se actúa en su nombre.
- Jobs de sistema usan un rol de servicio explícito y documentado.

### 5.5 Roles y permisos (patrón)

Cuando el JWT no trae el rol de la app (Neon Auth) o un rol por usuario no alcanza, la autorización es **RBAC en la base**:

- **Tablas en `public`:** `roles`, `permissions`, `role_permissions` y `user_roles`. `user_roles.user_id` es el `sub` del JWT, **sin FK**: el rol `app_user` no lee el esquema de Neon Auth (`neon_auth`).
- **Permisos por acción**, con clave `<recurso>:<acción>` (`tasks:read`, `tasks:write`). Los que chequea el código viven en un **catálogo en código** (la fuente de verdad) y se copian a la base para asignarlos a roles. Un permiso comodín `*` lo tiene un rol de sistema `admin`, creado por una migración de datos.
- **`requirePermission(...)`** en cada ruta: carga una vez por request los permisos del usuario (unión de los de todos sus roles) y responde 403 si falta alguno. Va después de `requireAuth` y de la conexión a la base.
- **Reglas contra escalar privilegios**, en el código y con tests:
  - Nadie da ni saca permisos que no tiene (al editar un rol o al asignar roles).
  - Nadie cambia sus propios roles.
  - Los roles de sistema no se borran ni cambian sus permisos.
  - Los permisos del catálogo no se borran.
- **Admin por defecto:** cada entorno arranca con un administrador principal, creado por el pipeline y sin pasos a mano, que cambia la contraseña en su primer ingreso (sección 5.7).
- **Los roles de negocio son datos**, no código: se crean desde el backoffice cuando el relevamiento los define.
- Un solo router administra todo (`/v1/access-control`: roles, permisos, permisos de cada rol, roles de cada usuario) y `/v1/auth/me` devuelve los roles y permisos efectivos, para que el frontend arme sus menús.

```ts
// packages/auth-guard/permissions.ts
export const requirePermission = (...requeridos: string[]) =>
  createMiddleware(async (c, next) => {
    // Cached in the context: a single query per request.
    const acceso = c.get("access") ?? (await accesoDe(c.get("db"), c.get("user").id));
    c.set("access", acceso);
    const tiene = (p: string) => acceso.permissions.includes("*") || acceso.permissions.includes(p);
    if (!requeridos.every(tiene)) return c.json({ error: { code: "forbidden" } }, 403);
    await next();
  });
```

### 5.6 Protección por defecto: sesión y rutas públicas (patrón)

Es el patrón para proteger una API entera, y con ella un backoffice: **todo exige sesión salvo lo que se declara público**. Así, una ruta nueva nace protegida aunque nadie se acuerde de protegerla, y lo público es una lista corta que se revisa de un vistazo.

El playbook define **qué tiene que cumplir** la implementación. El starter (`playbook/starter/`, paso 3.4 del arranque) ya lo trae implementado con este stack; un proyecto con otro stack o que no salió del starter lo implementa con su estructura de repos. Una forma de hacerlo que ya funcionó está en [`playbook/references/protected-by-default/`](../references/protected-by-default/) (Hono en Workers, monorepo, Neon Auth). Es una referencia: se adapta, no se copia tal cual.

**Requisitos (cualquier stack, cualquier estructura).**
1. **Por defecto, todo exige sesión.** Cada ruta que expone la API, incluida una que todavía no existe, pide una sesión válida (el JWT de 5.3: firma, `exp`, `iss` y `aud` contra el JWKS).
2. **Un solo punto de control, antes de cualquier controller.** Sin sesión válida responde `401` con el formato de error estándar, sin llegar al controller ni abrir conexión a la base. Se monta una vez por servicio, no ruta por ruta.
3. **Una lista explícita de rutas públicas**, con **método + path exacto**. Nunca un prefijo ni un comodín: `/v1/auth/*` público dejaría abierto `/v1/auth/me`. Cada entrada lleva por qué es pública, y sumar una la revisa Seguridad.
4. **Lo único que queda afuera** es el health check (`GET /health`, 3.10, sin datos sensibles) y el preflight de CORS (`OPTIONS`), que se responde antes del control de sesión.
5. **Los controllers no declaran auth.** Un controller (por ejemplo, el de perfil con su CRUD REST) ya está protegido: solo suma permisos por acción (5.5) y el contexto de usuario para los datos (7.1).
6. **Un controller de auth** con las rutas de la tabla de abajo. El frontend habla solo con la API, y estas rutas reenvían a endpoints fijos del proveedor de auth (el reenvío de 5.2, con el header `Origin` del navegador para su validación de CSRF).
7. **Un test automático** que recorre todas las rutas registradas y comprueba que cada una que no está en la lista responde `401` sin token, y que la lista no nombra rutas que ya no existen. Corre en CI.
8. **En el frontend (backoffice), el mismo criterio:** un guard global del router pide sesión para toda pantalla salvo las marcadas públicas (login, registro si está abierto, recuperar contraseña). Ante un `401`, el cliente (4.4) intenta una vez renovar el JWT con `GET /v1/auth/token`; si no puede, lleva al login con la pantalla de vuelta en `?redirect=`, aceptando solo paths relativos de la misma app (nunca una URL completa: sería un redirect abierto).

| Ruta | Pública | Para qué |
|---|---|---|
| `POST /v1/auth/sign-in/email` | Sí, con rate limit (6.7) | Login: crea la sesión y devuelve la cookie (HttpOnly) |
| `POST /v1/auth/sign-up/email` | Sí, con rate limit y Turnstile (6.1) | Registro. **Cerrado por defecto**: responde `404` salvo que el producto lo abra (`AUTH_ALLOW_SIGN_UP=true`); en un backoffice las cuentas las crea un admin |
| `POST /v1/auth/sign-out` | Sí | Logout: revoca la sesión y borra la cookie |
| `GET /v1/auth/session` | Sí | Sesión actual según la cookie |
| `GET /v1/auth/token` | Sí | Canjea la cookie por el JWT corto (≤ 15 min) |
| `POST /v1/auth/password/forgot` y `/reset` | Sí, con rate limit y Turnstile | Recuperar la contraseña |
| `GET /v1/auth/me` | **No** | Usuario, roles y permisos efectivos (5.5), para que el frontend arme menús |

Las rutas de sesión son públicas para el control de sesión porque no usan el JWT: las valida el proveedor de auth con su cookie.

**Dónde vive el código.** Lo mejor es **una sola implementación compartida en runtime**: el middleware se escribe una vez y lo montan todos los servicios que exponen rutas; cada uno aporta solo su lista de rutas públicas y, el que corresponda, el controller de auth. Cómo se logra depende de la estructura del proyecto:
- **Monorepo** (la estructura de la sección 2): un paquete interno, `packages/auth-guard`, junto a `requireAuth` y `requirePermission` (5.3 y 5.5). Nunca una copia por app.
- **Multirepo:** el middleware se publica como paquete privado versionado y cada repo lo instala; si el proyecto no puede publicar paquetes, se implementa en cada repo que expone una API. En los dos casos cada repo tiene su lista y su test.
- **Otro framework u otro proveedor de auth:** cambian los nombres (un guard, un filtro, un hook por request), no los requisitos.

**Si el producto decide que la API acepte la cookie** en vez del Bearer (por ejemplo, para servir archivos a un `<img>`), es un ADR: el control de sesión valida contra el proveedor de auth y exige un `Origin` de la allowlist en todo método que escribe, por CSRF (6.8).

---

### 5.7 Admin por defecto y contraseña inicial (patrón)

Cada entorno (dev y prod) arranca con un administrador principal, y nadie lo crea a mano: **el admin por defecto es una migración**, como el resto de los datos precargados (sección 14.8). El pase a prod lo crea solo, con las demás migraciones.

**La migración del admin** (`database/migrations/<NNNN>_admin_por_defecto.sql`):
- Crea la cuenta en Neon Auth (tablas `neon_auth."user"` y `neon_auth."account"`, proveedor `credential`) con **el hash de la contraseña inicial en el formato de Better Auth**: scrypt con N=16384, r=16, p=1 y 64 bytes, guardado como `<sal hex>:<clave hex>`. Nunca la contraseña en texto plano.
- Crea su perfil en `user_profiles` con `must_change_password = true` y le asigna el rol de sistema `admin` (el que tiene el permiso `*`).
- Usa un id fijo, igual en todos los entornos.
- Es idempotente: si la cuenta o el perfil ya existen, no los toca, así que nunca pisa una contraseña ya cambiada.
- Si la base no tiene Neon Auth (el Postgres del CI, por ejemplo), no crea la cuenta y sigue con un aviso.

**La contraseña inicial se genera por proyecto, nunca viene fija.** En el arranque, **la persona** corre `npm run db:initial-admin` en su terminal. El script pide el mail del admin (uno de rol, como `admin@<dominio>`, no el de una persona), genera una contraseña aleatoria de 24 caracteres, se la muestra **una sola vez** para que la guarde en su gestor de contraseñas y escribe la migración con el hash. El agente no corre este script ni ve la contraseña: el script se niega a correr si la salida no es una terminal. Si la contraseña se pierde antes del primer ingreso, `npm run db:initial-admin -- --nueva` escribe otra migración que cambia el hash solo donde `must_change_password` sigue en `true`; donde el admin ya entró, no toca nada. Por qué así:
- **Una contraseña fija es una credencial pública.** Si el playbook o el starter trajeran una, todos los proyectos que salen de él tendrían el mismo admin, publicado en GitHub. Entre que la migración llega a prod y el primer ingreso legítimo, cualquiera podría entrar, y el cambio obligatorio le dejaría fijar su propia contraseña: se quedaría con la cuenta.
- **El hash en git es seguro solo si la contraseña es fuerte.** Con 24 caracteres aleatorios, romper el scrypt es inviable; con una contraseña de diccionario sería como tenerla en texto plano.
- **La misma migración corre en dev y en prod**, así que los dos entornos arrancan con la misma contraseña inicial. Cada uno obliga a cambiarla en su primer ingreso.
- Ni la contraseña ni una pista de ella van en comentarios, ADRs, issues o commits.

**Cambio obligatorio en el primer ingreso.**
1. Toda cuenta con `must_change_password = true` (el admin por defecto, y las que un admin da de alta con una contraseña inicial si el producto lo define así) recibe `403 password_change_required` en toda ruta protegida salvo `GET /v1/auth/me`, `POST /v1/auth/password/change` y `POST /v1/auth/sign-out`. Se controla en el mismo punto único que la sesión (5.6), no ruta por ruta, con esa lista exacta de método y path.
2. La marca vive en el perfil del usuario (tabla `user_profiles` en `public`; `user_id` es el `sub` del JWT, sin FK, como en 5.5). Como `user_roles`, no lleva RLS mientras solo guarde esta marca; si suma datos personales, va con RLS y `withUser`.
3. El frontend lo ve en `/v1/auth/me` (o en ese 403) y lleva a la pantalla de cambio de contraseña, sin dejar navegar a otra.
4. El cambio pide la contraseña actual, no acepta la misma, pone la marca en `false` y cierra las otras sesiones de esa cuenta.
5. Tests: una cuenta con la marca recibe `403` en una ruta protegida y `200` en las tres permitidas; después del cambio usa la API con normalidad; la migración del admin aplicada dos veces no duplica ni pisa nada; el hash que escribe el script coincide con un vector fijo generado por Better Auth (el test no depende de Better Auth).

**Riesgo conocido.** La migración escribe en tablas de Neon Auth y usa el formato de hash de Better Auth, que no son una API pública. Si Neon los cambia, el admin no puede entrar. Por eso, después de cada pase a prod con una migración que toque `neon_auth`, se prueba el ingreso del admin en dev, y cualquier cambio de versión de Neon Auth se revisa contra este patrón.

## 6. Seguridad de las APIs

1. **Autenticación obligatoria** por defecto: un solo control de sesión antes de los controllers y una lista corta de rutas públicas, con método y path exactos (patrón de la sección 5.6). Ninguna ruta se protege a mano una por una, y un test comprueba que todas las demás responden `401` sin token.
2. **Autorización en dos niveles:** por permiso (`requirePermission`, sección 5.5; o `requireRole` si el JWT trae el rol) y por recurso (filtro por usuario/workspace + RLS).
3. **404 en vez de 403** para recursos de otro usuario.
4. **Validación de entrada** con zod. Rechazar campos desconocidos.
5. **IDs no adivinables** (UUID v7).
6. **CORS** con allowlist de orígenes por entorno. Nunca `*` con credenciales. Dev no acepta orígenes de prod ni al revés.
7. **Rate limiting** por usuario/IP, más estricto en login y endpoints costosos.
8. **CSRF:** la API usa Bearer, no cookies. El Worker de auth valida origen. Con Neon Auth, el origen lo valida Neon Auth contra sus dominios de confianza: también cuando la API le reenvía el login (sección 5.2), por eso el reenvío pasa el header `Origin` del navegador.
9. **Headers de seguridad** en los frontends y en la API.
10. **Secretos** solo en `wrangler secret` (sección 9).
11. **Errores sin detalles internos.** El detalle va a logs.
12. **Logs estructurados** con `request_id` y `user_id`, sin tokens ni datos sensibles.
13. **Tamaños máximos** de body y archivos.
14. **Dependencias** auditadas (Dependabot con `.github/dependabot.yml`, plantilla en `playbook/setup/templates/`, + `npm audit` o `pnpm audit` en CI). Cuando la auditoría marca algo, se actualizan solo los paquetes marcados, nunca un `audit fix` masivo, y la decisión queda en un ADR.

### 6.1 Seguridad perimetral (Cloudflare)

Todo el tráfico entra por el proxy de Cloudflare antes de llegar a los Workers (frontends y API). Se configura una vez por zona y por entorno, y lo pago es siempre opcional.

| Protección | Qué hace | Plan |
|---|---|---|
| DDoS | Mitigación automática de ataques de capa 3, 4 y 7 | Incluida en todos los planes, sin configurar nada. |
| SSL/TLS **Full (strict)** | Cifra hasta el origen y valida su certificado | Gratis. Obligatorio. |
| HSTS y *Always Use HTTPS* | Fuerza HTTPS | Gratis. Obligatorio (además del header de la sección 4.5). |
| WAF: reglas personalizadas y reglas administradas gratuitas | Bloquea patrones de ataque conocidos y lo que se defina | Gratis, con límites por plan **(verificar)**. Las reglas administradas completas requieren un plan pago: opcional. |
| Rate limiting | En el borde, con reglas de Cloudflare, y en la API, con el middleware de la sección 6 | Las reglas del borde tienen límites en el plan gratis **(verificar)**. El de la API es obligatorio. |
| Bots | *Bot Fight Mode* contra bots automatizados | Gratis. El manejo avanzado de bots es pago: opcional. |
| Turnstile | Reemplazo de captcha en login, registro y formularios públicos | Gratis. Obligatorio en formularios públicos. El Worker valida el token con *Siteverify*. |

No se usa Cloudflare Access: la autenticación es Neon Auth. Los paneles internos (el backoffice) piden login con Neon Auth en la app, y la documentación interna vive en el repo (sección 12).

La configuración queda en un ADR, y la revisa el rol de seguridad.

---

## 7. Seguridad de los datos

### 7.1 Base de datos y RLS

- **Roles de base** (en cada entorno):
  - `app_owner`: dueño del esquema, solo para migraciones (lo usa el CI).
  - `app_user`: el de los Workers vía Hyperdrive. **Sin `BYPASSRLS`**, sin DDL.
  - `app_service`: jobs de sistema, permisos acotados.
- **`app_user` se crea con SQL**, nunca desde el panel de Neon ni con `neon roles create`: Neon hace a esos roles miembros de `neon_superuser`, que tiene `BYPASSRLS`, `CREATEROLE` y `CREATEDB`, y con eso RLS no protege nada. `CREATE ROLE app_user WITH LOGIN … NOBYPASSRLS`, los `GRANT` sobre `public` y los `ALTER DEFAULT PRIVILEGES` para las tablas que creen las migraciones, en cada proyecto y con otra contraseña. En prod lo corre la persona en el *SQL Editor* de Neon. El SQL completo y la verificación están en `playbook/setup/DATABASE.md`, sección 2.
- **RLS habilitado y forzado** en todas las tablas con datos de usuarios:

```sql
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks FORCE ROW LEVEL SECURITY;

CREATE POLICY tasks_by_workspace ON tasks
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid)
  WITH CHECK (workspace_id = current_setting('app.workspace_id', true)::uuid);
```

- **Contexto de usuario por transacción (Unit of Work):**

```ts
// database/withUser.ts
export async function withUser<T>(env: Env, user: AuthUser, fn: (tx: Tx) => Promise<T>) {
  return db(env).transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${user.id}, true),
                                set_config('app.workspace_id', ${user.workspaceId}, true),
                                set_config('app.role', ${user.role}, true)`);
    return fn(tx);
  });
}
```

- Sin contexto, la política no devuelve filas (deny by default).
- Alternativa: Neon puede leer el JWT directamente (Data API / driver con token). Mismo modelo.
- Políticas versionadas en migraciones y con tests (un usuario no ve datos de otro).

### 7.2 Archivos

- Autorización heredada de `files` con RLS: **mismo JWT, mismas políticas**.
- R2 privado, keys con prefijo de dueño, URLs firmadas cortas.

### 7.3 Datos sensibles

- **En tránsito:** TLS en todo (`sslmode=require` en Neon).
- **En reposo:** cifrado de Neon y R2. Campos muy sensibles cifrados en la aplicación con clave en secretos.
- **Minimización** y sin datos personales en logs.
- **Datos de prod nunca se copian a dev.** Dev usa datos de prueba (seeds).
- **Borrado de cuenta** vía cola, con auditoría (`audit_log`).
- **Backups** cifrados, en bucket privado.

---

## 8. Entornos y despliegue

### 8.1 Modelo

- **Dos entornos: dev y prod.** Cada componente tiene su versión dev y su versión prod, totalmente separadas (base, bucket, colas, secretos, claves de firma, dominios).
- **Dos ramas largas y nada más:** `develop` (dev, rama por defecto del repo) y `main` (prod).
- **Flujo:**
  - Todo se sube **directo a `develop`, sin PR**. Una rama de trabajo es opcional: si se usa, se mergea a `develop` sin PR y se borra. Los hooks locales (14.7) y el CI de cada push son la barrera; la revisión por rol (`playbook/team/CODE_REVIEW.md`) se hace una sola vez, antes del pase a prod, sobre todo lo que entró desde el último tag. Una migración nueva se prueba con los tests de base antes del push.
  - Cada push a `develop` → **despliega automáticamente a dev** (el Worker Preview `dev` de cada app, 8.3) y aplica las migraciones de dev.
  - **El único PR es `develop → main`**: lo abre `npm run release` con la versión nueva (8.7), solo cuando la persona responsable pide pasar a prod, y lo mergea ella con **merge commit** (nunca squash ni rebase: `main` y `develop` tienen que compartir historia).
  - Merge a `main` → **despliega automáticamente a prod**, migra prod, crea el tag `vX.Y.Z` y verifica prod.
- **Pasar de dev a prod = merge de `develop` a `main`.** No hay otro camino: a `main` no llega ningún otro PR ni push directo (el check `solo-desde-develop` del CI lo marca).
- Prod protegido: con GitHub Team o repo público, regla en `main` (PR obligatorio, checks en verde) y Environment `prod` con aprobación. Con el plan Free y repo privado no hay reglas de rama ni aprobadores: los checks avisan pero no bloquean, el freno es local (hooks de `.husky/` y `permissions.deny` de `.claude/settings.json`, 14.7), el acuerdo es no mergear en rojo ni pushear a `main`, y el Environment `prod` solo acepta la rama `main`.
- Un equipo con más de una persona que revisa puede sumar PRs a `develop`; es una excepción y se decide con un ADR.
- La guía paso a paso para dejar todo esto andando, con los archivos listos para copiar, es `playbook/setup/CI_CD.md`.

### 8.2 Base de datos (Neon)

- **Dos proyectos de Neon, uno por entorno:** `<producto>-prod` (rama `production`) y `<producto>-dev` (rama `dev`), para aislar credenciales, costos y Neon Auth. En `infra.properties`, `neon.project_id` es el de **prod** y `neon.dev.project_id` el de **dev**. El contexto local del CLI de Neon (`database/.neon`) apunta siempre a **dev** (sección 14.8).
- Opcional: branches efímeros de Neon desde dev para los tests (sección 10).
- **Migraciones:**
  - Se escriben en `/database/migrations` (con `npm run db:generate`) y se prueban local contra dev con `npm run db:migrate` (sección 14.8).
  - El CI las aplica con el rol `app_owner`: en dev con cada push a `develop` que las toca, y en prod en cada pase a prod, **antes** de crear el tag (8.7).
  - Siempre **compatibles hacia atrás** (expand → migrate → contract): primero agregar columnas o tablas, después usar el código nuevo, y recién en un deploy posterior borrar lo viejo.
- **Hyperdrive:** uno por entorno, apuntando a su base (con el rol `app_user`).

```bash
npx wrangler hyperdrive create <producto>-db-dev  --connection-string="$DATABASE_URL_APP_USER_DEV"
npx wrangler hyperdrive create <producto>-db-prod --connection-string="$DATABASE_URL_APP_USER_PROD"
```

Las dos URL son del rol `app_user` (sin `BYPASSRLS`), **directas** (sin `-pooler`: Hyperdrive hace el pooling) y de su proyecto. La persona las exporta en su terminal solo para crear el Hyperdrive y después las borra (`unset`): no se guardan en archivos. `playbook/setup/scripts/neon-hyperdrive.sh` las lee así y avisa si el rol no es `app_user`.

**Dev y las demás ramas usan la base de dev.** El Hyperdrive `<producto>-db-dev` va en el bloque `previews` del `wrangler.jsonc` de la api (8.3), que es lo que usan todos los Worker Previews: el `dev` de la rama `develop` y el de cualquier otra rama. La raíz, con `<producto>-db-prod`, solo la usa el deploy de `main`. Se verifica con `GET /health` de dev: tiene que decir `"env":"dev"` y la base `<producto>-dev` (sección 3.10).

### 8.3 Workers (API, auth, crons, consumers, webhooks)

Cada Worker define sus dos entornos en su `wrangler.jsonc`: **la raíz es prod** y **el bloque `previews` es dev**.

```jsonc
// apps/api/wrangler.jsonc → the HTTP Worker (those in src/workers/ have their own wrangler.<worker>.jsonc)
{
  "name": "<producto>-api",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  // The root is PROD: `wrangler deploy` uses it (main branch).
  "routes": [{ "pattern": "api.<dominio>", "custom_domain": true }],
  "vars": { "APP_ENV": "prod", "NEON_AUTH_URL": "<NEON_AUTH_URL de prod>", "SENTRY_DSN": "<DSN del proyecto api>" },
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<hyperdrive-prod-id>" }],
  "r2_buckets": [{ "binding": "FILES", "bucket_name": "<producto>-archivos" }],
  "queues": { "producers": [{ "binding": "RESUMENES", "queue": "<producto>-resumenes" }] },
  "version_metadata": { "binding": "CF_VERSION_METADATA" },
  "observability": { "enabled": true },
  "workers_dev": true,
  "preview_urls": true,
  // DEV: Worker Previews of the SAME Worker (`wrangler preview`, 8.5). On develop, the "dev" Preview.
  "previews": {
    "vars": { "APP_ENV": "dev", "NEON_AUTH_URL": "<NEON_AUTH_URL de dev>", "SENTRY_DSN": "<la misma DSN: los eventos llegan con environment dev>" },
    "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<hyperdrive-dev-id>" }],
    "r2_buckets": [{ "binding": "FILES", "bucket_name": "<producto>-archivos-dev" }],
    "queues": { "producers": [{ "binding": "RESUMENES", "queue": "<producto>-resumenes-dev" }] },
    "version_metadata": { "binding": "CF_VERSION_METADATA" },
    "observability": { "enabled": true }
  }
}
```

- **La raíz es prod y `previews` es dev.** `npx wrangler deploy` (rama `main` en Workers Builds) despliega prod. En las demás ramas, Workers Builds corre `npm run upload:preview` (`scripts/upload-preview.sh`): en `develop`, `npx wrangler preview --name dev`, que crea o actualiza el Preview `dev` (`dev-<worker>.<subdominio>.workers.dev`); en otra rama, `npx wrangler preview`, con el nombre de la rama.
- Los Previews **no heredan nada de la raíz**: `previews` declara todos sus bindings, `vars` y `version_metadata`. Cada variable o binding nuevo va en los dos lugares.
- Los Previews tienen **sus propios secretos**: `npx wrangler preview secret put <NOMBRE> --name dev`; prod, `npx wrangler secret put <NOMBRE>` (sección 9).
- Un **service binding** desde un Preview llama a la versión desplegada (prod) del otro Worker.
- Un recurso con contador (rate limiting) lleva en `previews` un `namespace_id` distinto del de prod.
- Crons: `"triggers": { "crons": ["0 3 * * *"] }` en la raíz. **Los Previews no corren crons ni consumen colas**: en dev se prueban en local (`wrangler dev --test-scheduled`). Si un cron o un consumer tiene que correr de verdad en dev, cómo se hace se decide con un ADR.
- Consumers: `"queues": { "consumers": [{ "queue": "<producto>-summaries", "max_retries": 5, "dead_letter_queue": "<producto>-summaries-dlq" }] }`.

**Comandos (los corre Workers Builds; a mano, solo si la persona lo pide):**

```bash
# Prod (la raíz): solo desde Workers Builds, en la rama main
npx wrangler deploy            --config apps/api/wrangler.jsonc
npx wrangler deploy            --config apps/api/wrangler.crons.jsonc   # otro Worker de src/workers/

# Dev: el Preview "dev" (lo publica Workers Builds en cada push a develop)
npx wrangler preview --name dev --config apps/api/wrangler.jsonc

# Logs en vivo (prod); los de dev, en Workers Logs del panel
npx wrangler tail <producto>-api

# Versiones desplegadas y vuelta atrás (8.7)
npx wrangler deployments list --name <producto>-api
npx wrangler rollback <version-id> --name <producto>-api -m "vuelta a vX.Y.Z"
```

**Recursos que se crean una vez por entorno** (`<producto>-<recurso>` en prod y `<producto>-<recurso>-dev` en dev; se anotan en `infra.properties` como `r2.bucket.prod` / `r2.bucket.dev` y `queue.<nombre>.prod` / `queue.<nombre>.dev`):

```bash
npx wrangler r2 bucket create <producto>-archivos-dev
npx wrangler r2 bucket create <producto>-archivos
npx wrangler queues create <producto>-resumenes-dev && npx wrangler queues create <producto>-resumenes-dev-dlq
npx wrangler queues create <producto>-resumenes     && npx wrangler queues create <producto>-resumenes-dlq
```

### 8.4 Frontend (Workers con archivos estáticos)

- Cada app web es un **Worker con archivos estáticos** (Workers Static Assets), no un proyecto de Pages: Cloudflare marca Pages como legacy y recomienda Workers. Un Worker por app: `<producto>-site`, `<producto>-backoffice`, `<producto>-web` (o el nombre que elija el proyecto, sección 1.2).
- Cada app tiene su `wrangler.jsonc` con el bloque `assets`:

```jsonc
// apps/backoffice/wrangler.jsonc
{
  "name": "<producto>-backoffice",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application",   // the site (several prerendered pages) uses "404-page"
    "html_handling": "auto-trailing-slash"             // /contacto sirve contacto.html
  },
  "workers_dev": true,
  "preview_urls": true,
  // Dev (Worker Previews): without its own bindings or variables the block is empty, but it must be there.
  "previews": {}
}
```

- **Sin script** (`main`): Cloudflare sirve los archivos sin ejecutar código, y esos requests son gratis y sin límite. Si hiciera falta lógica en el borde, se agrega un `main` mínimo; la lógica de negocio sigue en `apps/api`.
- `_redirects` y `_headers` van en `public/` (Vite los copia a `dist/`), con el mismo formato que en Pages: sin regex y sin comodines dentro de un segmento.
- Se conecta a **Workers Builds** como cualquier Worker, con la ficha `playbook/setup/CLOUDFLARE_WORKERS_BUILDS.md` y a mano en el panel: **directorio raíz** `apps/backoffice`, build `cd ../.. && npm ci && npm run build -w @<scope>/backoffice` (o el de pnpm de la ficha), deploy `npx wrangler deploy`, Preview command `npm run upload:preview` y **rutas a vigilar** `apps/backoffice/*`, los paquetes que usa (`packages/ui/*`, `packages/shared/*`), `package.json` y el lockfile. Wrangler es dependencia de la app, no global.
- **Ramas:** `main` → `npx wrangler deploy` (prod, `<dominio>` como custom domain del Worker); `develop` → el Preview `dev` (`dev-<producto>-backoffice.<subdominio>.workers.dev`); cualquier otra rama → un Preview con su nombre. Los Previews apuntan a la API de dev.
- **Entorno y release en el build:** Workers Builds define `WORKERS_CI`, `WORKERS_CI_BRANCH` y `WORKERS_CI_COMMIT_SHA`. El `vite.config` los convierte en `VITE_APP_ENV` (`main` → `prod`, otra rama → `dev`, fuera de Workers Builds → `local`) y `VITE_RELEASE` (el commit), con `define`. El frontend elige la URL de la API según `VITE_APP_ENV`. Ejemplo en `playbook/setup/CI_CD.md`, sección 3.4. Las variables `VITE_*` son públicas (nunca secretos).
- Rollback: `npx wrangler rollback <version-id> --name <producto>-backoffice` o desde *Deployments* en el panel del Worker (8.7).

### 8.5 CI/CD: qué hace GitHub Actions y qué hace Cloudflare

**Patrón recomendado: Cloudflare despliega, GitHub Actions valida, migra y versiona.** Así los builds y deploys no consumen minutos de GitHub Actions (que en repos privados tiene un tope mensual en el plan gratis) y cada app se despliega sola según sus rutas.

| Tarea | Quién | Cuándo |
|---|---|---|
| Lint, typecheck, tests (los de base, contra un Postgres del CI) y audit, con el caché de turbo: solo corre lo que cambió | GitHub Actions (`ci.yml`, job `checks`) | En cada push a `develop` y en el PR `develop → main` |
| Todo el monorepo, tests con base, build, `db:check`, versión nueva y dev sano en esa versión (sin el caché de turbo: el pase a prod corre todo de cero) | GitHub Actions (`ci.yml`, job `release-checks`) | En el PR `develop → main` |
| El PR a `main` sale de `develop` | GitHub Actions (`ci.yml`, job `solo-desde-develop`) | En el PR a `main` |
| Migraciones de dev (estructura y datos precargados, admin por defecto incluido) | GitHub Actions (`migrate.yml`) | En push a `develop` que toca `database/migrations/` |
| Migraciones de prod, tag `vX.Y.Z`, Release y verificación de prod | GitHub Actions (`release.yml`) | En cada merge a `main` |
| Build y deploy de cada Worker y de cada frontend | Cloudflare **Workers Builds** (integración Git) | `main` → prod (`wrangler deploy`); `develop` → Preview `dev`; otras ramas → Preview con su nombre (`npm run upload:preview`). Solo si cambian sus rutas |
| Pruebas end to end (Playwright) | GitHub Actions (`e2e.yml`) | Suite completa contra dev después de cada push a `develop` y en el PR `develop → main`, donde es check obligatorio si el proyecto tiene e2e (sección 10.1) |

Los workflows `ci.yml`, `migrate.yml`, `release.yml` y `e2e.yml`, los scripts `release.mjs`, `upload-preview.sh`, `verify-deploy.mjs` y `hours.mjs`, `HOURS.md`, y `.nvmrc`, `.github/CODEOWNERS` y `.github/dependabot.yml` están listos para copiar en `playbook/setup/templates/` (funcionan con npm y con pnpm: lo decide el lockfile). Qué hace cada uno y cómo se conecta todo: `playbook/setup/CI_CD.md`.

**Caché de turbo en el CI.** `checks` corre `turbo run lint typecheck test` sobre todo el monorepo y guarda el caché local de turbo (`.turbo/cache`) en el caché de GitHub Actions; no hace falta el caché remoto de Vercel. Turbo vuelve a correr solo las tareas cuyos archivos, dependencias o variables cambiaron desde la última corrida en verde, así que un push chico tarda lo que tarda lo que cambió, y los tests de base corren en cada push, no recién en el pase a prod. Turbo guarda solo las tareas en verde: si una corrida se cancela por un push más nuevo, o falla, la siguiente revisa lo que faltó. `TEST_DATABASE_URL` va en `env` de la tarea `test` de `turbo.json` (no en `passThroughEnv`), así una corrida sin base no se reusa como si hubiera probado contra la base. Turbo no ve la versión de Node ni los archivos de la raíz que no estén en `globalDependencies` de `turbo.json`: el starter suma ahí `eslint.config.mjs` y `.nvmrc`, y cada archivo de configuración compartido que se agregue en la raíz va ahí también. Se poda lo que se creó hace más de una semana, así que cada tanto todo vuelve a correr. `release-checks` no usa el caché: el pase a prod corre todo de cero.

**Configuración de cada Worker en Workers Builds:**
- Repo y **directorio raíz** (`apps/api`), el mismo para todos los Workers de la API: cada uno es una conexión aparte de Workers Builds que cambia solo el archivo de Wrangler.
- Rama `main` → `npx wrangler deploy` (la raíz del `wrangler.jsonc` es prod). Las demás ramas → Preview command `npm run upload:preview` (8.3). Para los Workers de `src/workers/`, los mismos comandos con `-c wrangler.<worker>.jsonc` **(verificar** que Workers Builds acepte varias conexiones con el mismo directorio raíz**)**.
- **Rutas a vigilar** (Build watch paths) de cada Worker: su carpeta, cada paquete que usa y el `package.json` y el lockfile de la raíz, como en la ficha `playbook/setup/CLOUDFLARE_WORKERS_BUILDS.md` (sección 3.1). El Worker HTTP: `apps/api/*`, `database/*` (y los demás paquetes que use), `package.json` y `package-lock.json`. `playbook/setup/scripts/cf-builds.sh` los calcula. Wrangler no configura Workers Builds: estos campos se cargan en el panel.
- Los secretos de runtime siguen en `wrangler secret` y `wrangler preview secret` (sección 9), no en el build.

**Orden y seguridad:**
- No se mergea a `main` con checks en rojo, así Cloudflare solo despliega a prod código validado. Con GitHub Team o repo público, los checks `checks`, `release-checks` y `solo-desde-develop` son obligatorios en una regla de `main`.
- Migraciones y deploys corren en paralelo, por eso **toda migración es compatible hacia atrás** (expand → migrate → contract). El código nuevo funciona con el esquema viejo y el nuevo.
- Prod: el secreto de migraciones vive en el Environment `prod` de GitHub, que solo acepta la rama `main` (y aprobación, si el plan lo permite); los deploys de prod salen solo de `main`.

**e2e (Playwright):** el workflow es la plantilla `playbook/setup/templates/.github/workflows/e2e.yml`. Corre después de cada push a `develop` (espera a que dev corra ese commit con `scripts/verify-deploy.mjs dev` y prueba contra dev) y en el PR `develop → main`. Usa el gestor que diga el lockfile y, del Environment `dev`, las variables `E2E_BASE_URL` y `E2E_USER_EMAIL` y el secreto `E2E_USER_PASSWORD`. Se copia con las demás plantillas (paso 7.1 del arranque guiado): mientras no exista `apps/e2e`, termina en verde sin probar nada. Las plantillas fijan cada action por SHA (`actions/checkout` y `actions/setup-node` v7): al actualizarlas, se cambia el SHA, no un tag como `@v4`.

**Alternativa: todo desde GitHub Actions** (cuando se necesita orden estricto migración → deploy, o pasos que Cloudflare no cubre). Mismo flujo, con `wrangler deploy` y `wrangler preview --name dev` dentro de un job, filtrando por carpetas cambiadas (`dorny/paths-filter` o Turborepo). Consume minutos de Actions.

- En los dos patrones: un deploy fallido en prod se resuelve con **rollback del Worker** (`wrangler rollback`, sea de la API o de un frontend, 8.7), nunca con un parche a mano.

### 8.6 Runbook rápido (para personas y LLM)

| Pedido | Qué hacer |
|---|---|
| "Desplegá la función X en dev" | Commit + push a `develop`. Workers Builds publica el Preview `dev`; no se sube nada a mano. |
| "Pasá a prod" | `npm run release` en `develop` (abre o actualiza el PR `develop → main` con la versión); checks en verde; la persona mergea con merge commit. `release.yml` migra prod, crea el tag y verifica prod. |
| "¿Qué versión corre en prod?" | `GET /health` de la api de prod: `version.app`. El historial, en los Releases de GitHub y en `CHANGELOG.md`. |
| "Nuevo Worker" | Crear `apps/api/src/workers/<nombre>/` y `apps/api/wrangler.<nombre>.jsonc` con prod en la raíz y dev en `previews`, completos; crear sus recursos y secretos en ambos entornos; conectarlo en Workers Builds con su directorio raíz, Preview command y rutas a vigilar. |
| "Nueva tabla" | Migración con RLS en `/database/migrations`, push a `develop` (se aplica en dev), verificar en dev, después a prod con la próxima versión. |
| "Nuevo secreto" | Ver sección 9. Cargarlo en dev (`wrangler preview secret put`) y en prod (`wrangler secret put`) antes del deploy que lo usa. |
| "Algo se rompió en prod" | Con el OK de la persona, `wrangler rollback` del Worker a la versión anterior (8.7); revisar `wrangler tail` y Sentry; arreglar en `develop` y sacar un patch. Circuito completo en 11.6. |
| "Restaurar datos" | Point-in-time restore de Neon a un branch nuevo, verificar, y recién ahí promover. |

### 8.7 Versiones y vuelta atrás

**Cada pase a prod es una versión** con versionado semántico (`vX.Y.Z`), calculada de los Conventional Commits (14.6). La versión la trae el PR, escrita en `develop` antes de abrirlo: así el build de prod ya la incluye y `/health` la puede mostrar.

- **`npm run release`** (o `pnpm release`), en `develop`, mira los commits de `develop` que no están en `main` y sube la versión: `!` o `BREAKING CHANGE` → major, algún `feat` → minor, si no → patch. La primera es 1.0.0. La escribe en el `package.json` de la raíz y en `CHANGELOG.md`, commitea `chore(release): vX.Y.Z`, pushea `develop` y abre o actualiza el PR `develop → main` con el changelog y los issues de Linear que lleva (`Fixes ABC-123`). Correrlo de nuevo antes de mergear no duplica nada.
- **El PR a `main` es donde más se valida** (job `release-checks`): versión mayor que el último tag y con su sección en el changelog; lint, typecheck, tests y build de **todo** el monorepo, con los tests de base contra un Postgres del propio CI y todas las migraciones aplicadas desde cero; `db:check`; audit; y que dev esté sano y corra esa misma versión (`scripts/verify-deploy.mjs dev`).
- **Al mergear**, `release.yml`: (1) aplica las migraciones de prod, que replican en prod la estructura y los datos precargados probados en dev, admin por defecto incluido (5.7); (2) crea el tag `vX.Y.Z` sobre el commit de `main` y el Release de GitHub con el changelog; (3) espera a que prod responda `/health` sano con esa versión, y queda en rojo si no.
- **Qué corre en prod:** `/health` (`version.app` y `version.id`). Qué trajo cada versión: los Releases de GitHub y `CHANGELOG.md`. Desde dónde volver: el tag.

**Volver prod a una versión anterior:**
1. **Rápido, sin código:** en cada Worker afectado, `npx wrangler deployments list` (desde `apps/<app>`) muestra los deploys con su fecha; el de la versión buena es el último antes del merge que rompió. `npx wrangler rollback <version-id> -m "vuelta a vX.Y.Z"` lo vuelve a poner. Se verifica con `node scripts/verify-deploy.mjs prod --version X.Y.Z`.
2. **Definitivo:** en `develop`, `git revert` de los commits que rompieron, `npm run release` (sube el patch) y PR `develop → main`. Así `main` vuelve a coincidir con lo que corre.
3. Las **migraciones no vuelven atrás** con el rollback del Worker: una versión que migró la base se arregla hacia adelante, por eso toda migración es compatible hacia atrás (8.2).

---

## 9. Manejo de secretos

- **Qué es secreto:** connection strings, claves privadas de firma de JWT, API keys de terceros, secretos de webhooks, claves de cifrado. URLs públicas (como `NEON_AUTH_URL`), nombres de recursos y el DSN de Sentry no lo son: van en `vars` del `wrangler.jsonc`.

| Secreto | Dónde | Quién lo usa |
|---|---|---|
| Secretos de runtime de cada Worker | `wrangler preview secret put <NOMBRE> --name dev` (dev, el Preview `dev`) / `wrangler secret put <NOMBRE>` (prod, la raíz) | El Worker en ejecución |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub Environments `dev` y `prod` (solo si se usa el patrón todo-desde-Actions) | El CI |
| `DATABASE_URL_MIGRATIONS` (rol `app_owner`, URL directa sin pooler) | GitHub Environments `dev` y `prod`, distinta en cada uno | El CI, solo para migrar (`migrate.yml` en dev, `release.yml` en prod) |
| URLs de la rama de dev de Neon | `database/.env.local` (lo escribe `neon env pull`), en `.gitignore` | `drizzle-kit` y los seeds en local (sección 14.8) |
| Secretos locales | `.dev.vars` por app, en `.gitignore`, con valores de **dev** | `wrangler dev` |
| Variables públicas del front | `VITE_*`, definidas en el build de Workers Builds por el `vite.config` (sección 8.4), no en GitHub | Build del frontend |
| DSN de Sentry (no es secreto) | `vars` del `wrangler.jsonc` (raíz y `previews`) en los Workers; en el build, en los frontends | Sentry |

**Reglas:**

1. Nunca un secreto en el código, en `wrangler.jsonc`, en `VITE_*` ni en logs.
2. Secretos **distintos por entorno**. Dev jamás tiene credenciales de prod.
3. El token de Cloudflare del CI tiene **permisos mínimos** (Workers, R2, Queues, Hyperdrive de esa cuenta) y no es un token personal.
4. GitHub Environment `prod`: solo acepta la rama `main`, y aprobación requerida si el plan lo permite (GitHub Team o repo público).
5. Los Workers en runtime usan el rol `app_user` (vía Hyperdrive), nunca `app_owner`.
6. **Rotación:** claves de JWT por `kid` (publicar la nueva en JWKS, firmar con la nueva, retirar la vieja); API keys de terceros al menos una vez al año o ante cualquier sospecha. Una clave o token que quedó escrito en un chat, un issue o un log se rota en el momento.
7. `.dev.vars.example` en el repo con los nombres (sin valores).
8. Secret scanning + push protection activados en GitHub (paso 3.8 del arranque guiado; se verifica con `gh api repos/<org>/<repo> --jq .security_and_analysis`).

```bash
# Cargar un secreto en ambos entornos
npx wrangler preview secret put LINEAR_API_KEY --name dev --config apps/api/wrangler.jsonc   # dev (Preview "dev")
npx wrangler secret put LINEAR_API_KEY                    --config apps/api/wrangler.jsonc   # prod (la raíz)
npx wrangler secret list                                  --config apps/api/wrangler.jsonc
```

---

## 10. Testing

**Regla: nada se sube a `develop` sin tests.** Todo cambio (feature, fix, endpoint, migración, componente) sale con sus tests en el mismo commit. Los hooks no dejan commitear ni pushear si fallan, y el CI los vuelve a correr en cada push y en el PR a `main`.

| Capa | Qué se prueba | Herramienta |
|---|---|---|
| `/packages/core` | Reglas de negocio, casos borde, errores | Vitest (unit) |
| Workers (controllers) | Rutas, validación, auth (401/403/404), contrato de respuesta | Vitest + `@cloudflare/vitest-plugin` (corre en el runtime real de Workers) |
| Colas y crons | Que el cron encola lo correcto; consumidor idempotente, ack/retry | Vitest + plugin de Workers |
| Base de datos y RLS | Migraciones aplican limpio; **un usuario no ve ni modifica datos de otro workspace**; sin contexto no hay filas | Vitest contra una rama efímera de Neon (`test:db`) |
| Storage | URLs firmadas solo para archivos propios; 404 para ajenos | Vitest + plugin de Workers |
| Frontend | Componentes de presentación, hooks/composables, formularios | Vitest + Testing Library |
| End to end | Flujos críticos: login, alta/edición/borrado del recurso principal, subida de archivo | Playwright contra dev |

- **Cobertura mínima:** 80 % en `/packages/core`, 70 % en Workers; el número exacto lo fija cada proyecto. Lo importante es que cada endpoint tenga al menos: caso feliz, input inválido, sin auth y recurso ajeno.
- **Tests de seguridad obligatorios** para todo endpoint y tabla nuevos: acceso sin token, token vencido, recurso de otro usuario/workspace.
- **Fixtures y seeds** en `/database/seeds`, nunca datos reales.
- **Mocks solo en los bordes** (APIs externas, LLMs, mails). La base y los Workers se prueban reales.
- **Bug → test primero:** todo bug arreglado agrega el test que lo reproduce.
- En CI: `turbo run test` sobre todo el monorepo con el caché de turbo, que corre solo lo que cambió, y los de base contra un Postgres del CI (sección 8.5); los e2e corren como dice la sección 10.1.

**Cómo se arman los tests de un Worker:**
- `@cloudflare/vitest-plugin` (plugin `cloudflareTest()` en `vitest.config.ts`, con el `wrangler.jsonc` de la app). Reemplaza a `@cloudflare/vitest-pool-workers`, que está deprecado. Soporta Vitest 4 y 5.
- **Hyperdrive en los tests:** el plugin toma la conexión de `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_<BINDING>` (la misma variable que `wrangler dev`). `vitest.config.ts` la setea con la URL de la base de test.
- **Base de test real, en una rama efímera de Neon:** un script (`test:db`) crea la rama desde la de dev, nunca desde prod, con `neon branches create --parent <dev> --expires-at <ahora + 1 h>`; el `globalSetup` de Vitest aplica las migraciones; al terminar, el script borra la rama. Si el proceso se corta, la rama vence sola. En CI, la URL llega como `TEST_DATABASE_URL`.
- Sin base de test, `test` corre igual: los tests de base se saltean con aviso (`describe.runIf(hayBase)`), no fallan.
- Los tests que comparten la base corren un archivo a la vez (`fileParallelism: false`) y limpian sus datos en `beforeEach`. Contra Neon, cada request abre su conexión desde la máquina: subir el `testTimeout` cuando hay base.
- **JWT de prueba:** se firman con una clave Ed25519 generada en el test (`jose`), y el JWKS se mockea con un spy sobre `fetch`. Así se prueban sin token, token vencido, `iss` o `aud` ajenos y usuarios con distintos permisos, sin llamar a Neon Auth.

### 10.1 Pruebas end to end con Playwright

**Playwright** (`@playwright/test`) es la herramienta estándar de pruebas end to end. No se suma otra (Cypress, Selenium) sin un ADR.

**Cuándo se escribe un e2e**
- Por cada flujo crítico del producto: login, alta, edición y borrado del recurso principal, pagos y subida de archivos si los hay, y lo que el spec marque como crítico.
- Cuando un criterio de aceptación solo se puede comprobar en el navegador, de punta a punta.
- Cuando un bug se vio en pantalla: el arreglo trae el e2e que lo reproduce.
- Lo que se puede probar con tests unitarios o de integración (tabla de arriba) no se prueba con e2e: son pocos, más lentos y más caros de mantener.

**Dónde viven**
```
apps/e2e/
├─ playwright.config.ts   → baseURL desde E2E_BASE_URL, navegadores, reintentos y reportes
├─ tests/<feature>/*.spec.ts
├─ fixtures/              → login guardado (storageState) y datos de prueba
└─ package.json           → scripts test y test:smoke
```
- Es un paquete más del monorepo, así Turborepo lo corre como cualquier otro.
- Los tests marcados `@smoke` son el set rápido: los flujos críticos, en pocos minutos.
- Los usuarios de prueba existen solo en dev y los crean los seeds (`/database/seeds`). Su contraseña es un secreto del Environment `dev` de GitHub.

**Cómo corren**

| Cuándo | Qué corre | Contra qué | Si falla |
|---|---|---|---|
| En local, antes del push a `develop`, si se tocó un flujo crítico | `@smoke` y los tests de ese flujo | `npm run dev` | No se pushea |
| Después de cada push a `develop` (deploy a dev) | La suite completa | Dev (`dev-<worker>.<subdominio>.workers.dev`) | Bug en Triage (`tipo:bug`, `origen:interno`, `entorno:dev`) |
| En el PR `develop → main` | La suite completa | Dev | Check obligatorio (si el proyecto tiene e2e): no pasa a prod |
| En prod | Nunca | — | Prod lo cuida Sentry (sección 11) |

- Workers Builds publica el estado de cada build como check del commit en GitHub (verificado). Después de un push a `develop`, el workflow espera a que dev esté sano (`scripts/verify-deploy.mjs dev`) y recién ahí corre contra dev.
- Dev tiene URL fija (el Preview `dev`, sección 8.3): no hace falta leer la URL de cada preview.

**Que sea rápido**
- Solo Chromium por defecto; otros navegadores, si el producto lo pide.
- Tests en paralelo (`fullyParallel`), y repartidos en shards si la suite pasa de 10 minutos.
- Un reintento en CI, con trace en el primer reintento para ver qué pasó.
- Nada de esperas fijas (`waitForTimeout`): se espera lo que ve el usuario.
- Selectores por rol y texto (`getByRole`, `getByLabel`); `data-testid` solo cuando no hay otra forma.
- Cada test crea sus propios datos y no depende de otro.

**Reglas**
- Un test inestable se arregla o se borra con su issue en Linear. Nunca se saltea ni se desactiva para poner el CI en verde.
- El reporte y los traces de los fallos quedan como artefactos del workflow durante 7 días.
- Nunca se corre contra prod ni con datos reales.
- QA escribe y mantiene los e2e (nivel Liviano) y decide cuáles son `@smoke` (nivel Estándar). El dev de frontend deja los componentes accesibles para que se encuentren por rol. En **En QA**, QA corre la suite contra dev además de verificar los criterios.

---

## 11. Observabilidad (Sentry)

**Sentry es la herramienta estándar de errores, performance y salud de releases** en frontend, Workers, colas y crons. Se complementa con Workers Logs y `wrangler tail` para logs.

### 11.1 Setup por componente

| Componente | SDK | Qué captura |
|---|---|---|
| Workers (API, auth, webhooks) | `@sentry/cloudflare` (`withSentry`) | Errores no manejados, trazas de requests, contexto de usuario |
| Consumidores de colas | `@sentry/cloudflare` | Errores por mensaje, con `queue`, `message_id` y `job_id` como tags |
| Crons | `@sentry/cloudflare` + **Cron Monitors** (`withMonitor`) | Ejecuciones fallidas, demoradas o que no corrieron |
| Frontends (Workers de estáticos) | `@sentry/react` o `@sentry/vue` | Errores de JS, performance (Web Vitals), sesiones, Session Replay |

```ts
// apps/api/src/index.ts
import * as Sentry from "@sentry/cloudflare";
export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,            // dev | prod
    release: env.CF_VERSION_METADATA?.id, // Worker version id: every deploy and every Preview is a release
    tracesSampleRate: env.APP_ENV === "prod" ? 0.1 : 1.0,
    sendDefaultPii: false,
  }),
  app,
);
```

```ts
// apps/backoffice/src/main.tsx
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.VITE_APP_ENV,
  release: import.meta.env.VITE_RELEASE,
  integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true })],
  tracesSampleRate: 0.1,
  replaysSessionSampleRate: 0.05,
  replaysOnErrorSampleRate: 1.0,
});
```

### 11.2 Releases y crash-free

- Cada deploy es un **release de Sentry**: en los Workers, el id de la versión del Worker (`CF_VERSION_METADATA.id`, el mismo de `/health` y `wrangler rollback`); en los frontends, el commit (`VITE_RELEASE`, de `WORKERS_CI_COMMIT_SHA`, sección 8.4). El `environment` es `dev` o `prod` (`APP_ENV` / `VITE_APP_ENV`); en local y en los tests Sentry no se inicializa. Los **source maps** (front y Workers) se suben en el build; el token de Sentry para subirlos es un secreto del build.
- **Release Health:** se mide **crash-free sessions** y **crash-free users** por release y por entorno (una sesión "crashed" es una con error no manejado).
- **Objetivos (SLO) por defecto:** crash-free users ≥ 99,5 % y crash-free sessions ≥ 99,9 % en prod. Cada proyecto puede ajustarlos.
- Un release nuevo que baja el crash-free por debajo del objetivo se **revierte** (`wrangler rollback`) y se investiga en dev.
- Antes de pasar a prod se revisa el crash-free y los issues nuevos del release en dev.

### 11.3 Contexto y privacidad

- Tags estándar: `environment`, `release`, `worker`, `route`, `request_id`, `workspace_id`.
- Usuario: solo `id` (`Sentry.setUser({ id })`). Sin emails, nombres ni datos sensibles (`sendDefaultPii: false`, scrubbing de headers `Authorization` y cookies).
- Session Replay con todo el texto e inputs enmascarados.
- El mismo `request_id` va en logs, en Sentry y en la respuesta de error, para correlacionar.

### 11.4 Alertas

**Todo error nuevo va a Linear**, al team del proyecto (sección 18.4): una sola alerta de Sentry, “Todo error nuevo → Linear”, crea el issue con cada error nuevo y con cada regresión, de cualquier prioridad. Linear es donde se decide qué se arregla. Las alertas de **alta prioridad**, además, avisan por **mail**.

| Alerta | Condición | Canal |
|---|---|---|
| Error nuevo o regresión en prod | Primer evento de un error, o un error resuelto que vuelve | Linear (siempre) + mail si es de alta prioridad |
| Pico de errores | Tasa de errores > umbral en 5 min | Mail (alta prioridad) |
| Crash-free bajo | Crash-free users < objetivo en el release actual | Mail (alta prioridad) |
| Cron fallido o no ejecutado | Cron Monitor en estado `error` o `missed` | Mail (alta prioridad) |
| Mensajes en DLQ | Cualquier mensaje en una dead letter queue | Mail |
| Latencia | p95 de un endpoint > umbral | Mail |

- Las alertas de dev se silencian: solo prod notifica.
- Todo error de prod llega como issue a Linear, se arregla en `develop` (con test) y se marca resuelto en el release que lo corrige. Al completar el issue en Linear, el error se resuelve solo en Sentry.

### 11.5 Logs y métricas

- Logs estructurados JSON (`level`, `msg`, `request_id`, `user_id`, `route`, `duration_ms`), sin datos sensibles.
- Workers Logs activado en prod con retención acorde al plan; `wrangler tail` para depurar en vivo.
- Métricas base: requests, errores, CPU y duración por Worker (panel de Workers), profundidad de colas, uso de Neon y R2.

### 11.6 Operación, soporte y mejora continua

Después de salir a prod, lo operan los agentes con el mismo flujo de Linear (sección 18). La persona aprueba lo de siempre (18.6): qué se arregla, el rollback y el pase a prod.

**Incidente: algo se rompe en prod**
1. **Detección.** Sentry (error nuevo, regresión, crash-free bajo, cron fallido) o el monitor de uptime de `/health` crean el issue en **Triage** con `origen:sentry` (18.4). Lo de alta prioridad avisa además por mail (11.4).
2. **Toma.** Según la prioridad que pone la persona, el agente DevOps (deploy, crons, colas, configuración) o el Dev Backend / Frontend (código) lo toma cuando pasa a **Listo**. Si lo rompió la última versión, primero se propone el rollback (`wrangler rollback`, 8.7) y lo hace el agente solo con el OK de la persona.
3. **Arreglo.** En `develop`, con el test que reproduce el error (sección 10), code review del diff, push y verificación en dev.
4. **Patch release.** `npm run release` (sube el patch) y PR `develop → main`, que mergea la persona. El merge pasa el issue a **Hecho** y el cierre en Linear resuelve el error en Sentry.
5. **Postmortem corto**, si fue severo (caída, datos afectados o rollback): un comentario en el issue con qué pasó, a quién afectó y cuánto tiempo, la causa, el arreglo y qué se cambia para que no vuelva, cada cosa con su issue.

**Soporte a usuarios**
- Los reportes desde la app (18.8) entran a **Triage** con `origen:usuario` y se ven en la vista User reports (18.9). Los que llegan por otro canal (mail, chat) los carga el agente PO con el mismo label, sin datos personales.
- El PO los agrupa, pide lo que falte y propone qué es cada uno: bug (sigue el circuito de incidentes), mejora (va a Product development) o consulta.
- La respuesta al usuario la manda la persona; el agente deja el borrador en el issue.
- Si el reporte trae `request_id` o el ID del evento de Sentry, se vincula con el error y con su log.

**Logs**
- **Workers Logs** (`"observability": { "enabled": true }` en la raíz y en `previews`): en el panel de cada Worker, se busca por `request_id`.
- **En vivo:** `npx wrangler tail <worker> --status error` (prod); los de dev, en Workers Logs del panel.
- Logs en JSON con `request_id` (11.5). El mismo `request_id` va en Sentry y en la respuesta de error: así un reporte de usuario se cruza con su log.

**Mejora continua: revisión mensual**
Una vez por mes, el agente DevOps (nivel Estándar) arma un documento de Linear “Revisión AAAA-MM” con:
- Crash-free users y sessions por release, contra el objetivo (11.2).
- Errores recurrentes y los que más usuarios afectan (Sentry), y los incidentes del mes con su tiempo de resolución.
- Tiempos del reporte de horas (18.3), si el proyecto lo lleva: dónde se fue el tiempo.
- Costos del mes por proveedor contra `playbook/architecture/COSTS.md`, y los límites de plan que están cerca (issues de Linear, minutos de build, eventos de Sentry).

De la revisión sale una lista de issues (deuda, alertas a ajustar, tests que faltan) que la persona prioriza como cualquier otro trabajo.

---

## 12. Documentación automática, ADRs y documentación pública (Notion)

**Regla: todo lo que se construye sale documentado, y la documentación se genera desde el código** para que no se desactualice. Un cambio sin su documentación no se sube a `develop`.

| Qué | Cómo se genera | Dónde queda |
|---|---|---|
| API REST | **OpenAPI 3.1 generado desde los esquemas zod** de Hono (`@hono/zod-openapi`); cada ruta declara request, respuestas y errores | `/v1/openapi.json` por Worker + página de referencia (Scalar o Swagger UI) en dev |
| Tipos y funciones de `/packages/*` | TypeDoc desde TSDoc | `/playbook/reference` |
| Esquema de base de datos | Diagrama ER y diccionario generados desde las migraciones (ej. `tbls` o equivalente) | `/playbook/db` |
| Componentes de UI | Storybook con stories de cada componente de `components/ui` | Publicado como Worker de estáticos (dev) |
| Cambios | **Changelog y versión** desde los Conventional Commits, con `npm run release` (sección 8.7) | `CHANGELOG.md`, tags `vX.Y.Z` y Releases de GitHub |
| Decisiones de arquitectura | ADRs (Architecture Decision Records), uno por decisión, en Markdown | `/playbook/adr/NNNN-titulo.md` |
| Contexto para agentes | `AGENTS.md` en la raíz y en cada app: qué es, cómo se corre, cómo se testea, cómo se despliega, enlaces a estas guías | Raíz del repo y `apps/*` |
| README por app | Propósito, endpoints o pantallas, variables de entorno, comandos | `apps/*/README.md` |
| Documentación pública (manuales, ayuda, API pública) | Escrita en Notion; la referencia de la API se arma desde el OpenAPI generado | Sitio público de Notion (ver 12.1) |

- **El CI valida la documentación** cuando el proyecto la genera: esos pasos se suman al job `checks` de `ci.yml` (OpenAPI generado sin errores, el contrato no cambia de forma incompatible sin subir la versión, TypeDoc y Storybook compilan).
- La documentación interna (`/playbook`, OpenAPI, TypeDoc, Storybook) vive en el repo y se genera en local; no se publica. No se usa Cloudflare Access: la autenticación es Neon Auth.
- **Regla para la LLM:** toda tarea termina con código + tests + documentación actualizada (TSDoc, OpenAPI, README/AGENTS.md y ADR si hubo una decisión).

### 12.1 Documentación pública en Notion

Lo que lee alguien de afuera (usuarios, clientes, integradores) **no** sale del repo. **Recomendado: Notion**, publicado como sitio público de Notion: se publica gratis y lo puede editar alguien que no toca el repo. Si el producto no tiene documentación pública, no aplica; si el proyecto prefiere otra herramienta, va un ADR y las reglas de esta sección siguen valiendo. Lo interno se queda en el repo, como dice la tabla de arriba.

| Va en el repo (interno) | Va en Notion (público) |
|---|---|
| ADRs, READMEs, `AGENTS.md`, TypeDoc, diagrama de la base, Storybook | Manuales de usuario y centro de ayuda (cómo se usa el producto, preguntas frecuentes) |
| **Spec OpenAPI generada desde zod: fuente de verdad del contrato** | Documentación pública de la API: introducción, autenticación, guías, ejemplos y referencia de endpoints |
| Changelog técnico (`CHANGELOG.md`) | Novedades para usuarios (qué cambió y cómo les afecta) |

**Cómo se relacionan.** El contrato de la API se define solo en el código: la página de Notion lo explica y lo publica, nunca lo inventa. La referencia de endpoints en Notion se arma desde el `openapi.json` generado, y si no coinciden, manda la spec y se corrige Notion. Nada interno se pega en Notion: ni secretos, ni URLs de dev, ni detalles de infraestructura.

**Cómo se publica (verificado en la ayuda de Notion).**
- Una página se publica desde *Share → Publish*. Sale en una dirección gratuita `notion.site`. Un dominio propio necesita un plan pago y un complemento aparte.
- Las subpáginas se publican junto con la página madre. Cada subpágina se puede dejar privada.
- Lo publicado se actualiza **en vivo** al editar. Por eso, un cambio grande se prepara en una subpágina privada y se pasa a la parte pública cuando el cambio llega a prod.
- La indexación en buscadores se activa a mano en el menú de publicar y puede tardar hasta cuatro semanas.
- Cualquier miembro puede publicar. Solo en el plan Enterprise el owner puede restringir quién publica.
- Despublicar baja el sitio, pero una página con “cualquiera con el link” sigue abierta. Al despublicar hay que revisar también esa opción.

**Cuenta.** Recomendado: el workspace de Notion es **de la organización**, creado con el mail de la organización y no con una cuenta personal, para que la documentación no dependa de una persona. Las personas y los agentes entran como miembros o integraciones. Así, la documentación pública no depende de una persona y nadie la pierde si cambia de cuenta. Cómo se transfiere la propiedad de un workspace que ya existe **(verificar)**.

**Quién la mantiene y cuándo.**
- **Product Owner:** dueño de los manuales y del centro de ayuda. Todo cambio visible para el usuario lleva su página preparada antes de que el PO lo acepte en dev, y publicada cuando llega a prod (Hecho).
- **Dev Backend:** cuando cambia el contrato de la API, actualiza la documentación pública de la API en Notion desde la spec, en el mismo ticket.
- **QA:** al verificar en dev, compara el manual con lo que hace el producto.
- **DevOps:** dueño del workspace: cuentas, integraciones, qué está publicado, dominio y permisos.
- El issue de Linear lleva el label `docs:publica` cuando el cambio necesita actualizar Notion. Un agente edita Notion por el conector MCP de Notion, con permiso solo sobre las páginas de documentación pública **(verificar los permisos por página)**.

### 12.2 ADRs: las decisiones quedan en el código

Los specs viven en Linear (sección 18.7), pero las **decisiones** quedan siempre en el repo, versionadas junto al código, en `playbook/adr/NNNN-titulo.md`. Un ADR se escribe aunque el spec ya exista en Linear.

**Reparto entre spec y ADR**

| | Spec (documento de Linear) | ADR (archivo en el repo) |
|---|---|---|
| Qué guarda | Qué se construye, para quién y por qué; criterios de aceptación y las piezas (issues) | La decisión tomada: contexto, opciones consideradas, decisión y consecuencias |
| Vida | Se trabaja y cambia mientras se refina y se construye | Una vez aceptado no se reescribe: si la decisión cambia, se escribe un ADR nuevo que **reemplaza** al anterior |
| Dónde | Linear, vinculado al project o issue | `playbook/adr/`, en el mismo commit que aplica el cambio |
| Enlace | Enlaza al ADR | Enlaza al spec o al issue de Linear |

**Cuándo se escribe un ADR**
- Cambia una **definición de producto**: una regla de negocio, un alcance, un modelo de datos visible para el usuario, un precio o un plan, algo que se deja de hacer.
- Cambia la **arquitectura**: una pieza de infraestructura nueva, un patrón, un servicio externo, un contrato entre componentes, una excepción a estas guidelines.
- Se toma una decisión difícil de revertir o que alguien va a querer entender dentro de un año.
- No hace falta para cambios que no deciden nada nuevo (un bug, un refactor interno, un ajuste visual).

**Cómo**
- Numeración correlativa de cuatro dígitos y título corto en minúsculas con guiones: `0007-cobro-por-workspace.md`.
- Se copia `playbook/adr/0000-template.md`.
- El agente que implementa el cambio crea o actualiza el ADR **en el mismo commit** que cambia la definición. El estado arranca en *Propuesto* y pasa a *Aceptado* cuando la persona responsable lo aprueba.
- El ADR de producto lo redacta el PO y el de arquitectura el Arquitecto, con el nivel de modelo Estándar (sección 17).
- Un ADR reemplazado no se borra: se marca *Reemplazado por NNNN*.

**Plantilla:** `playbook/adr/0000-template.md` (estado, fecha, tipo, enlace al spec o issue de Linear, contexto, opciones consideradas, decisión y consecuencias). Es la única copia: no se duplica en otro lado.

---

## 13. Integración con modelos de IA

**El proveedor y el modelo los define cada proyecto** en su documento de arquitectura. Estas guías fijan cómo se integran, sea cual sea el proveedor.

### 13.1 Patrón

- **Puerto propio:** toda llamada a un modelo pasa por `/packages/ai` (interfaz `completar()`, `embeddings()`), con un adaptador por proveedor. El core nunca importa el SDK de un proveedor.
- **Gateway:** las llamadas salen por **Cloudflare AI Gateway**: caché de respuestas, reintentos, rate limiting, logs y métricas de uso y costo por proveedor.
- **Asíncrono por colas:** todo lo que no necesita respuesta inmediata (resúmenes, clasificación, embeddings, procesamiento de documentos) va por cola. El endpoint encola, responde `202` con un `job_id` y el resultado se guarda en la base (y se avisa por realtime o polling).
- **Síncrono solo para interacción en vivo** (chat, autocompletado), con streaming y timeout.
- **Idempotencia:** cada job tiene clave (`hash(input + modelo + versión de prompt)`) para no pagar dos veces lo mismo.

```ts
// packages/ai/index.ts — interfaz propia (anti lock-in)
export interface ModeloIA {
  completar(input: { prompt: string; sistema?: string; maxTokens: number }, ctx: CtxIA): Promise<Respuesta>;
  embeddings(textos: string[], ctx: CtxIA): Promise<number[][]>;
}
// ctx: { workspaceId, userId, feature, jobId } → used for costs, limits and traces
```

### 13.2 Control de costos

- **Registro de uso:** cada llamada guarda en `ai_usage` (con RLS): `workspace_id`, `user_id`, `feature`, `proveedor`, `modelo`, tokens de entrada/salida, costo estimado, `job_id`.
- **Presupuestos y cuotas:** límite por workspace/usuario y por feature (diario y mensual). El Worker consulta la cuota **antes** de encolar o llamar; si se excede, responde `429` con un código claro.
- **Alertas** (Sentry / AI Gateway) al pasar el 80 % del presupuesto mensual y ante picos de gasto.
- **Topes duros:** `maxTokens` en toda llamada, tamaño máximo de input, lotes de embeddings, y concurrencia de la cola limitada (`max_batch_size`, `max_concurrency`).
- **Caché** de respuestas idénticas en AI Gateway y reutilización de embeddings ya calculados.
- **Modelo por tarea:** el proyecto define qué modelo usa cada feature; se usa el más chico que cumpla.

### 13.3 Seguridad y datos

- API keys de proveedores solo en `wrangler secret`, distintas en dev y prod.
- No se envían a un proveedor datos sensibles que el proyecto no haya aprobado; se minimiza lo que se manda.
- Los prompts del sistema se versionan en el repo (`/packages/ai/prompts`), con su versión en cada registro de uso.
- El texto que devuelve un modelo se trata como **input no confiable**: se valida con zod antes de guardarlo o ejecutar algo con él.
- Tests con el modelo mockeado; evaluaciones con casos reales en dev antes de cambiar de modelo o de prompt.

---

## 14. Convenciones de código y estructura de carpetas

### 14.1 Estructura completa del monorepo

Un monorepo puede tener muchas tecnologías. La regla es: **se agrupa por tipo de pieza desplegable (`apps`), código compartido (`packages`), herramientas (`tools`) y documentación (`playbook`)**, con los IDs de infraestructura en `infra.properties`; la tecnología se nota en el nombre y en el archivo de manifiesto de cada carpeta, no en la jerarquía.

```
/
├─ AGENTS.md                 → contexto para agentes: qué es el repo, comandos, reglas, links a /playbook
├─ README.md                 → cómo arrancar (setup, comandos principales)
├─ CHANGELOG.md              → una sección por versión; la escribe `npm run release` (sección 8.7)
├─ package.json              → workspaces (apps/*, packages/*, database), packageManager y scripts raíz (dev, build, test, lint, typecheck, release, db:*)
├─ package-lock.json         → el lockfile, siempre en la raíz (con pnpm: pnpm-lock.yaml y pnpm-workspace.yaml)
├─ SETUP_STATUS.md           → registro del arranque guiado (playbook/setup/GUIDED_SETUP.md)
├─ infra.properties          → IDs de infraestructura, sin secretos (se commitea)
├─ turbo.json                → pipeline de tareas y caché
├─ tsconfig.base.json        → config TypeScript compartida
├─ .editorconfig  .gitignore  .nvmrc  .env.example
├─ .husky/                   → hooks de git: pre-commit y pre-push (sección 14.7)
├─ .claude/
│  ├─ settings.json          → hooks de Claude Code (sección 14.7)
│  ├─ hooks/                 → scripts de esos hooks
│  └─ skills/<rol>/SKILL.md  → un skill por rol del equipo
├─ .github/
│  ├─ workflows/             → ci.yml, migrate.yml, release.yml y e2e.yml (plantillas en playbook/setup/templates/)
│  ├─ CODEOWNERS             → plantilla en playbook/setup/templates/
│  ├─ dependabot.yml         → plantilla en playbook/setup/templates/
│  └─ pull_request_template.md → checklist del PR develop → main (pase a prod)
├─ apps/                     → todo lo que se despliega
│  ├─ site/                  → web institucional (Worker de estáticos)
│  ├─ backoffice/            → web de gestión con login (Worker de estáticos)
│  ├─ web/                   → app web para los usuarios finales (Worker de estáticos), si el producto tiene una
│  ├─ api/                   → todo el backend: Worker HTTP + Workers de src/workers/ (sección 14.2)
│  ├─ e2e/                   → pruebas end to end con Playwright (sección 10.1)
│  └─ <servicio>-py/         → servicio en otra tecnología (ej. Python), con su propio manifiesto
├─ packages/                 → código compartido, no se despliega solo
│  ├─ core/  auth-guard/  queue/  storage/  ai/  shared/  ui/
│  └─ config/                → configs compartidas (eslint, tsconfig, tailwind, vitest)
├─ database/                 → la base: esquema, migraciones, seeds y config de Drizzle y Neon (`@<scope>/db`, sección 14.8)
├─ scripts/                  → release.mjs, upload-preview.sh y verify-deploy.mjs (sección 8) y hours.mjs (18.3); plantillas en playbook/setup/templates/
├─ tools/                    → scripts de desarrollo, generadores, seeds, CLIs internas
└─ playbook/
   ├─ guidelines/            → este documento
   ├─ team/                  → TEAM.md (roles y flujo) y CODE_REVIEW.md
   ├─ setup/                 → arranque guiado (GUIDED_SETUP.md, BOOTSTRAP_AGENT.md, GETTING_STARTED.md), guías de Cloudflare, Neon y CI/CD, plantillas y scripts de alta (buckets, colas, Hyperdrive)
   ├─ starter/               → el monorepo inicial que se copia en el paso 3.4 (STARTER.md)
   ├─ architecture/          → arquitectura del producto (parte de la plantilla README.md)
   ├─ adr/                   → decisiones (NNNN-titulo.md), plantilla en 0000-template.md
   ├─ business/              → definiciones de negocio y producto (parte de la plantilla README.md)
   └─ reference/  db/        → documentación generada
```

**Reglas de estructura:**
- Toda carpeta en `apps/` y `packages/`, y `database/`, tiene: su manifiesto (`package.json`, `pyproject.toml`, etc.), `README.md`, `AGENTS.md` corto, sus tests y, si se despliega, su config (`wrangler.jsonc`).
- Cada tecnología usa su gestor nativo (npm o pnpm para JS/TS, según el lockfile; uv para Python, etc.) pero **todas exponen los mismos comandos** vía Turborepo/scripts: `dev`, `build`, `test`, `lint`, `typecheck`, y las que se despliegan, además `deploy` y `upload:preview`. Un agente nunca tiene que adivinar cómo correr algo.
- Una app nunca importa de otra app. Lo compartido va a `packages/`.
- La base vive entera en `database/`, en la raíz, y solo la importa el código de servidor (sección 14.8). Es un workspace más (`@<scope>/db`), en la raíz y no en `packages/`.
- Los paquetes no dependen de apps. Dependencias entre paquetes en una sola dirección: `shared` ← `core` ← `db` / `ai` / `queue` / `storage` ← `apps`.
- Nada de carpetas genéricas tipo `utils/` o `helpers/` gigantes: el código vive junto a la feature que lo usa; si lo usan varias, va a un paquete con nombre claro.

### 14.2 Estructura interna de la API

Todo el backend es un solo paquete, `apps/api`, con varios Workers que se despliegan por separado.

```
apps/api/
├─ src/
│  ├─ index.ts           → Worker HTTP: crea la app Hono, middleware, monta un router por recurso
│  ├─ routes/            → un router por recurso (tasks.ts, comments.ts): el controller
│  ├─ schemas/           → esquemas zod propios (los compartidos van a packages/shared)
│  ├─ workers/           → los demás Workers, uno por carpeta, cada uno con su index.ts
│  │  ├─ crons/          → Cron Triggers: scheduler + fan-out y health check (3.2, 3.10)
│  │  ├─ consumers/      → consumidores de colas (3.3)
│  │  ├─ webhooks/       → webhooks externos (3.7)
│  │  ├─ backup/         → backup de la base a R2, desde prod fase 2 (3.8)
│  │  ├─ auth/           → solo con Better Auth propio (5.1)
│  │  └─ realtime/       → Durable Objects, si aplica (3.6)
│  └─ env.d.ts           → tipos de bindings (generados con `wrangler types`)
├─ test/                 → tests de rutas y de cada Worker
├─ wrangler.jsonc        → Worker HTTP (`<producto>-api`)
├─ wrangler.<worker>.jsonc → uno por carpeta de src/workers/: wrangler.crons.jsonc (`<producto>-crons`), wrangler.consumers.jsonc (`<producto>-consumers`)…
├─ package.json
├─ README.md  AGENTS.md
└─ .dev.vars.example
```

- Solo existen las carpetas de `src/workers/` que el producto usa.
- Un Worker de `src/workers/` no importa nada de otro ni de `routes/`; lo que comparten va a `packages/`.

### 14.3 Estructura interna de un paquete

```
packages/core/
├─ src/
│  ├─ tasks/             → un módulo por dominio
│  │  ├─ tasks.service.ts
│  │  ├─ tasks.types.ts
│  │  └─ tasks.test.ts
│  └─ index.ts           → API pública del paquete
├─ package.json
└─ README.md
```

### 14.4 Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Carpetas y archivos | `kebab-case` | `backoffice/`, `use-tasks.ts` |
| Componentes React/Vue | `PascalCase` | `TaskCard.tsx`, `TaskCard.vue` |
| Variables y funciones | `camelCase`, verbos para funciones | `createTask()` |
| Tipos e interfaces | `PascalCase` | `Task`, `CreateTaskInput` |
| Constantes y env vars | `UPPER_SNAKE_CASE` | `NEON_AUTH_URL` |
| Tablas y columnas SQL | `snake_case`, tablas en plural | `tasks.workspace_id` |
| Endpoints | sustantivos en plural, `kebab-case` | `/v1/recurring-tasks` |
| Workers | El `name` del `wrangler.jsonc`, que elige el proyecto (sección 1.2). Ejemplo: `<producto>-<app>`, o solo `<app>` si la cuenta es del producto. Dev es su Preview `dev`: `dev-<worker>.<subdominio>.workers.dev` | `<producto>-api`, `<producto>-crons` |
| Colas y buckets | `<producto>-<recurso>` en prod y `<producto>-<recurso>-dev` en dev | `<producto>-summaries-dev`, `<producto>-files` |
| Scripts de cada app | `dev`, `build`, `deploy`, `upload:preview`, `test`, `lint`, `typecheck` | `npm run build -w @<scope>/site` |
| Ramas | Solo `develop` y `main`. Una rama de trabajo opcional: `feature/`, `fix/`, `chore/` + descripción corta, que se mergea a `develop` sin PR y se borra | `feature/file-uploads` |
| Tests | junto al código, `*.test.ts` | `tasks.service.test.ts` |

- **Idioma: el código va en inglés, siempre.** Identificadores (variables, funciones, tipos, componentes), comentarios, nombres de los tests, URLs de la API, tablas, columnas, valores guardados (enums y estados), claves de permisos, nombres de archivos y ramas, y nombres de herramientas que ven otros sistemas (MCP, CLI). No es una elección por proyecto.
  - **Lo que lee la persona va en el idioma del producto:** textos de pantalla, mensajes de error, mails, URLs visibles de las webs (rutas y parámetros), manuales, ADR y documentación.
  - **Valor y etiqueta van separados:** se guarda el valor en inglés (`in_progress`) y la etiqueta en el idioma del producto vive en la definición de la opción o en el frontend. Nunca se guarda la etiqueta.
  - **Un valor en la URL visible** (`?estado=en-curso`) se traduce al valor interno en inglés en un solo lugar.
  - **Lo heredado:** si un proyecto ya tiene código o valores en otro idioma, se pasa a inglés con una migración para lo guardado; las migraciones ya subidas no se editan.

### 14.5 Estilo y calidad

- TypeScript `strict` en todo. Prohibido `any` (salvo justificado con comentario).
- Formato con **Prettier**, lint con **ESLint** (config compartida en `packages/config`). Para otras tecnologías, su estándar (Ruff para Python).
- **Husky + lint-staged**: formato, lint y typecheck en cada commit, y tests antes de cada push (sección 14.7).
- Funciones chicas, una responsabilidad, early return. Sin lógica de negocio en el borde (handlers, componentes).
- Errores con clases propias (`NotFoundError`, `ValidationError`) que el middleware traduce al formato estándar.
- Comentarios solo para el **por qué**; el **qué** lo dice el código. TSDoc en toda función exportada.
- Sin código muerto ni comentado; sin `console.log` (usar el logger).

### 14.6 Commits y Pull Requests

- **Conventional Commits:** `feat(api): agregar filtro por estado (ABC-123)`, `fix(web): ...`, `chore`, `docs`, `test`, `refactor`. El scope es la app o paquete y el commit nombra su issue de Linear. Con esto se calcula la versión y se escribe el changelog (8.7): `feat` sube el minor, `!` o `BREAKING CHANGE` el major, el resto el patch.
- **Commits chicos y de un solo tema**, directo a `develop` (8.1). El único PR es `develop → main`, lo abre `npm run release` y su título es `release: vX.Y.Z`.
- **Plantilla del PR `develop → main`** (`.github/pull_request_template.md`): `npm run release` escribe el cuerpo del PR con el changelog y los `Fixes`; la plantilla es corta y sirve de checklist del pase a prod, que la persona revisa antes de mergear:
  - Checks en verde (`checks`, `release-checks`, `solo-desde-develop` y `e2e` si el proyecto lo tiene).
  - Migraciones compatibles hacia atrás, o no hay.
  - Dev probado en esta versión.
  - Plan de vuelta atrás (8.7).
- Qué cambia, cómo se probó, docs y riesgos de cada cambio van en su issue (`playbook/team/CODE_REVIEW.md`).
- **CODEOWNERS** por carpeta (plantilla en `playbook/setup/templates/.github/CODEOWNERS`). El PR `develop → main` se mergea con **merge commit**, nunca squash ni rebase: `main` y `develop` tienen que compartir historia para que la próxima versión mire solo lo nuevo.
- Checklist antes de cada push a `develop`: lint, typecheck y tests de lo que se tocó en verde, docs, sin secretos y, si hay una migración nueva, los tests de base en verde. En dev no hay code review por cambio. Antes de `npm run release`: la revisión por rol de todo lo que entró desde el último tag, sin bloqueantes (`playbook/team/CODE_REVIEW.md`). Antes de mergear a `main`: CI verde (`checks`, `release-checks`, `solo-desde-develop`) y la persona responsable de acuerdo.

### 14.7 Control local antes de cada commit

Para no commitear código roto hay **dos controles**: uno local, en la máquina de quien hace el cambio (persona o agente), y otro en CI. El local es el primero y tiene que ser rápido: el cambio se hace, se corren lint, typecheck y los tests de lo que se tocó, y recién si pasan se commitea y se pushea a `develop`. Después GitHub Actions (sección 8.5) corre la suite completa, con base, como segundo control, y es el que manda para pasar a prod. La suite completa no se corre en local, y no se espera al CI ni al deploy de dev con la sesión frenada: se sigue trabajando y se mira al final. Si el CI de `develop` falla, se arregla enseguida, antes de seguir con otra cosa.

| Momento | Qué corre | Herramienta |
|---|---|---|
| Antes de cada commit (`pre-commit`) | Lint y formato sobre los archivos en stage; typecheck de los paquetes afectados | Husky + lint-staged + `turbo run typecheck --filter=...[origin/develop]` |
| Antes de commitear, a mano | Los tests de lo que se tocó (la suite completa la corre el CI). Con una migración nueva, también los de base, porque una migración subida no se edita: sin `TEST_DATABASE_URL` se saltean | `npm test -w @<scope>/<app>` o `npx vitest run <archivo>`; con base, `TEST_DATABASE_URL=… npm test -w @<scope>/api` |
| Antes de que un agente dé por terminado un cambio | Lint y typecheck de lo afectado; si fallan, el agente sigue hasta arreglarlo | Hook `Stop` de Claude Code |
| Cuando un agente intenta saltear los hooks | Bloquea `--no-verify`, `git commit -n` y `HUSKY=0` | Hook `PreToolUse` de Claude Code |
| Al commitear en `main` o pushear a `main` | Lo rechaza: `main` solo cambia por el PR `develop → main` | Husky (`pre-commit` y `pre-push`) + `permissions.deny` de `.claude/settings.json` para `git push … main` |
| En cada push a `develop` y en el PR `develop → main` | Lint, typecheck y tests de todo el monorepo, con base y con el caché de turbo (solo corre lo que cambió); en el PR a `main`, además, el build y los `release-checks` | GitHub Actions (`ci.yml`) |

**Archivos que vienen con el playbook**
- `.husky/pre-commit` y `.husky/pre-push`: los hooks de git. `pre-commit` corre lint-staged y el typecheck de lo afectado; `pre-push` solo bloquea los pushes a `main`. Los tests no van en `pre-push`: los corre el CI, con base, y así pushear tarda segundos.
- `.claude/settings.json` con dos hooks de Claude Code y un `permissions.deny` que les prohíbe a los agentes `git push … main` (vale para todos los que abran el repo con Claude Code):
  - `Stop` → `.claude/hooks/checks-before-finishing.sh`: si hay cambios, corre lint y typecheck de lo afectado con Turborepo (`turbo run lint typecheck --filter=...[origin/develop]`); si falla, sale con código 2 y Claude Code no deja terminar y le pasa el error al agente. Para no entrar en bucle, si ya bloqueó una vez en ese turno (`stop_hook_active`), deja pasar.
  - `PreToolUse` sobre `Bash` → `.claude/hooks/block-no-verify.sh`: si el comando saltea los hooks, sale con código 2 y Claude Code bloquea el comando.

**Configuración en el `package.json` raíz**
```json
{
  "scripts": { "prepare": "husky || true" },
  "lint-staged": {
    "*.{ts,tsx,vue,js,mjs,cjs}": ["eslint --fix", "prettier --write"],
    "*.{json,md,yml,yaml,css}": ["prettier --write"]
  }
}
```
- Se instala con `npm install -D husky lint-staged` en la raíz (con pnpm, `pnpm add -D husky lint-staged`). El script `prepare` instala los hooks solo en cada `npm install`, así que nadie tiene que acordarse. El `|| true` es obligatorio: Workers Builds instala desde `apps/<app>`, donde husky no está, y sin él el install corta con `husky: not found` y fallan los builds de todas las apps.
- Comprobar que quedaron instalados: `git config core.hooksPath` dice `.husky/_`. Si no dice nada, los hooks no corren aunque `.husky/` exista.
- En local, lo afectado se calcula con el filtro de Turborepo `--filter=...[origin/develop]` (lo que todavía no se subió). En CI se corre todo el monorepo y el caché de turbo saltea lo que no cambió (sección 8.5).
- Alternativa equivalente: **lefthook**, si el proyecto prefiere un solo archivo de configuración. Se elige uno, no los dos.

**Reglas**
- Nunca se commitea con checks en rojo, ni se usa `--no-verify` ni `HUSKY=0`. Si un hook falla, se arregla la causa; si el hook está mal, se arregla el hook en un commit aparte.
- Los hooks tienen que ser rápidos: el commit corre solo sobre lo tocado, y lo lento (la suite completa, con base) va al CI. Si un hook tarda más de un minuto, se revisa.
- El control local no reemplaza al CI: los checks de GitHub Actions siguen siendo obligatorios para pasar a prod.

### 14.8 El paquete de la base de datos (`database/`)

**Estándar:** toda la base vive en un solo paquete, `database/` (`@<scope>/db`), en la raíz del monorepo, al lado de `apps/` y `packages/`. Ahí están el cliente, el esquema, las migraciones, los seeds, la configuración de Drizzle y la de Neon. Ninguna app escribe SQL, define tablas ni guarda migraciones por su cuenta.

```
database/
├─ src/
│  ├─ client.ts          → connectDb(): Drizzle con el driver pg (node-postgres)
│  ├─ hono.ts            → withDb: la conexión por request para los Workers con Hono (`@<scope>/db/hono`; referencia en playbook/references/)
│  ├─ schema/            → una tabla o dominio por archivo (tasks.ts, workspaces.ts)
│  │  └─ index.ts        → reexporta todo el esquema (lo lee drizzle-kit)
│  ├─ repositories/      → un repository por agregado (sección 3.4)
│  ├─ pagination.ts      → cursor opaco y tanda de `limit + 1`: el único helper de los listados (sección 3.1)
│  ├─ with-user.ts       → transacción con contexto de usuario para RLS (sección 7.1)
│  ├─ health.ts          → ping(db): el `select 1` del health check (sección 3.10)
│  └─ index.ts           → API pública: connectDb, ping, withUser, esquema, repositories y tipos
├─ migrations/           → SQL generado por drizzle-kit, más las migraciones a mano (RLS, roles, extensiones)
│  └─ meta/              → journal y snapshots de drizzle-kit: se commitean, no se editan a mano
├─ seeds/                → datos de prueba deterministas (sección 15.4)
├─ scripts/              → initial-admin.ts: escribe la migración del admin por defecto (sección 5.7)
├─ test/                 → migraciones que aplican limpio y tests de RLS (sección 10)
├─ drizzle.config.ts     → esquema, carpeta de migraciones y URL de conexión
├─ neon.ts               → política de Neon como código (la crea `neon init`): se commitea. `auth: false` APAGA Neon Auth en el próximo `neon deploy`
├─ .neon                 → contexto local del CLI de Neon (org, proyecto y rama): en .gitignore
├─ .env.local            → URLs de la rama de Neon que escribe `neon env pull`: en .gitignore
├─ package.json          → "name": "@<scope>/db", scripts db:* (abajo)
├─ README.md  AGENTS.md
└─ .env.example          → solo los nombres de las variables
```

**El cliente.** Driver `pg` (node-postgres) con Drizzle. En los Workers la URL sale del binding de Hyperdrive (sección 8.2), con una conexión por request que se cierra al terminar; Hyperdrive se encarga del pooling. Fuera de Cloudflare (CI, scripts de `tools/`, seeds) se usa la URL directa de Neon.

```ts
// database/src/client.ts
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

/** Abre una conexión. En un Worker: connectDb(env.HYPERDRIVE.connectionString). */
export async function connectDb(connectionString: string) {
  const client = new Client({ connectionString });
  // On Workers, pg-cloudflare emits `error` when the socket closes with a pending read. Without a listener
  // it becomes an unhandled error on every request: after close() it is ignored; before, it is logged.
  let cerrando = false;
  client.on("error", (error) => {
    if (!cerrando) console.error(JSON.stringify({ level: "error", msg: "db_connection_error", error: error.message }));
  });
  await client.connect();
  const db: Db = drizzle({ client, schema });
  return { db, close: () => { cerrando = true; return client.end(); } };
}
```

**La conexión a la base (patrón).** Lo que tiene que cumplir cualquier implementación, con este stack o con otro:
1. **Ninguna app arma conexiones ni lee credenciales.** Lo hace un solo módulo de la base, compartido en runtime por todos los Workers del proyecto (el HTTP, los crons y los consumers).
2. **Las credenciales viven solo en Cloudflare**, en la **configuración de Hyperdrive** de cada entorno (la crea `playbook/setup/scripts/neon-hyperdrive.sh` con la URL del rol `app_user`, sección 8.2). Nunca en el código, en `vars` ni como secreto suelto de un Worker.
3. **Todos los Workers usan el mismo binding** (`HYPERDRIVE`), que en prod apunta al Hyperdrive de prod y en el bloque `previews` al de dev. La credencial se carga una vez por entorno y la comparten todos: ningún Worker tiene la suya. Los nombres fijos (el binding, el rol `app_user`, el nombre de la base) pueden ir escritos en el código; lo que da acceso, nunca.
4. **Una conexión por request**, cerrada al terminar sin demorar la respuesta (Hyperdrive hace el pool), y abierta **después** del control de sesión (5.6): sin sesión, no se abre conexión.
5. **Si falta el binding, falla con un error claro.** Nunca cae a otra URL.
6. **Fuera de Cloudflare** (CI, `tools/`, seeds), la URL sale de una variable de entorno (`DATABASE_URL_MIGRATIONS` en el CI, `database/.env.local` en local), tampoco del código (sección 9).

**Dónde vive ese módulo.** En monorepo, en este paquete: `withDb` en un subpath aparte (`@<scope>/db/hono`, para que scripts y seeds no carguen Hono), y cada Worker lo monta después del control de sesión y solo para requests con sesión (`app.use("/v1/*", onlyWithSession(withDb))`): una ruta pública, como el login, no abre conexión. En multirepo, el paquete de la base se publica como paquete privado versionado o, si no se puede, el módulo se implementa en cada repo que toca la base; en cualquier caso todos los Workers apuntan al mismo Hyperdrive del entorno. Una forma de implementarlo que ya funcionó, con Hono e Hyperdrive, está en [`playbook/references/database-connection/`](../references/database-connection/): es una referencia, se adapta al stack del proyecto.

**Quién lo importa.** Solo el código de servidor: `apps/api` (el Worker HTTP y los de `src/workers/`), los scripts de `tools/` y los seeds. Los frontends (`site`, `backoffice`, `web`) **nunca** importan `@<scope>/db`, porque corren en el navegador: leen y escriben a través de la API, y los tipos que comparten con el backend salen de `packages/shared`. Las apps lo declaran como dependencia de workspace (`"@<scope>/db": "workspace:*"`) y lo importan por su nombre, nunca por ruta. El `package.json` del paquete exporta el código fuente (`"exports": { ".": "./src/index.ts", "./hono": "./src/hono.ts" }`, con `hono` como `peerDependency`): Wrangler lo empaqueta con cada Worker, sin build propio.

**`drizzle.config.ts`.**

```ts
// database/drizzle.config.ts
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Local: reads database/.env.local (written by `neon env pull`). In CI it does not exist and the URL comes from a secret.
config({ path: ".env.local", quiet: true });

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  // Only public: Neon Auth tables (neon_auth schema) are not migrated.
  schemaFilter: ["public"],
  // Always the direct URL, without pooler: in CI the app_owner role's; locally, the dev branch's.
  dbCredentials: { url: process.env.DATABASE_URL_MIGRATIONS ?? process.env.DATABASE_URL_UNPOOLED ?? "" },
  migrations: { table: "__drizzle_migrations", schema: "drizzle" },
  strict: true,
});
```

**Scripts.** En `database/package.json`:

| Script | Comando | Para qué |
|---|---|---|
| `db:generate` | `drizzle-kit generate` | Genera la migración en SQL a partir del cambio en `src/schema/` |
| `db:custom` | `drizzle-kit generate --custom` | Migración vacía para SQL a mano (RLS, roles, extensiones, datos); se le pasa `--name <nombre>` |
| `db:migrate` | `drizzle-kit migrate` | Aplica las migraciones pendientes a la base de la URL configurada |
| `db:check` | `drizzle-kit check` | Revisa que las migraciones sean coherentes (corre en CI) |
| `db:studio` | `drizzle-kit studio` | Explorar la base de dev en local |
| `db:seed` | `tsx seeds/index.ts` | Carga los seeds (solo dev y ramas personales) |
| `db:initial-admin` | `node scripts/initial-admin.ts` | Escribe la migración del admin por defecto con el hash de una contraseña inicial aleatoria, una vez por proyecto (sección 5.7). La corre la persona en su terminal, nunca el agente: se niega a correr sin una terminal |
| `test`, `lint`, `typecheck` | los estándar | Igual que cualquier paquete (sección 14.1) |

El `package.json` raíz los expone para no tener que entrar a la carpeta: `"db:migrate": "npm run db:migrate -w @<scope>/db"`, y lo mismo con `db:generate`, `db:seed` y `db:studio` (con pnpm: `pnpm --filter @<scope>/db db:migrate`). `db:initial-admin` termina en `--` (`npm run db:initial-admin -w @<scope>/db --`) para que `npm run db:initial-admin -- --nueva` le llegue al script y no a npm.

**Cómo se hace y se aplica una migración.**
1. Se cambia el esquema en `src/schema/` y se corre `npm run db:generate` (o `npm run db:custom -w @<scope>/db -- --name rls_tasks` para SQL a mano). Las políticas RLS de una tabla nueva van en la misma migración o en la siguiente del mismo cambio (sección 7.1).
2. **Contra dev, en local:** `npm run db:migrate` aplica a la rama de `database/.env.local`, que es la rama personal o la de dev (sección 15.2). Se prueba ahí.
3. **Dev, al pushear a `develop`:** `migrate.yml` corre `db:migrate` con el secreto `DATABASE_URL_MIGRATIONS` del Environment `dev` (sección 8.5).
4. **Prod, al mergear a `main`:** `release.yml` las aplica con el Environment `prod` (que solo acepta `main`) antes de crear el tag (8.7). **Nunca se migra prod desde una máquina:** la URL de prod no existe fuera del secreto de GitHub.
5. Toda migración es compatible hacia atrás (sección 8.2) y un archivo ya pusheado a `develop` no se edita: si hay que corregir, va una migración nueva.

**Todo cambio de la base va por migración, también los datos.** Las migraciones de `database/migrations` son la única forma de cambiar la base, en cualquier entorno.
- **Nunca a mano sobre la base:** ni desde el panel de Neon, ni con `psql`, ni con un script corrido desde una máquina contra dev o prod, ni cargando datos base desde las pantallas de la app. Lo que no está en `migrations/` no existe para el próximo entorno.
- **Estructura:** tablas, columnas, índices, políticas RLS, roles de la base y extensiones.
- **Datos precargados:** lo que el sistema necesita para funcionar en cualquier entorno, prod incluido: el catálogo de permisos, el rol de sistema `admin`, los perfiles prearmados del relevamiento, la configuración base y las listas fijas. Van en una migración de datos (`db:custom`), que cumple tres cosas:
  - **Idempotente:** `INSERT … ON CONFLICT DO NOTHING` por una clave estable (`key`), nunca por un id generado.
  - **No pisa lo que la app edita después:** un perfil prearmado que se puede editar desde la app se crea una vez; la migración no lo vuelve a su valor original.
  - **Sin secretos ni datos personales:** ninguna contraseña en texto plano, token ni dato de una persona real. El admin por defecto lleva solo el hash de una contraseña aleatoria generada por el proyecto y un mail de rol (`admin@<dominio>`), no el de una persona (sección 5.7).
- **¿Migración o seed?** Si un dato tiene que estar en prod, es una migración. Los seeds son solo datos de prueba para dev y las ramas de test (sección 15.4) y nunca corren en prod.
- **De dev a prod, lo mismo.** Las mismas migraciones, en el mismo orden, corren en dev con cada push a `develop` y en prod con el merge del PR `develop → main` (8.7). Prod queda con la misma estructura y los mismos datos precargados que se probaron en dev, sin ningún paso aparte. El PR lo prueba antes: `release-checks` aplica todas las migraciones desde cero sobre una base vacía, que es lo que tendría un entorno nuevo.

**Los archivos del CLI de Neon.** `neon init` (y `neon link`) se corre **desde `database/`**, no desde la raíz, así sus archivos quedan con la base:
- `.neon`: el contexto local (organización, proyecto y rama fijada). Apunta al proyecto de **dev** (`neon init --project-id <proyecto de dev> --branch dev`): en la máquina no hay credenciales de prod. Es de cada máquina: va en `.gitignore`. El CLI lo busca hacia arriba, así que los comandos `neon` funcionan desde `database/` y sus subcarpetas; desde la raíz, se corren con `cd database`.
- `neon.ts`: la política de Neon como código (servicios como Auth o Data API y la configuración de cada rama), que se aplica con `neon deploy`: sin más flags va al proyecto de `.neon` (dev); a prod, solo con `neon deploy --project-id <proyecto de prod> --no-env-pull`, para que las URLs de prod no se escriban en `.env.local` (probado en campo; verificar los flags con `neon deploy --help`). El ejemplo de `playbook/setup/DATABASE.md` deja la rama principal sin vencimiento y las demás con 7 días. No tiene secretos: **se commitea**, porque describe la base igual que las migraciones. Tiene que estar al lado de `.neon`: el CLI no lo busca en carpetas superiores.
- `.env.local`: `neon env pull` escribe `DATABASE_URL` (con pooler) y `DATABASE_URL_UNPOOLED` (directa), de dev y con el rol dueño de la base: sirven para las migraciones y los seeds en local, **no** para Hyperdrive, que va con `app_user` (sección 8.2). Va en `.gitignore`. Lo usan `drizzle.config.ts` y los seeds; los Workers no: en local la api toma esa URL por la variable `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` (sección 15.3).
- Las dependencias que agrega `neon init` (`@neon/config`, `@neon/env`) quedan en el `package.json` de `database/`, no en el de la raíz.
- El `.gitignore` de la raíz lleva `.neon` y `.env.local` **sin barra al principio**, para que tapen esos archivos en cualquier carpeta. `.env.local` de la raíz sigue siendo solo para el token de Cloudflare del modo automatizado (`playbook/setup/CLOUDFLARE_AUTOMATION.md`); las URLs de la base van en el de `database/`.

**Reglas.**
- Una sola fuente del esquema: `src/schema/`. No se crean tablas desde el panel de Neon ni con SQL suelto fuera de `migrations/`.
- La base se toca solo con los roles de la sección 7.1: las migraciones con `app_owner`, los Workers con `app_user` (vía Hyperdrive).
- Si el proyecto tiene más de una base, cada una es su propio paquete en la raíz (`database-<nombre>/`, `@<scope>/db-<nombre>`) con la misma estructura, y se suma a los workspaces.

---

## 15. Desarrollo local

**Objetivo: clonar el repo y tener todo corriendo con pocos comandos**, sin tocar datos ni secretos de prod. Lo de la base sigue la sección 14.8 y el ejemplo armado de `playbook/setup/DATABASE.md`, sección 7.

### 15.1 Requisitos

- Node (versión en `.nvmrc`), npm (o pnpm, si el lockfile del repo es de pnpm), Git y el CLI de Neon (`neon`). Wrangler va como dependencia del repo, no global. Para otras tecnologías, su gestor (ej. uv para Python).
- Acceso al proyecto de Neon de **dev**. Nunca credenciales de prod en la máquina.

### 15.2 Primer arranque

```bash
git clone <repo> && cd <repo>
npm install                  # también instala los hooks de git (prepare: husky || true)
cd database                  # una vez por máquina: vincular con el proyecto de Neon de DEV
neon init -y --no-agent-setup --org-id <org> --project-id <proyecto de dev> --branch dev --services postgres --package-manager npm
neon env pull                # escribe database/.env.local (en .gitignore)
cd ..
npm run db:migrate           # migraciones contra la rama de database/.env.local
npm run db:seed              # datos de prueba
npm run dev                  # levanta los frontends y la api (Turborepo)
```

- Los scripts `db:*` viven en `database/` y el `package.json` raíz los expone (sección 14.8).
- `npm run dev -w @<scope>/<app>` levanta una sola app.
- La base local es la rama `dev` de Neon. Si alguien necesita aislarse (una migración que rompe), usa una rama personal creada desde dev y la borra al terminar; cómo apuntar `.env.local` a esa rama **(verificar con `neon env pull --help`)**.

### 15.3 Cómo corre cada pieza en local

| Pieza | Local |
|---|---|
| Frontend | `vite dev`. Fuera de Workers Builds, `VITE_APP_ENV` es `local` y el frontend apunta a la API local (`http://localhost:8787`) (sección 8.4) |
| api | `npm run dev -w @<scope>/api` corre `scripts/dev.mjs`: `wrangler dev` con `APP_ENV=local` y la conexión de la base por variable (`DATABASE.md`, sección 7). `GET /health` responde `"env":"local"` |
| Otros Workers | `wrangler dev -c wrangler.<worker>.jsonc`, un puerto por Worker. Los Service Bindings se resuelven entre los `wrangler dev` que corren en la misma máquina |
| Base de datos | `wrangler dev` no usa el Hyperdrive real: toma la conexión de `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` (`CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_<BINDING>`), con la URL directa de `database/.env.local`, o sea dev |
| R2 y Colas | Simulados localmente por Wrangler (datos en `.wrangler/state`, se borran sin riesgo) |
| Crons | Se disparan a mano: `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"` (con `wrangler dev --test-scheduled`) |
| Auth | Neon Auth del proyecto de **dev**, con `allow_localhost` activado solo en dev (`playbook/setup/WRANGLER_AND_NEON.md`, sección 2.1). No hay un Worker de auth propio; los usuarios de prueba son los de dev |
| Sentry | No se inicializa en local |
| Modelos de IA | Mock por defecto; llamada real solo con una variable explícita y la key de dev |

### 15.4 Datos de prueba

- Seeds en `/database/seeds`, deterministas y versionados: usuarios de prueba (uno por rol) y datos de ejemplo, solo para dev y las ramas de test. Se cargan con `npm run db:seed`.
- Lo que tiene que existir en prod no es un seed: los perfiles, los permisos y la configuración base van por migración (sección 14.8), y el admin por defecto también (sección 5.7).
- Los tests con base usan una rama efímera creada desde dev (`npm run test:db`, sección 10).
- **Nunca se copian datos de prod a local ni a dev.**

### 15.5 Reglas

- `.dev.vars`, `.env.local` y `.neon` están en `.gitignore`; solo se commitean los `.example` con los nombres.
- Las ramas personales de Neon se borran cuando no se usan.
- Lo que funciona en local tiene que funcionar igual en dev: si algo requiere un paso manual, se automatiza en `tools/` y se documenta en el README.

---

## 16. Reglas para la LLM

1. No crear un Worker por endpoint: agregar rutas al controller del recurso.
2. No poner lógica de negocio en handlers, colas, crons ni componentes: va en `/packages/core` (back) o en hooks/composables (front).
3. No importar bindings de Cloudflare fuera de los adaptadores.
4. Todo endpoint nuevo queda protegido por el control de sesión (patrón de la sección 5.6). Para hacerlo público se suma a la lista de rutas públicas con método, path exacto y justificación, y lo revisa Seguridad.
5. Todo acceso a datos de usuario pasa por `withUser`.
6. Toda tabla nueva con datos de usuario: RLS habilitado, forzado y con política, en la misma migración.
7. Todo input se valida con zod, con esquemas compartidos en `/packages/shared`.
8. Archivos solo con URLs firmadas emitidas por la API.
9. Trabajo pesado o masivo: por cola. Los crons solo encolan.
10. Mensajes de cola idempotentes, con IDs y contexto.
11. Todo cambio de la base, estructura y datos precargados, solo por migración versionada (idempotente si carga datos) y compatible hacia atrás. Nunca a mano sobre la base.
12. Nada de secretos en código, `vars`, `VITE_*`, logs ni respuestas.
13. Todo Worker nuevo declara prod en la raíz y dev en `previews`, cada uno con todos sus bindings (los Previews no heredan nada).
14. Nunca desplegar a prod a mano: prod solo por merge a `main`.
15. Ninguna contraseña en texto plano ni fija en el repo: el admin por defecto va en una migración con el hash de una contraseña aleatoria generada por el proyecto (5.7) y cambia la contraseña en su primer ingreso.
16. En el front: organizar por feature, componentes de presentación sin fetch, datos del servidor con TanStack Query, JWT solo en memoria. Todo listado sigue el patrón de las secciones 3.1 y 4.7: cursor opaco, resumen en la lista y detalle por `GET /:id`, `useInfiniteList` con scroll infinito, y selectores con buscador, nunca `<select>` nativo.
17. Todo cambio sale con tests (sección 10): caso feliz, input inválido, sin auth y recurso ajeno como mínimo. Un flujo crítico nuevo o cambiado sale con su e2e de Playwright (sección 10.1).
18. Todo Worker y el frontend se inicializan con Sentry, con `environment` y `release`; nunca se envían datos personales.
19. Todo cambio sale documentado: rutas en OpenAPI vía zod, TSDoc en funciones públicas, README/AGENTS.md actualizados y ADR si hubo una decisión de producto o de arquitectura (regla 27).
20. Toda llamada a un modelo de IA pasa por `/packages/ai` y AI Gateway, registra su uso y respeta la cuota; lo que no es interactivo va por cola.
21. Respetar la estructura de carpetas, nombres y Conventional Commits de la sección 14; toda app o paquete nuevo nace con README, AGENTS.md, tests y los comandos estándar.
22. Todo lo nuevo tiene que poder levantarse en local con `npm run dev`; si necesita un paso manual, se automatiza en `tools/`.
23. Ante una pieza nueva de infraestructura o un cambio a estas guías: proponer y esperar aprobación.
24. Elegir el modelo según la sección 17: entender con un nivel alto, implementar en piezas chicas con el nivel más liviano que alcance, y escalar ante fallas o ambigüedad.
25. Todo trabajo vive en un issue de Linear (sección 18): se toma solo si está en Listo, cada commit lleva su ID, y al cerrar se deja el comentario de cierre con commits, resumen y nivel de modelo. Excepción: los arreglos rápidos pedidos directo al agente (sección 18.3). Si el proyecto registra tiempo (recomendado si se facturan horas), la sesión deja sus comentarios `⏱ Tiempo` en el issue a medida que avanza, uno por tramo, no solo al final (sección 18.3).
26. La documentación pública (manuales, ayuda, API pública) va en Notion (recomendado) y la interna en el repo (sección 12.1). Todo cambio visible para el usuario o al contrato de la API sale con su página de Notion actualizada, y Notion nunca contradice la spec OpenAPI.
27. Los specs de producto y técnicos los escriben el PO y el Arquitecto en nivel Máximo, cuando se los pide, como documentos de Linear vinculados al project o issue (sección 18.7). La persona solo los revisa y aprueba.
28. Todo cambio de definición de producto o de arquitectura deja un ADR en `playbook/adr/` (sección 12.2), creado o actualizado en el mismo commit que aplica el cambio, aunque el spec ya esté en Linear. El ADR enlaza el spec o issue de Linear, y el spec enlaza el ADR.
29. Nunca commitear sin lint, typecheck y tests en verde en local (sección 14.7). No usar `--no-verify` ni `HUSKY=0`: si un hook falla, se arregla la causa. Antes de dar por terminado un cambio, los checks locales tienen que pasar.
30. No construir pantallas sin el estándar de UI del proyecto (sección 4.6). Usar los patrones compuestos que existen en vez de reimplementarlos; si el estándar no cubre el caso, elevarlo al Diseñador UX/UI antes de inventar uno.

---

## 17. Uso de modelos por responsabilidad

Qué modelo usa cada rol y en qué fase del trabajo. Se definen **niveles**, no versiones: los nombres de modelo cambian, el criterio no. Cada proyecto puede ajustar el modelo concreto de cada nivel en su arquitectura.

### 17.1 Niveles

| Nivel | Cuándo | Modelo de referencia hoy |
|---|---|---|
| **Máximo** | Entender un pedido ambiguo o grande, arquitectura, decisiones irreversibles, revisión de seguridad, bugs difíciles. | El modelo más capaz disponible (hoy, la familia **Fable**). |
| **Estándar** | Planificar, escribir specs y diseño técnico, implementación no trivial, code review. | **Sonnet** (o un modelo de razonamiento fuerte de propósito general). |
| **Liviano** | Piezas chicas y bien especificadas, tests, refactors acotados, documentación, triage de tickets, tareas repetitivas. | **Haiku** (o Sonnet si la pieza pide un poco más). |

> El nivel Máximo consume los límites del plan mucho más rápido que el resto. Se usa donde un error sale caro, no por defecto. Si el límite está cerca, se baja al modelo de razonamiento más fuerte que quede disponible.

### 17.2 Regla de uso

1. **Primero se entiende, después se construye.** Definir qué hay realmente en el pedido (alcance, riesgos, criterios de aceptación) se hace con nivel Máximo o Estándar según la complejidad.
2. **El que planifica corta en piezas chicas.** El plan entrega tareas acotadas, con contexto, archivos y criterios de “terminado”, para que un modelo más simple las pueda implementar.
3. **Se empieza liviano y se escala.** Cada pieza arranca en el nivel más bajo que razonablemente la resuelve. Se sube un nivel si falla dos veces, si aparece ambigüedad o si la pieza resultó tocar estructura o seguridad.
4. **La revisión no baja de nivel.** El code review usa al menos el mismo nivel que la implementación; seguridad y cambios de esquema o auth se revisan en nivel Máximo.
5. **Se registra.** El comentario de cierre del issue indica qué nivel se usó en implementación y revisión cuando se salió del default de esta tabla.

### 17.3 Default por rol y fase

| Rol | Definir / diseñar | Implementar / producir | Revisar |
|---|---|---|---|
| Product Owner | Máximo (pedido nuevo o ambiguo) · Estándar | Estándar (historias y criterios) | Estándar |
| Diseñador UX/UI | Estándar | Estándar · Liviano (variantes, specs de componentes) | Estándar |
| Arquitecto | Máximo | Estándar (ADRs, docs) | Máximo (cambios estructurales) |
| Dev Frontend | Estándar (plan de la feature) | Liviano (componentes chicos) · Estándar (estado, flujos complejos) | — |
| Dev Backend | Estándar (plan de la feature) | Liviano (rutas, handlers acotados) · Estándar (colas, auth, integraciones) | — |
| Dev de Datos | Estándar (diseño de esquema) | Estándar (migraciones y RLS) | Máximo (RLS y migraciones irreversibles) |
| QA | Estándar (estrategia de pruebas) | Liviano (casos y tests e2e) | Estándar (verificación de criterios) |
| Revisor de Seguridad | — | — | Máximo |
| DevOps | Estándar (pipelines, entornos) | Liviano (configs, runbooks) | Estándar |
| Code Reviewer | — | — | Estándar · Máximo (cambios grandes o de estructura) |

---

## 18. Gestión del trabajo con Linear

La configuración paso a paso (workspace, estados, labels, GitHub, Sentry y MCP) está en `playbook/setup/GETTING_STARTED.md`.

Linear es donde vive todo el trabajo: qué se pidió, quién lo tomó, en qué estado está, qué commits lo resolvieron y en qué versión llegó a prod. Está pensado para una empresa de una sola persona o un equipo muy chico: la persona responsable del producto decide y aprueba, y los “miembros del equipo” son los 10 roles de `playbook/team/TEAM.md`, ejecutados por agentes. Si algo no quedó en un ticket, no pasó.

> Capacidades de Linear y Sentry verificadas en su documentación en diciembre de 2026. Lo marcado **(verificar)** no se confirmó y se revisa antes de depender de eso.

### 18.1 Estructura del workspace

| Pieza de Linear | Cómo se usa acá |
|---|---|
| **Workspace** | Recomendado: **uno por proyecto independiente** (un producto propio, un cliente, un emprendimiento aparte), para que cada uno quede limpio y se pueda entregar o cerrar solo. Cada uno arranca en el plan Free y se factura por separado. |
| **Teams** | Uno solo por workspace. Los roles **no** son teams: se marcan con labels `rol:*`, porque un issue pertenece a un solo team. |
| **Repos** | Un workspace puede conectar varios repos y organizaciones de GitHub (por ejemplo front y back separados). |
| **Projects** | Una feature o épica con objetivo y fecha (ej. “Onboarding v1”). Agrupa los issues de todos los roles que la construyen y guarda sus specs (18.7). El trabajo que no es de una feature (CI, infraestructura, deuda técnica, el issue semanal de ajustes rápidos) no lleva project: va suelto en el team, con su label `tipo:` (18.5). |
| **Cycles** | Ventanas de 1 semana por team. Lo que entra al cycle es lo que se compromete esa semana. |
| **Triage** | Bandeja de entrada de todo lo que llega de afuera del flujo: ideas sueltas, pedidos y bugs de Sentry. Nada se trabaja desde Triage. |
| **Vistas** | Tres vistas estándar de workspace, **Product development**, **User reports** e **Incidentes** (18.9). Además, las que sumen valor: por `rol:*`, Triage, lo que espera aprobación humana y por *Delegate* para ver lo que tiene cada agente. |

**Por qué se recomienda un workspace por proyecto.** Los proyectos independientes no comparten personas, specs ni tablero, así que separarlos mantiene cada uno limpio y deja crecer o cerrar uno sin tocar a los otros. Lo que se resigna:
- No hay un tablero unificado entre workspaces: cada proyecto se mira en el suyo.
- Los planes pagos son por workspace (Linear factura los usuarios de cada workspace): si dos proyectos necesitan plan pago, se pagan los dos.
- Una organización de GitHub se puede conectar a **un solo** workspace de Linear (verificado). Los repos de proyectos distintos tienen que vivir en organizaciones de GitHub distintas. Cómo aplica esto a repos de una cuenta personal de GitHub **(verificar)**.
- Si más adelante dos proyectos se juntan, se migran a un mismo workspace.

Plan: el Free alcanza para arrancar (miembros ilimitados, 2 teams, hasta 250 issues, plataforma de agentes y acceso por MCP). Este proceso genera muchos issues (cada pieza es un ticket, más los incidentes y los reportes), así que el límite de 250 se llena rápido: archivar los cerrados y pasar a un plan pago cuando se acerque. Si los issues archivados cuentan para ese límite **(verificar)**.

### 18.2 Estados del flujo

El team configura estos estados (Linear permite estados propios por team, dentro de sus categorías).

**Nombres.** En estos documentos los estados se nombran en español; en Linear se crean con el nombre en inglés, que es el que lee y escribe el agente por MCP y el que usan los diagramas del README. Siempre es esta equivalencia:

| En los docs | En Linear | Categoría en Linear |
|---|---|---|
| Triage | `Triage` | Triage |
| Idea | `Backlog` | Backlog |
| En refinamiento | `Refinement` | Backlog |
| Listo | `Todo` | Unstarted |
| En curso | `In Progress` | Started |
| En revisión | `In Review` | Started |
| En QA | `In QA` | Started |
| Hecho | `Done` | Completed |
| Descartado | `Canceled` | Canceled |

| Estado | Quién lo mueve | Qué significa | Nivel de modelo (sección 17) |
|---|---|---|---|
| Triage | Entra solo | Llegó algo y nadie lo miró. | — |
| Idea | PO | Se aceptó mirarlo, todavía sin definir. | — |
| En refinamiento | PO (+ UX/UI y Arquitecto si hace falta) | Se escribe el spec en Linear (18.7), con criterios de aceptación, diseño y plan, y se corta en piezas chicas. | Máximo |
| **Listo** | **Humano** (aprobación) | Definido y aprobado: un agente lo puede tomar. | — |
| En curso | El agente que lo toma, con el MCP | Se está implementando, con commits locales sobre `develop` (8.1). | Liviano, se escala si falla |
| En revisión | El agente autor, con el MCP, al pushear a `develop` | Checks locales en verde y pusheado (una migración nueva, con los tests de base). El code review por rol se hace todo junto antes del pase a prod (CODE_REVIEW.md). | Igual o mayor que el de implementación |
| En QA | El agente autor, con el MCP, con la revisión sin bloqueantes | Desplegado en dev y revisado; QA verifica los criterios y el PO acepta. Aceptado, sigue acá hasta llegar a prod, con el comentario de aceptación del PO. | Estándar / Liviano |
| Hecho | La integración de GitHub, con el merge del PR `develop → main` que lo lleva (`Fixes ABC-123`) | **En prod.** Nadie lo mueve a mano antes del merge a `main`. | — |
| Descartado | **Humano** | No se hace. Se deja el motivo en un comentario. | — |

Automatizaciones con GitHub (verificado): un issue se vincula a un PR por su ID en el nombre de la rama, en el título o descripción del PR o en un commit con palabra mágica (`Fixes ABC-123`). Las reglas se cambian por team en *Settings → Issues → Rules → Pull request and commit automations*, y Linear tiene reglas por rama destino (verificado). Como a `develop` se sube sin PR (8.1), no hay regla de merge que mueva a **En revisión** ni a **En QA**: esos dos estados los mueve el agente con el MCP de Linear (o la persona). Si una regla de commits de Linear lo hace sola en la rama por defecto **(verificar)**, se configura así. La regla que sí se configura es la del PR `develop → main`: `npm run release` lista en él `Fixes ABC-123` por cada issue que lleva, y su merge a `main` los pasa a **Hecho**. No se usan issues de GitHub: Linear es la fuente única, y GitHub se conecta solo para vincular commits y el PR `develop → main`. Cómo conectarlo paso a paso está en `playbook/setup/GETTING_STARTED.md`, paso 4.

### 18.3 Cómo un agente toma y cierra un ticket

1. Solo toma issues en **Listo**, del cycle actual, con el label `rol:*` de su rol.
2. Al tomarlo: lo mueve a **En curso** y se lo asigna o delega. Trabaja sobre `develop`; cada commit nombra el issue (`feat(api): login (ABC-123)`).
3. Si el issue es grande, no lo implementa entero: crea sub-issues chicos y vuelve a dejar el padre en refinamiento.
4. Si aparece ambigüedad de producto, comenta y lo devuelve al PO; si es estructural, al Arquitecto. No adivina.
5. Con los checks locales en verde, commitea, pushea a `develop`, lo pasa a **En revisión** y, cuando QA puede verificarlo en dev, a **En QA**. El code review por rol se hace todo junto antes del pase a prod (CODE_REVIEW.md), y lo bloqueante se arregla antes de abrir el PR `develop → main`. QA verifica en dev y el PO acepta; el issue sigue en En QA hasta que el PR `develop → main` lo lleva con `Fixes ABC-123` y su merge lo pasa a **Hecho**.
6. Al terminar su parte deja un **comentario de cierre** en el issue:

```
Cierre · rol: <rol> · modelo: <Máximo | Estándar | Liviano>
Qué se hizo: <2-3 líneas>
Commits: <hashes en develop>
Tests: <qué se agregó o corrió>
Tiempo: <inicio> → <fin> (<duración>)   ← si el proyecto registra tiempo
Pendiente / riesgos: <o "nada">
```

Linear guarda la fecha de cada cambio de estado, así que el tiempo real se puede reconstruir del historial del issue; el comentario lo deja legible sin abrirlo. Linear no tiene registro de horas propio **(verificar)**: el tiempo se informa en el comentario.

**Registro de tiempo (recomendado si facturás horas o querés saber cuánto cuesta cada feature).** Si el proyecto lo adopta, el tiempo se registra sobre la marcha, no solo al final. Cada vez que el agente cierra un avance sobre un issue (un commit, un paso del issue) o lleva más o menos una hora de trabajo, venga el pedido de Claude Code o de Linear, deja en el issue un comentario de una línea con el tiempo de ese tramo:

```
⏱ Tiempo: 40m · 14:10–14:50 · presencia: 12m · sesión del AAAA-MM-DD · sesión: <nombre corto> · rol: <rol> · <qué se hizo en ese tramo>
```

- **Horario del reloj, no estimado.** Inicio y fin del tramo, en la hora del proyecto (`date +%H:%M`). El inicio es el ⏱ anterior de esa sesión o el mensaje que pidió el trabajo: si la sesión se corta sin aviso, lo hecho ya quedó registrado, y nada se cuenta dos veces.
- **Sin tiempos muertos.** No cuentan la máquina suspendida ni las esperas sin trabajo (un test colgado, esperar el CI o el deploy). Si hubo un corte, van varios horarios (`17:14–17:18, 17:44–17:57`) y el tiempo es su suma.
- **Presencia:** el tiempo de la persona en ese tramo, que sale de `npm run hours -- --span 14:10-14:50`: sus mensajes en esa sesión, desde 2 minutos antes de cada uno, uniendo los que están a 15 minutos o menos.
- **Sesión:** un nombre corto y fijo, el mismo en todos sus ⏱. Con varias sesiones en paralelo, cada una registra su tramo, y un tramo va en un solo issue (si tocó varios, va en el principal y los otros lo nombran sin ⏱).

Los arreglos rápidos sin issue llevan su ⏱ en el issue semanal, a medida que se hacen.

**Tres cifras, no una.** Con varias sesiones en paralelo, sumar tramos no dice cuánto tiempo pasó. El reporte da tres: la **presencia** (el tiempo de la persona), el **neto** (el tiempo de reloj con alguna sesión trabajando: la unión, lo que corre en paralelo cuenta una vez) y el **bruto** (el trabajo de cada sesión, sumado). `npm run hours` (plantilla `scripts/hours.mjs`) las calcula por día, semana y mes desde los registros locales de las sesiones de Claude Code (`~/.claude/projects/`), con parámetros fijos (pausa máxima 15 minutos, 2 minutos antes de cada mensaje) para que se puedan comparar en el tiempo. Lo que no deja registro local, como las sesiones de claude.ai, se anota por día en `scripts/hours-extra.json`. Los ⏱ siguen haciendo falta: dicen en qué issue se fue el tiempo.

**Reporte de horas** (si se registra tiempo): un documento de Linear del team, “Reporte de horas”, con los totales y las tres cifras por semana y por mes (y por día, plegado). Se actualiza reemplazando todo su contenido con la salida de `npm run hours -- --md --person <nombre>`, cuando la persona lo pide o al cerrar la semana: los datos están en su máquina, no se actualiza solo. El detalle (formato, cómo cargar un tramo que faltó, el cálculo y sus límites) está en `HOURS.md`, que el arranque copia de las plantillas.

**Arreglos rápidos sin issue.** Si se pide un ajuste o arreglo rápido directo al agente, sin issue, se anota a medida que se hace en un único issue semanal de ajustes rápidos, suelto en el team y sin project (label `tipo:chore`): una línea por cambio con su commit, agrupadas por tema.

Cómo trabaja el agente con Linear:
- **Local (default):** Claude Code corriendo en la máquina propia, con el servidor MCP de Linear conectado, lee el issue, cambia estados y comenta. Lo que hace queda a nombre de la cuenta con la que se conectó el MCP; por eso el comentario de cierre siempre dice el rol. El servidor es el `linear` del `.mcp.json` del repo, autenticado en el workspace del proyecto; el conector de Linear de claude.ai admite un solo workspace por cuenta, así que no se usa para el proyecto. Antes de escribir en Linear, el agente confirma con `get_workspace` que está en el workspace de `linear.workspace` (`infra.properties`); si no coincide, no escribe y avisa.
- **En la nube (desactivado por defecto):** Linear tiene un agente de código propio y agentes de terceros que pueden tomar un issue y abrir un PR, pero consumen créditos de IA aparte. Por defecto se dejan apagados, igual que las automatizaciones de Linear que gastan créditos: el trabajo lo hacen los agentes locales, y los estados los mueven el agente con el MCP (En curso, En revisión, En QA) y la integración de GitHub (Hecho, con el merge a `main`). Se habilitan únicamente si la persona responsable lo decide.

### 18.4 Bugs: de Sentry a Linear

**La integración (verificado en la ayuda de Linear y de Sentry).**
- Se activa en Linear, en *Settings → Workspace → Integrations → Sentry*, y conecta una organización de Sentry por workspace. Solo funciona con Sentry en la nube y con teams públicos de Linear.
- Desde un issue de Sentry se crea un issue de Linear (con la descripción completada con los datos del error) o se vincula uno existente.
- El estado sincroniza de Linear a Sentry: cuando el issue de Linear se completa, los issues de Sentry vinculados se resuelven solos. Si se reasigna en Linear, también cambia el asignado en Sentry cuando los mails coinciden.
- Los issues vinculados muestran el ícono de Sentry en las listas y tableros, con link al error.

El flujo:
1. **Alerta → issue (verificado).** Una regla de alerta de Sentry con la acción *Linear* crea el issue sola, con team, label, prioridad y asignado elegidos en la regla. La configuración recomendada es **una sola alerta por organización**, “Todo error nuevo → Linear”: se dispara con cada issue nuevo y con cada regresión, de **todos** los proyectos y de cualquier prioridad, con el label `origen:sentry` (la acción deja elegir uno solo; verificado en diciembre de 2026). Todo lo que crea Sentry es un **incidente**: el label `origen:sentry` lo manda a la vista **Incidentes** y lo saca de Product development (18.9). Linear es la herramienta central donde se decide qué se arregla; las alertas de alta prioridad, además, avisan por mail (sección 11.4). Crear una alerta sobre todos los proyectos requiere ser Owner o Manager de la organización de Sentry; si no, se conecta cada proyecto. Detalle en `playbook/setup/GETTING_STARTED.md`, paso 5.
2. **Triage humano.** La persona responsable mira Triage y decide: descartar, dejarlo para después o pedir el arreglo.
3. **Análisis y arreglo (beta, verificado).** Con el *Sentry Agent for Linear* instalado, se asigna el issue a Sentry o se comenta `@sentry` y Sentry corre su análisis de causa raíz (Seer) y puede proponer el arreglo. Con la ejecución automática **apagada**, el agente pide confirmación con botones antes de correr: ese es el clic de aprobación. Hay un interruptor para que abra el PR solo cuando el arreglo está listo.
4. **El arreglo pasa por el flujo normal.** Lo implementa en `develop` un agente `rol:back` / `rol:front` partiendo del análisis, y sigue code review del diff, CI y QA como cualquier cambio (circuito completo en 11.6). Si el agente de Sentry abrió un PR, se toma como propuesta: el arreglo se trae a `develop` por el flujo normal y ese PR se cierra. Nada llega a prod sin el merge humano a `main`.

Requisitos: el agente de Sentry está en beta, no funciona con Sentry autoalojado y lo instala un owner, manager o admin de Sentry. Si Seer requiere un plan pago de Sentry **(verificar)**.

### 18.5 Labels y plantillas

Labels (de workspace, para compartirlas entre teams):
- `rol:` po, ux, arquitecto, front, back, datos, qa, seguridad, devops, review.
- `tipo:` feature, bug, deuda, chore, idea.
- `origen:` sentry, usuario, interno.
- `area:` una por módulo o app del producto (ej. `area:pagos`), definida en la arquitectura de cada proyecto.
- `entorno:` dev, prod (sobre todo en bugs).
- `modelo:` maximo, estandar, liviano (solo cuando se sale del default de la sección 17).
- `necesita:` aprobacion, seguridad, arquitectura.
- `docs:publica` cuando el cambio necesita actualizar la documentación pública en Notion (sección 12.1).
- `producto:` uno por producto, si no se usa un project de larga duración.

Plantillas de issue:
- **Idea:** qué problema resuelve, para quién, cómo se sabría que funcionó.
- **Historia:** historia de usuario, link al spec (18.7), criterios de aceptación testeables, diseño (link), roles que intervienen y revisores obligatorios.
- **Bug:** qué pasa, qué debería pasar, link al issue de Sentry, entorno, release y pasos para reproducir.
- **Tarea técnica:** objetivo, archivos o módulos, criterio de terminado, nivel de modelo sugerido.

### 18.6 Aprobaciones humanas

Los agentes ejecutan; la persona responsable decide. Sin su aprobación explícita (mover el estado o mergear el PR `develop → main`) no se pasa:

| Puerta | Qué aprueba |
|---|---|
| Idea / Refinamiento → **Listo** | El spec en Linear: que esto se construye, con este alcance y estos criterios. |
| Infraestructura nueva o cambio a estas guidelines | Regla 22 de la sección 16; queda en un ADR. |
| Bug de Sentry → arreglo | Correr el análisis y el arreglo (botón del agente de Sentry o mover a Listo). |
| `develop → main` | El pase a producción: pedir `npm run release` y mergear el PR. |
| **Descartado** | Que algo no se hace. |

Los agentes no mueven nada a **Listo**, no cierran como **Descartado**, no revisan su propio cambio y no mergean a `main`.

### 18.7 Specs en Linear

Los specs viven como **documentos de Linear**, pegados al project o al issue que definen. No van en Notion (que es solo para lo público, sección 12.1) y no viven solo en el repo.

**Así avanza el desarrollo.**
1. La persona responsable pide algo (una feature, un cambio, un proyecto nuevo).
2. El agente escribe el spec y lo sube él mismo como documento de Linear, vinculado al project o al issue, en **En refinamiento**.
3. La persona lo lee, comenta en el documento y, cuando está conforme, mueve el issue a **Listo**. Esa es la aprobación.
4. Los agentes implementan las piezas del spec (18.3) y siguen el flujo de 18.2 hasta prod.

**Quién los escribe.** Los agentes, cuando la persona responsable lo pide:
- **Spec de producto:** el Product Owner.
- **Spec técnico:** el Arquitecto, cuando el pedido toca estructura.
- Ambos se escriben en nivel **Máximo** (sección 17), porque definen todo lo que viene después.

El agente publica el documento en Linear por la integración (el servidor MCP de Linear permite crear y editar documentos), lo vincula al project o al issue y deja el issue en **En refinamiento**. La persona responsable no escribe specs: los lee, comenta en el documento y aprueba moviendo el issue a **Listo** (sección 18.6). Linear guarda el historial de versiones de cada documento, así que los cambios posteriores quedan registrados.

**Dónde va cada cosa.**
- El documento de Linear es el spec vivo: qué se construye, para quién y con qué criterios.
- Las decisiones que salen del spec, de producto o de arquitectura, se registran como **ADR** en el repo (`playbook/adr/`, sección 12.2), en el mismo commit que las aplica. El spec enlaza el ADR y el ADR enlaza el spec.
- El contrato de la API sigue siendo la **spec OpenAPI** generada desde el código (sección 12). El spec técnico describe qué endpoints hacen falta, y los commits que los implementan son los que definen el contrato real.
- Cada issue que nace del spec lo referencia con `@` en su descripción, y sus commits nombran el issue (sección 18.2). Así se puede ir del spec al código y volver.
- `playbook/business/` queda para la definición estable del producto (visión, glosario, reglas de negocio). Los specs de cada feature no se duplican ahí.

**Plantilla de spec** (se guarda como plantilla de documento en Linear):
1. **Problema:** qué pasa hoy, a quién le pasa y por qué importa.
2. **Alcance:** qué entra en esta entrega.
3. **Fuera de alcance:** qué no se hace ahora, a propósito.
4. **Criterios de aceptación:** verificables, en formato Dado / Cuando / Entonces.
5. **Notas técnicas:** solo en el spec técnico. Workers, tablas, colas, contratos de API, riesgos y ADRs relacionados.
6. **Preguntas abiertas:** lo que falta decidir y quién lo decide.
7. **Piezas:** los issues chicos en los que se corta, cada uno con su rol y su nivel de modelo.

### 18.8 Feedback desde el producto (buena práctica, opcional)

Cada proyecto decide si lo implementa. La recomendación es que uno de los canales de bugs y mejoras sea el **propio frontend del producto**: un botón de “Reportar un problema / Sugerir una mejora” que crea el issue directo en Linear.

- **Cómo:** el frontend manda el reporte a un endpoint del backend (un Worker con `requireAuth` y rate limit). El Worker crea el issue en el estado **Triage** con la API de Linear (GraphQL). La clave de la API de Linear es un **secreto del Worker** (sección 9): nunca va en el frontend.
- **Qué se guarda:** labels `tipo:bug` o `tipo:idea` y `origen:usuario`. Del contexto técnico van la pantalla, la versión, el navegador y el `request_id` o el ID del evento de Sentry si lo hay, para cruzarlo con el error.
- **Privacidad:** el issue lleva lo mínimo para entender el reporte. Nada de mails, nombres, documentos ni datos del usuario más allá de un ID interno; si hace falta contactarlo, se busca por ese ID en el sistema. El texto del usuario se trata como dato no confiable.
- **Quién lo procesa:** el agente PO revisa Triage, agrupa duplicados y propone qué pasa a Idea o a refinamiento. La persona responsable aprueba, como siempre, moviendo a **Listo**.
- Qué permisos mínimos necesita la clave de la API de Linear para solo crear issues **(verificar)**.

### 18.9 Vistas estándar

Todo proyecto arranca con tres vistas, para separar lo que se construye de lo que reportan los usuarios y de lo que se rompe en producción. Son vistas **de workspace** (no personales ni de un team), así aparecen para todos en la sección *Views*, y usan layout **Board** por estado.

| Vista | Descripción de la vista | Filtro | Display |
|---|---|---|---|
| **Product development** | “Specs cargadas para el desarrollo y la evolución del producto.” | Labels **do not include** `origen:usuario` ni `origen:sentry` (specs, features, mantenimiento) | Todas las columnas visibles, incluidas Backlog e In Review. |
| **User reports** | “Proviene del canal de soporte; lo carga y reporta el usuario.” | Labels **include** `origen:usuario` | Done oculto (*Completed issues: None*) y columnas vacías visibles. |
| **Incidentes** | “Crashes y errores automáticos detectados por Sentry.” | Labels **include** `origen:sentry` | Done oculto (*Completed issues: None*) y columnas vacías visibles. |

La descripción va en el campo *Description* de cada vista, con ese texto, para que quien la abra sepa de dónde sale lo que ve: lo que el equipo carga como spec (Product development), lo que reporta el usuario por soporte (User reports) y lo que detecta Sentry solo (Incidentes).

**Incidentes.** Es la corrección de lo que se rompe: la estabilidad del producto en producción, separada del desarrollo de producto.
- **Qué entra:** todo lo que crea Sentry (sección 18.4), es decir errores nuevos y regresiones de cualquier proyecto: excepciones, respuestas 500, timeouts de la base, fallas del health check y de los crons. Si un error de producción se detecta por otro lado, se vincula a su issue de Sentry o lleva el mismo label.
- **Cómo se etiqueta:** la alerta “Todo error nuevo → Linear” pone `origen:sentry` al crear el issue. La acción de Linear en Sentry deja elegir un solo label: si hay que elegir, va `origen:sentry`, porque es el que separa la vista. No hace falta etiquetar a mano.
- **No se mezcla:** un incidente no aparece en Product development, aunque su arreglo pase por el mismo flujo (code review, CI, QA). Si el análisis muestra que hace falta una feature o un cambio de diseño, se abre un issue aparte en Product development y se vinculan.
- **Lo que reportan los usuarios** sigue en User reports, aunque sea un bug: Incidentes es solo lo que detecta el monitoreo.

Cómo crearlas: *Views › New view* → nombre y descripción (la de la tabla) → filtro *Labels* (include o do not include `origen:usuario` y `origen:sentry`, según la tabla) → *Display*: Board, *Show empty columns* → *Save to: Workspace*. Si el proyecto usa otros labels para los reportes de usuarios o para lo que llega de Sentry (por ejemplo `reporte-usuario` e `incidente`), se usan esos en las tres vistas, y la alerta de Sentry pone el de incidentes.

---

## 19. Pendientes a confirmar

- Límites exactos de Cron Triggers por plan.
- Plan y costos de Neon a la escala esperada.
- Límites vigentes de minutos de GitHub Actions y de builds de Cloudflare por plan.
- Cada proyecto declara en su arquitectura: monorepo o repos separados, y patrón de CI/CD.
- Proveedor y modelos de IA por proyecto, con su presupuesto y cuotas.
- Plan de Sentry según volumen de eventos y replays; objetivos de crash-free por proyecto.
- Plan de Linear cuando el límite de issues del plan Free no alcance.
- Plan de Notion y si se usa dominio propio para la documentación pública.
- Puntos marcados **(verificar)** en todo el playbook: en estas guidelines y en casi todos los documentos de `playbook/setup/` y `playbook/architecture/`. Se buscan con `grep -rn "(verificar" playbook`.
