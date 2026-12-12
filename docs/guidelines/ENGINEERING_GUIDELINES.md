# Engineering Guidelines

> Metodología de desarrollo y baseline técnico **genérico y reutilizable** para productos web (frontend + backend) sobre Cloudflare + Neon.
> Define **infraestructura, patrones de diseño, frontend, autenticación, seguridad, entornos y despliegue**. No define la arquitectura de ningún producto: eso va en un documento aparte de **Arquitectura del producto**, que se apoya en este.
> Se copia tal cual a cada proyecto nuevo. Es contexto para personas y para cualquier LLM que construya: si algo no está acá, se propone y se aprueba antes de sumarlo.
> Alcance actual: **solo web** (sin apps móviles ni desktop).

Versión 7 · 12/12/2026

---

## Índice

1. Infraestructura
2. Principios
3. Patrones de diseño (backend)
4. Frontend (React / Vue)
5. Autenticación
6. Seguridad de las APIs
7. Seguridad de los datos
8. Entornos y despliegue
9. Manejo de secretos
10. Testing
11. Observabilidad (Sentry)
12. Documentación automática
13. Integración con modelos de IA
14. Convenciones de código y estructura de carpetas
15. Desarrollo local
16. Reglas para la LLM
17. Pendientes a confirmar

---

## 1. Infraestructura

### 1.1 Componentes

| Capa | Componente | Rol |
|---|---|---|
| Frontend | React o Vue (Vite, TypeScript) en Cloudflare Pages | SPA. Preview automático por rama. |
| Dominio y DNS | Cloudflare Registrar + DNS | Dominio y DNS en el mismo lugar. Proxy activo (WAF, TLS). |
| API / backend | Cloudflare Workers + Hono | TypeScript. Un Worker por recurso o dominio. |
| Comunicación interna | Service Bindings | Worker → Worker sin pasar por internet. |
| Tareas programadas | Cron Triggers | Declarados en el repo. |
| Procesos en segundo plano | Cloudflare Queues | Productor/consumidor, reintentos, dead letter queue. |
| Base de datos | Neon (Postgres) | pgvector, RLS. Una base de **dev** y una de **prod**. |
| Conexión a la base | Hyperdrive | Pool y caché de conexiones desde Workers. Uno por entorno. |
| Autenticación | Better Auth en un Worker (o Neon Auth, basado en Better Auth) | Usuarios y sesiones en Neon. Emite JWT firmados. Alternativa gestionada: Clerk. |
| Storage | Cloudflare R2 | API S3. Buckets privados, uno por entorno. |
| Realtime (si hace falta) | Durable Objects + WebSockets | Única pieza fuertemente atada a Cloudflare. |
| Código y CI/CD | GitHub + GitHub Actions | Push → checks → migración → deploy automático. |
| Secretos | Wrangler secrets + GitHub Environments | Nunca en el repo. |
| Observabilidad | Sentry + Workers Logs | Errores, performance, crash-free por release, alertas. Logs estructurados (JSON). |
| IA | Proveedor a definir por proyecto, vía Cloudflare AI Gateway | Caché, logs, costos y límites de las llamadas a modelos. |
| Mails | A definir por proyecto (ej. Resend) | |

### 1.2 Entornos

Dos entornos, **dev** y **prod**. Nada en el medio. Detalle en la sección 8.

| | dev | prod |
|---|---|---|
| Rama de Git | `develop` | `main` |
| Frontend | Pages, rama `develop` → `dev.<dominio>` | Pages, rama `main` → `<dominio>` |
| Workers | `wrangler deploy --env dev` (`<worker>-dev`) | `wrangler deploy --env prod` (`<worker>`) |
| API | `api-dev.<dominio>` | `api.<dominio>` |
| Auth | `auth-dev.<dominio>` | `auth.<dominio>` |
| Base | Neon `<app>-dev` | Neon `<app>-prod` |
| Storage | Bucket R2 `<app>-dev` | Bucket R2 `<app>-prod` |
| Colas | `<cola>-dev` | `<cola>` |
| Secretos y claves de firma | Propios de dev | Propios de prod |
| Desarrollo local | `wrangler dev` + `vite dev` contra un branch personal de Neon creado desde **dev** (sección 15) | — |

### 1.3 Estrategia de repositorios

Cada proyecto declara en su documento de arquitectura si va con **monorepo** o con **repos separados**. Estas guías definen el criterio y las reglas de cada opción; el proyecto elige.

| Criterio | Monorepo | Repos separados |
|---|---|---|
| Las apps son de un mismo producto y comparten tipos, contratos de API o componentes | ✔ | |
| Lo mantiene un mismo equipo, o agentes de IA que necesitan ver todo junto | ✔ | |
| Un cambio suele tocar front, back y base a la vez (un solo PR) | ✔ | |
| Productos de clientes distintos, con accesos o ciclos de vida distintos | | ✔ |
| Una pieza se reutiliza en varios productos como librería versionada | | ✔ (publicada como paquete) |
| Equipos distintos con permisos distintos sobre cada parte | | ✔ |

**Default: monorepo por producto.** Un producto = un repo con todas sus apps (sistema, web institucional, Workers, migraciones). Productos distintos = repos distintos.

Beneficios del monorepo:
- Tipos, esquemas zod y contratos de API compartidos sin publicar paquetes: si cambia un Worker, el front que lo consume falla en el mismo PR y no en producción.
- Una sola versión de dependencias y una sola config de lint, TypeScript y CI.
- Cambios atómicos: front + back + migración en un solo PR.
- Un solo lugar para estas guías (`AGENTS.md` y `/docs` en la raíz) y para el contexto de los agentes.

Reglas del monorepo:
- **Deploy por carpeta:** cada app se despliega solo cuando cambian sus archivos o los paquetes que usa (sección 8.5). Un commit en la web institucional no redespliega el sistema.
- Workspace con pnpm workspaces + Turborepo (caché y ejecución solo de lo afectado).
- Las apps no importan archivos internos de otras apps; comparten solo por `/packages/*`.

Reglas de repos separados:
- Contratos de API versionados (OpenAPI o un paquete `contracts` publicado) para que front y back no se rompan sin aviso.
- Estas guías se referencian desde un repo central versionado (submódulo o link a una versión fija), no se copian a mano.

### 1.4 Estructura del monorepo (resumen; detalle en la sección 14)

```
/apps
  /web            → frontend React o Vue (Pages)
  /site           → web institucional (Pages), si el producto tiene una
  /auth           → Worker de autenticación
  /api-<recurso>  → un Worker por recurso (controllers)
  /crons          → Worker(s) con Cron Triggers
  /consumers      → Worker(s) consumidores de colas
  /webhooks       → Worker(s) de webhooks externos
  /realtime       → Durable Objects (si aplica)
/packages
  /core           → lógica de negocio pura (sin Cloudflare)
  /db             → cliente, repositorios, migraciones, políticas RLS
  /auth-guard     → middleware de verificación de JWT y permisos
  /queue          → interfaz encolar/consumir
  /storage        → interfaz de archivos (R2/S3)
  /shared         → tipos, esquemas zod, errores (compartido con el frontend)
  /ui             → componentes de UI reutilizables (opcional)
/.github/workflows → CI/CD
```

Gestor de paquetes: **pnpm workspaces**. Cada Worker en `apps/*` tiene su `wrangler.jsonc`.

### 1.5 Límites y costos

- **Workers gratis:** 100.000 requests/día, 10 ms de CPU por request (esperar a la base o a una API no cuenta). Si se pasa, el request falla.
- **Sentry:** plan gratis para arrancar; el volumen de eventos, trazas y replays define el plan.
- **Workers pago (5 USD/mes):** 10 M requests incluidos, más CPU, Queues y más Cron Triggers. Pasar apenas haya usuarios reales.
- **Neon:** arranca gratis; plan Launch por uso.
- **R2:** 10 GB gratis, sin costo de salida.
- **Pages:** 500 builds/mes en el plan gratis.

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
| Resource Controller | Un Worker por recurso (3.1) |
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

### 3.1 API REST y controllers

- **REST orientado a recursos:** `GET /v1/tareas` · `GET /v1/tareas/:id` · `POST /v1/tareas` · `PATCH /v1/tareas/:id` · `DELETE /v1/tareas/:id`
- **Un Worker por recurso o dominio** (el "controller"), con todas sus rutas adentro. Nunca un Worker por endpoint.
- **Worker propio para:** webhooks, crons, consumidores, auth, y lo que tenga dependencias pesadas o permisos distintos.
- **Hono** como router: estándar Web, corre en Workers, Deno, Node y Bun.
- **Contrato:** JSON, códigos HTTP estándar, errores con formato único (`{ error: { code, message } }`), paginación por cursor, versionado `/v1`.
- **Validación** con zod antes de llegar al core. Los esquemas viven en `/packages/shared` y los usa también el frontend.
- **Handlers finos:** validan, llaman al core y responden.

```ts
// apps/api-tareas/src/index.ts
import { Hono } from "hono";
import { requireAuth } from "@pkg/auth-guard";
import { zValidator } from "@hono/zod-validator";
import { TareaInput } from "@pkg/shared/schemas";
import * as tareas from "@pkg/core/tareas";

const app = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>().basePath("/v1");
app.use("*", requireAuth);

app.get("/tareas", async (c) => c.json(await tareas.listar(c.get("user"), c.env)));
app.get("/tareas/:id", async (c) => c.json(await tareas.obtener(c.get("user"), c.req.param("id"), c.env)));
app.post("/tareas", zValidator("json", TareaInput), async (c) =>
  c.json(await tareas.crear(c.get("user"), c.req.valid("json"), c.env), 201));
app.patch("/tareas/:id", zValidator("json", TareaInput.partial()), async (c) =>
  c.json(await tareas.editar(c.get("user"), c.req.param("id"), c.req.valid("json"), c.env)));
app.delete("/tareas/:id", async (c) => {
  await tareas.borrar(c.get("user"), c.req.param("id"), c.env);
  return c.body(null, 204);
});

export default app;
```

### 3.2 Crons

- Cron Triggers en `wrangler.jsonc`, versionados, por entorno.
- **El cron solo consulta qué hay que hacer y encola** (scheduler + fan-out). Termina en milisegundos.
- Un mensaje por usuario o por lote, con `user_id` / `workspace_id` adentro.

```ts
// apps/crons/src/index.ts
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

// apps/consumers/src/index.ts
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
- **Repository** en `/packages/db`. El core no escribe SQL suelto.
- **Toda operación de usuario corre en una transacción con contexto de usuario** (7.1).
- **ORM y migraciones: Drizzle** (Drizzle ORM + drizzle-kit), no Prisma: es liviano, corre en Workers con el driver serverless de Neon o Hyperdrive, y genera migraciones en SQL plano revisable.
- **Migraciones versionadas** en `/packages/db/migrations`, incluidas las políticas RLS. Se aplican solo por CI (sección 8).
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

### 3.8 Backups

- Cron diario → cola → consumidor hace dump → bucket R2 de backups (privado, con retención).
- Además del historial de Neon (point-in-time restore). Probar restauración periódicamente.

### 3.9 Portabilidad (anti lock-in)

| Pieza | Portabilidad | Mitigación |
|---|---|---|
| Postgres (Neon) | Total | Postgres estándar |
| R2 | Alta | API S3 |
| API con Hono | Alta | Estándar Web |
| `/core` | Total | Sin dependencias de infraestructura |
| Frontend (Vite SPA) | Total | Estático, se sirve desde cualquier CDN |
| Auth (Better Auth) | Alta | Open source, datos en tu Postgres |
| Queues | Baja | `/packages/queue` |
| Durable Objects | Baja | `/packages/realtime` |

---

## 4. Frontend (React / Vue)

Cada proyecto elige **React o Vue** y lo declara en su documento de arquitectura. Los patrones son los mismos.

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
/apps/web/src
  /app            → arranque, router, providers, layout raíz
  /features
    /tareas
      /components → componentes propios de la feature
      /api        → hooks/composables de datos (useTareas, useCrearTarea)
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
- **Lógica en hooks (React) o composables (Vue):** `useTareas()`, `useAuth()`. Los componentes no hacen `fetch`.
- **Composición antes que herencia:** slots (Vue) / children y render props (React).
- **Componentes chicos y de una responsabilidad.** Si pasa ~200 líneas, se parte.
- **Props tipadas** con TypeScript. Nada de `any`.
- **Design system mínimo** en `components/ui` (o `/packages/ui`) con variantes, accesible (roles ARIA, foco, teclado).
- **Estado del servidor ≠ estado de la UI:** lo que viene de la API vive en TanStack Query (caché, reintentos, invalidación). El store global queda solo para estado de UI que cruza pantallas.
- **Lazy loading por ruta** (code splitting).
- **Manejo uniforme** de carga, vacío y error en cada pantalla.

```tsx
// React: features/tareas/api/useTareas.ts
export const useTareas = () =>
  useQuery({ queryKey: ["tareas"], queryFn: () => api.get<Tarea[]>("/v1/tareas") });

// features/tareas/pages/TareasPage.tsx (contenedor)
export function TareasPage() {
  const { data, isLoading, error } = useTareas();
  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} />;
  return <TareasList tareas={data ?? []} />;   // presentación, sin fetch
}
```

### 4.4 Cliente de API y auth en el front

- Un único cliente en `/lib/api.ts` que agrega `Authorization: Bearer <JWT>`, renueva el JWT cuando vence y traduce errores al formato estándar.
- El JWT se guarda **en memoria**, nunca en `localStorage`. La sesión larga vive en la cookie HttpOnly del Worker de auth.
- Rutas protegidas con un guard de router que redirige a login si no hay sesión.
- Tipos y esquemas de request/response se importan de `/packages/shared` (una sola fuente de verdad con el backend).
- Archivos: el front pide la URL firmada a la API y sube o descarga directo con ella.

### 4.5 Configuración y seguridad del front

- Variables `VITE_*` son **públicas** (quedan en el bundle): solo URLs y claves públicas. Ningún secreto en el frontend.
- `VITE_API_URL` y `VITE_AUTH_URL` distintas en dev y prod.
- Headers en `public/_headers` de Pages: CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- SPA: `public/_redirects` con `/* /index.html 200`.
- No usar `dangerouslySetInnerHTML` / `v-html` con contenido de usuarios sin sanitizar.

---

## 5. Autenticación

### 5.1 Modelo

- **Better Auth** en su propio Worker (`/apps/auth`), en `auth.<dominio>` (prod) y `auth-dev.<dominio>` (dev). Usuarios, sesiones y cuentas en Neon.
- Alternativas: Neon Auth (mismo modelo) o Clerk.
- Métodos: email + contraseña, magic link y/o OAuth; MFA cuando se necesite.

### 5.2 Flujo de login

```
1. Usuario → frontend → POST auth.<dominio>/sign-in
2. Worker de auth valida credenciales → crea sesión en Neon
3. Devuelve cookie de sesión (HttpOnly, Secure, SameSite=Lax)
4. Frontend pide un JWT de acceso corto (≤ 15 min)
5. Frontend llama a la API con  Authorization: Bearer <JWT>
6. Al vencer, el JWT se renueva usando la sesión (cookie)
7. Logout → se revoca la sesión y se borra la cookie
```

- **JWT de acceso:** firmado con clave asimétrica (EdDSA/RS256), claims mínimos: `sub`, `workspace_id`, `role`, `exp`, `iss`, `aud`.
- **JWKS** en `/.well-known/jwks.json`, rotación por `kid`. Claves distintas en dev y prod.

### 5.3 Verificación en los Workers

- Todos los Workers usan `/packages/auth-guard`, verificación local con **`jose`** (`createRemoteJWKSet` + `jwtVerify`): firma, `exp`, `iss`, `aud`.

```ts
// packages/auth-guard/index.ts
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createMiddleware } from "hono/factory";

export const requireAuth = createMiddleware(async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (!token) return c.json({ error: { code: "unauthorized" } }, 401);
  const JWKS = createRemoteJWKSet(new URL(c.env.AUTH_JWKS_URL));
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: c.env.AUTH_ISSUER, audience: c.env.AUTH_AUDIENCE });
    c.set("user", { id: payload.sub!, workspaceId: payload.workspace_id as string, role: payload.role as string });
  } catch {
    return c.json({ error: { code: "unauthorized" } }, 401);
  }
  await next();
});

export const requireRole = (...roles: string[]) =>
  createMiddleware(async (c, next) => {
    if (!roles.includes(c.get("user").role)) return c.json({ error: { code: "forbidden" } }, 403);
    await next();
  });
```

### 5.4 Comunicación entre servicios

- Worker → Worker por **Service Bindings**, propagando el usuario cuando se actúa en su nombre.
- Jobs de sistema usan un rol de servicio explícito y documentado.

---

## 6. Seguridad de las APIs

1. **Autenticación obligatoria** por defecto (`requireAuth` en `*`). Rutas públicas marcadas explícitamente.
2. **Autorización en dos niveles:** por rol (`requireRole`) y por recurso (filtro por usuario/workspace + RLS).
3. **404 en vez de 403** para recursos de otro usuario.
4. **Validación de entrada** con zod. Rechazar campos desconocidos.
5. **IDs no adivinables** (UUID v7).
6. **CORS** con allowlist de orígenes por entorno. Nunca `*` con credenciales. Dev no acepta orígenes de prod ni al revés.
7. **Rate limiting** por usuario/IP, más estricto en login y endpoints costosos.
8. **CSRF:** la API usa Bearer, no cookies. El Worker de auth valida origen.
9. **Headers de seguridad** en Pages y API.
10. **Secretos** solo en `wrangler secret` (sección 9).
11. **Errores sin detalles internos.** El detalle va a logs.
12. **Logs estructurados** con `request_id` y `user_id`, sin tokens ni datos sensibles.
13. **Tamaños máximos** de body y archivos.
14. **Dependencias** auditadas (Dependabot + `pnpm audit` en CI).

---

## 7. Seguridad de los datos

### 7.1 Base de datos y RLS

- **Roles de base** (en cada entorno):
  - `app_owner`: dueño del esquema, solo para migraciones (lo usa el CI).
  - `app_user`: el de los Workers vía Hyperdrive. **Sin `BYPASSRLS`**, sin DDL.
  - `app_service`: jobs de sistema, permisos acotados.
- **RLS habilitado y forzado** en todas las tablas con datos de usuarios:

```sql
ALTER TABLE tareas ENABLE ROW LEVEL SECURITY;
ALTER TABLE tareas FORCE ROW LEVEL SECURITY;

CREATE POLICY tareas_por_workspace ON tareas
  USING (workspace_id = current_setting('app.workspace_id', true)::uuid)
  WITH CHECK (workspace_id = current_setting('app.workspace_id', true)::uuid);
```

- **Contexto de usuario por transacción (Unit of Work):**

```ts
// packages/db/withUser.ts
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
- **Flujo de ramas:**
  - `feature/*` → Pull Request a `develop`.
  - Merge a `develop` → **despliega automáticamente a dev**.
  - PR `develop` → `main` (revisado) → merge → **despliega automáticamente a prod**.
- **Pasar de dev a prod = merge de `develop` a `main`.** No hay otro camino.
- Prod protegido: `main` con branch protection (PR obligatorio, checks en verde) y GitHub Environment `prod` con aprobación requerida.

### 8.2 Base de datos (Neon)

- **Dos bases separadas**: recomendado dos proyectos de Neon, `<app>-dev` y `<app>-prod`, para aislar credenciales y costos.
- Opcional: branches efímeros de Neon desde dev para cada PR, borrados al cerrar el PR.
- **Migraciones:**
  - Se escriben en `/packages/db/migrations` y se prueban local contra dev.
  - El CI las aplica con el rol `app_owner` **antes** de desplegar los Workers.
  - Siempre **compatibles hacia atrás** (expand → migrate → contract): primero agregar columnas o tablas, después usar el código nuevo, y recién en un deploy posterior borrar lo viejo.
- **Hyperdrive:** uno por entorno, apuntando a su base (con el rol `app_user`).

```bash
wrangler hyperdrive create <app>-db-dev  --connection-string="$DATABASE_URL_APP_USER_DEV"
wrangler hyperdrive create <app>-db-prod --connection-string="$DATABASE_URL_APP_USER_PROD"
```

### 8.3 Workers (API, auth, crons, consumers, webhooks)

Cada Worker define sus entornos en su `wrangler.jsonc`:

```jsonc
// apps/api-tareas/wrangler.jsonc
{
  "name": "api-tareas",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "env": {
    "dev": {
      "name": "api-tareas-dev",
      "routes": [{ "pattern": "api-dev.<dominio>/v1/tareas*", "zone_name": "<dominio>" }],
      "vars": { "APP_ENV": "dev", "AUTH_ISSUER": "https://auth-dev.<dominio>", "AUTH_AUDIENCE": "api-dev",
                "AUTH_JWKS_URL": "https://auth-dev.<dominio>/.well-known/jwks.json" },
      "hyperdrive": [{ "binding": "DB", "id": "<hyperdrive-dev-id>" }],
      "r2_buckets": [{ "binding": "FILES", "bucket_name": "<app>-dev" }],
      "queues": { "producers": [{ "binding": "RESUMENES", "queue": "resumenes-dev" }] }
    },
    "prod": {
      "name": "api-tareas",
      "routes": [{ "pattern": "api.<dominio>/v1/tareas*", "zone_name": "<dominio>" }],
      "vars": { "APP_ENV": "prod", "AUTH_ISSUER": "https://auth.<dominio>", "AUTH_AUDIENCE": "api",
                "AUTH_JWKS_URL": "https://auth.<dominio>/.well-known/jwks.json" },
      "hyperdrive": [{ "binding": "DB", "id": "<hyperdrive-prod-id>" }],
      "r2_buckets": [{ "binding": "FILES", "bucket_name": "<app>-prod" }],
      "queues": { "producers": [{ "binding": "RESUMENES", "queue": "resumenes" }] }
    }
  }
}
```

- Los bindings **no se heredan** entre entornos: cada `env` declara todos los suyos.
- Crons: `"triggers": { "crons": ["0 3 * * *"] }` dentro de cada `env`.
- Consumers: `"queues": { "consumers": [{ "queue": "resumenes-dev", "max_retries": 5, "dead_letter_queue": "resumenes-dev-dlq" }] }`.

**Comandos (los corre el CI; a mano solo en dev):**

```bash
# Desplegar un Worker
wrangler deploy --env dev  --config apps/api-tareas/wrangler.jsonc
wrangler deploy --env prod --config apps/api-tareas/wrangler.jsonc   # solo desde CI

# Logs en vivo
wrangler tail api-tareas-dev

# Rollback a la versión anterior
wrangler rollback --name api-tareas
```

**Recursos que se crean una vez por entorno** (documentarlos en el README del proyecto):

```bash
wrangler r2 bucket create <app>-dev
wrangler r2 bucket create <app>-prod
wrangler queues create resumenes-dev && wrangler queues create resumenes-dev-dlq
wrangler queues create resumenes     && wrangler queues create resumenes-dlq
```

### 8.4 Frontend (Pages)

- Un proyecto de Pages por app web (`<app>-web`, `<app>-site`), conectado al mismo repo con la integración Git de Pages.
- Por proyecto: **directorio raíz** (`apps/web`), comando de build (`pnpm --filter web build`), carpeta de salida (`apps/web/dist`) y **rutas a vigilar** (build watch paths): `apps/web/**`, `packages/shared/**`, `packages/ui/**`.
- **Rama de producción:** `main` → `<dominio>`. **Rama `develop`** → `dev.<dominio>` (dominio personalizado sobre el alias de la rama).
- Cada PR obtiene una URL de preview que apunta a la API de dev.
- Variables `VITE_*` configuradas en Pages por entorno (Production / Preview).
- Rollback: en el panel de Pages, "Rollback to this deployment".

### 8.5 CI/CD: qué hace GitHub Actions y qué hace Cloudflare

**Patrón recomendado: Cloudflare despliega, GitHub Actions valida y migra.** Así los builds y deploys no consumen minutos de GitHub Actions (que en repos privados tiene un tope mensual en el plan gratis) y cada app se despliega sola según sus rutas.

| Tarea | Quién | Cuándo |
|---|---|---|
| Lint, typecheck, tests, audit | GitHub Actions | En cada PR (check obligatorio para mergear) |
| Migraciones de Neon | GitHub Actions | En push a `develop` (dev) y a `main` (prod, con aprobación) |
| Build y deploy de cada Worker | Cloudflare **Workers Builds** (integración Git) | En push a `develop` / `main`, solo si cambian sus rutas |
| Build y deploy de cada frontend | Cloudflare **Pages** (integración Git) | En push a `develop` / `main`, solo si cambian sus rutas; preview en cada PR |
| Previews de PR | Cloudflare Pages | Automático |

**Configuración de cada Worker en Workers Builds:**
- Repo y **directorio raíz** (`apps/api-tareas`).
- Rama `develop` → comando `npx wrangler deploy --env dev`; rama `main` → `npx wrangler deploy --env prod`.
- **Rutas a vigilar:** `apps/api-tareas/**`, `packages/core/**`, `packages/db/**`, `packages/auth-guard/**`, `packages/shared/**` (los paquetes que usa).
- Los secretos de runtime siguen en `wrangler secret` (sección 9), no en el build.

**Orden y seguridad:**
- `main` y `develop` con branch protection: no se mergea sin checks en verde, así Cloudflare solo despliega código validado.
- Migraciones y deploys corren en paralelo, por eso **toda migración es compatible hacia atrás** (expand → migrate → contract). El código nuevo funciona con el esquema viejo y el nuevo.
- Prod: GitHub Environment `prod` con aprobación para las migraciones; los deploys de prod salen solo de `main`.

```yaml
# .github/workflows/ci.yml — checks en PR
name: ci
on: pull_request
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm turbo run lint typecheck test --filter=...[origin/${{ github.base_ref }}]   # solo lo afectado
      - run: pnpm audit --prod
```

```yaml
# .github/workflows/migrate.yml — migraciones de Neon
name: migrate
on:
  push:
    branches: [develop, main]
    paths: ["packages/db/migrations/**"]
jobs:
  migrate:
    runs-on: ubuntu-latest
    environment: ${{ github.ref_name == 'main' && 'prod' || 'dev' }}   # prod pide aprobación
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter db migrate
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL_MIGRATIONS }}
```

**Alternativa: todo desde GitHub Actions** (cuando se necesita orden estricto migración → deploy, o pasos que Cloudflare no cubre). Mismo flujo, con `wrangler deploy --env <dev|prod>` y `wrangler pages deploy` dentro de un job, filtrando por carpetas cambiadas (`dorny/paths-filter` o Turborepo). Consume minutos de Actions.

- En los dos patrones: un deploy fallido en prod se resuelve con **rollback del Worker o de Pages**, nunca con un parche a mano.

### 8.6 Runbook rápido (para personas y LLM)

| Pedido | Qué hacer |
|---|---|
| "Desplegá la función X en dev" | Commit + push a `develop` (o `wrangler deploy --env dev --config apps/X/wrangler.jsonc` en local). |
| "Pasá a prod" | PR `develop` → `main`, checks en verde, aprobar, merge. Cloudflare despliega lo que cambió y Actions corre las migraciones. |
| "Nuevo Worker" | Crear `apps/<nombre>` con `wrangler.jsonc` con `env.dev` y `env.prod` completos; crear sus recursos y secretos en ambos entornos; conectarlo en Workers Builds con su directorio raíz y rutas a vigilar. |
| "Nueva tabla" | Migración con RLS en `/packages/db/migrations`, push a `develop`, verificar en dev, después a prod. |
| "Nuevo secreto" | Ver sección 9. Cargarlo en dev y en prod antes del deploy que lo usa. |
| "Algo se rompió en prod" | `wrangler rollback` del Worker o rollback en Pages; revisar `wrangler tail`; arreglar en `develop`. |
| "Restaurar datos" | Point-in-time restore de Neon a un branch nuevo, verificar, y recién ahí promover. |

---

## 9. Manejo de secretos

- **Qué es secreto:** connection strings, claves privadas de firma de JWT, API keys de terceros, secretos de webhooks, claves de cifrado. URLs públicas y nombres de recursos no lo son (van en `vars`).

| Secreto | Dónde | Quién lo usa |
|---|---|---|
| Secretos de runtime de cada Worker | `wrangler secret put <NOMBRE> --env dev` / `--env prod` | El Worker en ejecución |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub Environments `dev` y `prod` (solo si se usa el patrón todo-desde-Actions) | El CI |
| `DATABASE_URL_MIGRATIONS` (rol `app_owner`) | GitHub Environments `dev` y `prod`, distinta en cada uno | El CI, solo para migrar |
| Secretos locales | `.dev.vars` por app, en `.gitignore`, con valores de **dev** | `wrangler dev` |
| Variables públicas del front | `VITE_*` en GitHub `vars` | Build del frontend |

**Reglas:**

1. Nunca un secreto en el código, en `wrangler.jsonc`, en `VITE_*` ni en logs.
2. Secretos **distintos por entorno**. Dev jamás tiene credenciales de prod.
3. El token de Cloudflare del CI tiene **permisos mínimos** (Workers, Pages, R2, Queues, Hyperdrive de esa cuenta) y no es un token personal.
4. GitHub Environment `prod`: aprobación requerida y solo despliega desde `main`.
5. Los Workers en runtime usan el rol `app_user` (vía Hyperdrive), nunca `app_owner`.
6. **Rotación:** claves de JWT por `kid` (publicar la nueva en JWKS, firmar con la nueva, retirar la vieja); API keys de terceros al menos una vez al año o ante cualquier sospecha.
7. `.dev.vars.example` en el repo con los nombres (sin valores).
8. Secret scanning + push protection activados en GitHub.

```bash
# Cargar un secreto en ambos entornos
wrangler secret put AUTH_PRIVATE_KEY --env dev  --config apps/auth/wrangler.jsonc
wrangler secret put AUTH_PRIVATE_KEY --env prod --config apps/auth/wrangler.jsonc
wrangler secret list --env prod --config apps/auth/wrangler.jsonc
```

---

## 10. Testing

**Regla: nada se mergea sin tests.** Todo cambio (feature, fix, endpoint, migración, componente) sale con sus tests en el mismo PR. El CI bloquea el merge si fallan o si baja la cobertura.

| Capa | Qué se prueba | Herramienta |
|---|---|---|
| `/packages/core` | Reglas de negocio, casos borde, errores | Vitest (unit) |
| Workers (controllers) | Rutas, validación, auth (401/403/404), contrato de respuesta | Vitest + `@cloudflare/vitest-pool-workers` (corre en el runtime real de Workers) |
| Colas y crons | Que el cron encola lo correcto; consumidor idempotente, ack/retry | Vitest + pool de Workers |
| Base de datos y RLS | Migraciones aplican limpio; **un usuario no ve ni modifica datos de otro workspace**; sin contexto no hay filas | Vitest contra un branch efímero de Neon por PR |
| Storage | URLs firmadas solo para archivos propios; 404 para ajenos | Vitest + pool de Workers |
| Frontend | Componentes de presentación, hooks/composables, formularios | Vitest + Testing Library |
| End to end | Flujos críticos: login, alta/edición/borrado del recurso principal, subida de archivo | Playwright contra dev (o preview del PR) |

- **Cobertura mínima:** 80 % en `/packages/core`, 70 % en Workers; el número exacto lo fija cada proyecto. Lo importante es que cada endpoint tenga al menos: caso feliz, input inválido, sin auth y recurso ajeno.
- **Tests de seguridad obligatorios** para todo endpoint y tabla nuevos: acceso sin token, token vencido, recurso de otro usuario/workspace.
- **Fixtures y seeds** en `/packages/db/seeds`, nunca datos reales.
- **Mocks solo en los bordes** (APIs externas, LLMs, mails). La base y los Workers se prueban reales.
- **Bug → test primero:** todo bug arreglado agrega el test que lo reproduce.
- En CI: `turbo run test` solo sobre lo afectado; e2e en cada PR contra el preview y antes del deploy a prod.

---

## 11. Observabilidad (Sentry)

**Sentry es la herramienta estándar de errores, performance y salud de releases** en frontend, Workers, colas y crons. Se complementa con Workers Logs y `wrangler tail` para logs.

### 11.1 Setup por componente

| Componente | SDK | Qué captura |
|---|---|---|
| Workers (API, auth, webhooks) | `@sentry/cloudflare` (`withSentry`) | Errores no manejados, trazas de requests, contexto de usuario |
| Consumidores de colas | `@sentry/cloudflare` | Errores por mensaje, con `queue`, `message_id` y `job_id` como tags |
| Crons | `@sentry/cloudflare` + **Cron Monitors** (`withMonitor`) | Ejecuciones fallidas, demoradas o que no corrieron |
| Frontend (Pages) | `@sentry/react` o `@sentry/vue` | Errores de JS, performance (Web Vitals), sesiones, Session Replay |

```ts
// apps/api-tareas/src/index.ts
import * as Sentry from "@sentry/cloudflare";
export default Sentry.withSentry(
  (env: Env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,            // dev | prod
    release: env.RELEASE,                // SHA del commit
    tracesSampleRate: env.APP_ENV === "prod" ? 0.1 : 1.0,
    sendDefaultPii: false,
  }),
  app,
);
```

```ts
// apps/web/src/main.tsx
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

- Cada deploy crea un **release de Sentry** con el SHA del commit y sube **source maps** (front y Workers) en el build. El token de Sentry para subir source maps es un secreto del build.
- **Release Health:** se mide **crash-free sessions** y **crash-free users** por release y por entorno (una sesión "crashed" es una con error no manejado).
- **Objetivos (SLO) por defecto:** crash-free users ≥ 99,5 % y crash-free sessions ≥ 99,9 % en prod. Cada proyecto puede ajustarlos.
- Un release nuevo que baja el crash-free por debajo del objetivo se **revierte** (rollback de Worker/Pages) y se investiga en dev.
- Antes de pasar a prod se revisa el crash-free y los issues nuevos del release en dev.

### 11.3 Contexto y privacidad

- Tags estándar: `environment`, `release`, `worker`, `route`, `request_id`, `workspace_id`.
- Usuario: solo `id` (`Sentry.setUser({ id })`). Sin emails, nombres ni datos sensibles (`sendDefaultPii: false`, scrubbing de headers `Authorization` y cookies).
- Session Replay con todo el texto e inputs enmascarados.
- El mismo `request_id` va en logs, en Sentry y en la respuesta de error, para correlacionar.

### 11.4 Alertas

| Alerta | Condición | Canal |
|---|---|---|
| Issue nuevo en prod | Primer evento de un error | Mail / Slack |
| Pico de errores | Tasa de errores > umbral en 5 min | Mail / Slack |
| Crash-free bajo | Crash-free users < objetivo en el release actual | Mail / Slack |
| Cron fallido o no ejecutado | Cron Monitor en estado `error` o `missed` | Mail / Slack |
| Mensajes en DLQ | Cualquier mensaje en una dead letter queue | Mail / Slack |
| Latencia | p95 de un endpoint > umbral | Slack |

- Alertas de dev van a un canal aparte o se silencian; solo prod notifica.
- Todo issue de prod se asigna, se resuelve con un PR (con test) y se marca resuelto en el release que lo corrige.

### 11.5 Logs y métricas

- Logs estructurados JSON (`level`, `msg`, `request_id`, `user_id`, `route`, `duration_ms`), sin datos sensibles.
- Workers Logs activado en prod con retención acorde al plan; `wrangler tail` para depurar en vivo.
- Métricas base: requests, errores, CPU y duración por Worker (panel de Workers), profundidad de colas, uso de Neon y R2.
- Uptime monitor sobre `/health` de cada API y sobre el frontend.

---

## 12. Documentación automática

**Regla: todo lo que se construye sale documentado, y la documentación se genera desde el código** para que no se desactualice. Un PR sin la documentación correspondiente no se mergea.

| Qué | Cómo se genera | Dónde queda |
|---|---|---|
| API REST | **OpenAPI 3.1 generado desde los esquemas zod** de Hono (`@hono/zod-openapi`); cada ruta declara request, respuestas y errores | `/v1/openapi.json` por Worker + página de referencia (Scalar o Swagger UI) en dev |
| Tipos y funciones de `/packages/*` | TypeDoc desde TSDoc | `/docs/reference` |
| Esquema de base de datos | Diagrama ER y diccionario generados desde las migraciones (ej. `tbls` o equivalente) | `/docs/db` |
| Componentes de UI | Storybook con stories de cada componente de `components/ui` | Publicado en Pages (dev) |
| Cambios | **Changelog automático** desde commits convencionales (Conventional Commits + changesets / release-please) | `CHANGELOG.md` y releases de GitHub |
| Decisiones de arquitectura | ADRs (Architecture Decision Records), uno por decisión, en Markdown | `/docs/adr/NNNN-titulo.md` |
| Contexto para agentes | `AGENTS.md` en la raíz y en cada app: qué es, cómo se corre, cómo se testea, cómo se despliega, enlaces a estas guías | Raíz del repo y `apps/*` |
| README por app | Propósito, endpoints o pantallas, variables de entorno, comandos | `apps/*/README.md` |

- **El CI genera y valida la documentación en cada PR:** OpenAPI generado sin errores, el contrato no cambia de forma incompatible sin bump de versión (diff de OpenAPI), TypeDoc y Storybook compilan.
- El sitio de documentación (`/docs` + OpenAPI + Storybook) se publica en Pages, en dev y protegido con Cloudflare Access (no público).
- **Regla para la LLM:** toda tarea termina con código + tests + documentación actualizada (TSDoc, OpenAPI, README/AGENTS.md y ADR si hubo una decisión).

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
// ctx: { workspaceId, userId, feature, jobId } → se usa para costos, límites y trazas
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

Un monorepo puede tener muchas tecnologías. La regla es: **se agrupa por tipo de pieza desplegable (`apps`), código compartido (`packages`), infraestructura (`infra`), herramientas (`tools`) y documentación (`docs`)**; la tecnología se nota en el nombre y en el archivo de manifiesto de cada carpeta, no en la jerarquía.

```
/
├─ AGENTS.md                 → contexto para agentes: qué es el repo, comandos, reglas, links a /docs
├─ README.md                 → cómo arrancar (setup, comandos principales)
├─ CHANGELOG.md              → generado automáticamente
├─ package.json              → scripts raíz (dev, build, test, lint, typecheck)
├─ pnpm-workspace.yaml       → declara apps/* y packages/*
├─ turbo.json                → pipeline de tareas y caché
├─ tsconfig.base.json        → config TypeScript compartida
├─ .editorconfig  .gitignore  .nvmrc  .env.example
├─ .github/
│  ├─ workflows/             → ci.yml, migrate.yml, docs.yml
│  ├─ CODEOWNERS
│  └─ pull_request_template.md
├─ apps/                     → todo lo que se despliega
│  ├─ web/                   → frontend principal (React o Vue)
│  ├─ site/                  → web institucional
│  ├─ auth/                  → Worker de autenticación
│  ├─ api-<recurso>/         → un Worker por recurso
│  ├─ crons/  consumers/  webhooks/  realtime/
│  └─ <servicio>-py/         → servicio en otra tecnología (ej. Python), con su propio manifiesto
├─ packages/                 → código compartido, no se despliega solo
│  ├─ core/  db/  auth-guard/  queue/  storage/  ai/  shared/  ui/
│  └─ config/                → configs compartidas (eslint, tsconfig, tailwind, vitest)
├─ infra/                    → recursos de Cloudflare/Neon como código y scripts de alta (buckets, colas, Hyperdrive)
├─ tools/                    → scripts de desarrollo, generadores, seeds, CLIs internas
└─ docs/
   ├─ guidelines/            → este documento
   ├─ architecture/          → arquitectura del producto
   ├─ adr/                   → decisiones (NNNN-titulo.md)
   ├─ business/              → definiciones de negocio y producto
   └─ reference/  db/        → documentación generada
```

**Reglas de estructura:**
- Toda carpeta en `apps/` y `packages/` tiene: su manifiesto (`package.json`, `pyproject.toml`, etc.), `README.md`, `AGENTS.md` corto, sus tests y, si se despliega, su config (`wrangler.jsonc`).
- Cada tecnología usa su gestor nativo (pnpm para JS/TS, uv para Python, etc.) pero **todas exponen los mismos comandos** vía Turborepo/scripts: `dev`, `build`, `test`, `lint`, `typecheck`. Un agente nunca tiene que adivinar cómo correr algo.
- Una app nunca importa de otra app. Lo compartido va a `packages/`.
- Los paquetes no dependen de apps. Dependencias entre paquetes en una sola dirección: `shared` ← `core` ← `db` / `ai` / `queue` / `storage` ← `apps`.
- Nada de carpetas genéricas tipo `utils/` o `helpers/` gigantes: el código vive junto a la feature que lo usa; si lo usan varias, va a un paquete con nombre claro.

### 14.2 Estructura interna de un Worker

```
apps/api-tareas/
├─ src/
│  ├─ index.ts           → crea la app Hono, middleware, monta rutas, export default
│  ├─ routes/            → un archivo por sub-recurso (tareas.ts, comentarios.ts)
│  ├─ schemas/           → esquemas zod propios (los compartidos van a packages/shared)
│  └─ env.d.ts           → tipos de bindings (generados con `wrangler types`)
├─ test/                 → tests de rutas
├─ wrangler.jsonc
├─ package.json
├─ README.md  AGENTS.md
└─ .dev.vars.example
```

### 14.3 Estructura interna de un paquete

```
packages/core/
├─ src/
│  ├─ tareas/            → un módulo por dominio
│  │  ├─ tareas.service.ts
│  │  ├─ tareas.types.ts
│  │  └─ tareas.test.ts
│  └─ index.ts           → API pública del paquete
├─ package.json
└─ README.md
```

### 14.4 Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Carpetas y archivos | `kebab-case` | `api-tareas/`, `use-tareas.ts` |
| Componentes React/Vue | `PascalCase` | `TareaCard.tsx`, `TareaCard.vue` |
| Variables y funciones | `camelCase`, verbos para funciones | `crearTarea()` |
| Tipos e interfaces | `PascalCase` | `Tarea`, `CrearTareaInput` |
| Constantes y env vars | `UPPER_SNAKE_CASE` | `AUTH_ISSUER` |
| Tablas y columnas SQL | `snake_case`, tablas en plural | `tareas.workspace_id` |
| Endpoints | sustantivos en plural, `kebab-case` | `/v1/tareas-recurrentes` |
| Workers | `<tipo>-<recurso>[-dev]` | `api-tareas-dev` |
| Colas | `<accion>-<recurso>[-dev]` | `procesar-resumenes-dev` |
| Ramas | `feature/`, `fix/`, `chore/` + descripción corta | `feature/subida-archivos` |
| Tests | junto al código, `*.test.ts` | `tareas.service.test.ts` |

- **Idioma:** se define por proyecto (código en inglés o en español), pero es uno solo en todo el repo. Documentación y mensajes al usuario según el producto.

### 14.5 Estilo y calidad

- TypeScript `strict` en todo. Prohibido `any` (salvo justificado con comentario).
- Formato con **Prettier**, lint con **ESLint** (config compartida en `packages/config`). Para otras tecnologías, su estándar (Ruff para Python).
- **Husky + lint-staged**: formato y lint en cada commit.
- Funciones chicas, una responsabilidad, early return. Sin lógica de negocio en el borde (handlers, componentes).
- Errores con clases propias (`NotFoundError`, `ValidationError`) que el middleware traduce al formato estándar.
- Comentarios solo para el **por qué**; el **qué** lo dice el código. TSDoc en toda función exportada.
- Sin código muerto ni comentado; sin `console.log` (usar el logger).

### 14.6 Commits y Pull Requests

- **Conventional Commits:** `feat(api-tareas): agregar filtro por estado`, `fix(web): ...`, `chore`, `docs`, `test`, `refactor`. El scope es la app o paquete. Con esto se genera el changelog.
- **PRs chicos y de un solo tema.** Título en formato Conventional Commit.
- **Plantilla de PR** (`.github/pull_request_template.md`):
  - Qué cambia y por qué.
  - Cómo se probó (tests agregados).
  - Migraciones (sí/no, compatibles hacia atrás).
  - Documentación actualizada (OpenAPI, README/AGENTS.md, ADR).
  - Riesgos y plan de rollback.
- **CODEOWNERS** por carpeta. Merge con squash.
- Checklist de merge: CI verde, tests, docs, sin secretos, review aprobada.

---

## 15. Desarrollo local

**Objetivo: clonar el repo y tener todo corriendo con un solo comando**, sin tocar datos ni secretos de prod.

### 15.1 Requisitos

- Node (versión en `.nvmrc`), pnpm, Wrangler (como dependencia del repo, no global), Git. Para otras tecnologías, su gestor (ej. uv para Python).
- Cuenta de Cloudflare y acceso al proyecto de Neon de **dev**. Nunca credenciales de prod en la máquina.

### 15.2 Primer arranque

```bash
git clone <repo> && cd <repo>
pnpm install
pnpm setup:local      # copia .dev.vars.example → .dev.vars y .env.example → .env.local en cada app
pnpm db:branch        # crea un branch personal de Neon a partir de dev (ej. dev-<usuario>)
pnpm db:migrate       # aplica migraciones al branch personal
pnpm db:seed          # carga datos de prueba
pnpm dev              # levanta frontend + todos los Workers en paralelo (Turborepo)
```

- Los scripts `setup:local`, `db:branch`, `db:migrate`, `db:seed` y `dev` viven en `tools/` y se exponen en el `package.json` raíz.
- `pnpm dev --filter <app>` levanta solo una app y sus dependencias.

### 15.3 Cómo corre cada pieza en local

| Pieza | Local |
|---|---|
| Frontend | `vite dev`, apuntando a la API local (`VITE_API_URL=http://localhost:8787`) |
| Workers | `wrangler dev` (runtime real de Workers con Miniflare); un puerto por Worker, o rutas detrás de un Worker gateway local |
| Service Bindings | Se resuelven entre los `wrangler dev` que corren en la misma máquina |
| Base de datos | **Branch personal de Neon** creado desde dev (aislado, se puede resetear). Hyperdrive en local usa `localConnectionString` hacia ese branch |
| R2 y Colas | Simulados localmente por Wrangler (datos en `.wrangler/state`, se borran sin riesgo) |
| Crons | Se disparan a mano: `curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"` (con `wrangler dev --test-scheduled`) |
| Auth | Worker de auth local con claves de firma de desarrollo; usuarios de prueba creados por el seed |
| Sentry | Desactivado o con `environment: local` |
| Modelos de IA | Mock por defecto; llamada real solo con una variable explícita y la key de dev |

### 15.4 Datos de prueba

- Seeds en `/packages/db/seeds`, deterministas y versionados: workspaces, usuarios (uno por rol) y datos de ejemplo.
- `pnpm db:reset` borra y recrea el branch personal desde dev, aplica migraciones y seeds.
- **Nunca se copian datos de prod a local ni a dev.**

### 15.5 Reglas

- `.dev.vars` y `.env.local` están en `.gitignore`; solo se commitean los `.example` con los nombres.
- Los branches personales de Neon se borran cuando no se usan (`pnpm db:branch:delete`).
- Lo que funciona en local tiene que funcionar igual en dev: si algo requiere un paso manual, se automatiza en `tools/` y se documenta en el README.

---

## 16. Reglas para la LLM

1. No crear un Worker por endpoint: agregar rutas al controller del recurso.
2. No poner lógica de negocio en handlers, colas, crons ni componentes: va en `/packages/core` (back) o en hooks/composables (front).
3. No importar bindings de Cloudflare fuera de los adaptadores.
4. Todo endpoint nuevo usa `requireAuth` salvo que se marque público con justificación.
5. Todo acceso a datos de usuario pasa por `withUser`.
6. Toda tabla nueva con datos de usuario: RLS habilitado, forzado y con política, en la misma migración.
7. Todo input se valida con zod, con esquemas compartidos en `/packages/shared`.
8. Archivos solo con URLs firmadas emitidas por la API.
9. Trabajo pesado o masivo: por cola. Los crons solo encolan.
10. Mensajes de cola idempotentes, con IDs y contexto.
11. Cambios de esquema solo por migración versionada y compatible hacia atrás.
12. Nada de secretos en código, `vars`, `VITE_*`, logs ni respuestas.
13. Todo Worker nuevo declara `env.dev` y `env.prod` completos.
14. Nunca desplegar a prod a mano: prod solo por merge a `main`.
15. En el front: organizar por feature, componentes de presentación sin fetch, datos del servidor con TanStack Query, JWT solo en memoria.
16. Todo cambio sale con tests (sección 10): caso feliz, input inválido, sin auth y recurso ajeno como mínimo.
17. Todo Worker y el frontend se inicializan con Sentry, con `environment` y `release`; nunca se envían datos personales.
18. Todo cambio sale documentado: rutas en OpenAPI vía zod, TSDoc en funciones públicas, README/AGENTS.md actualizados y ADR si hubo una decisión.
19. Toda llamada a un modelo de IA pasa por `/packages/ai` y AI Gateway, registra su uso y respeta la cuota; lo que no es interactivo va por cola.
20. Respetar la estructura de carpetas, nombres y Conventional Commits de la sección 14; toda app o paquete nuevo nace con README, AGENTS.md, tests y los comandos estándar.
21. Todo lo nuevo tiene que poder levantarse en local con `pnpm dev`; si necesita un paso manual, se automatiza en `tools/`.
22. Ante una pieza nueva de infraestructura o un cambio a estas guías: proponer y esperar aprobación.

---

## 17. Pendientes a confirmar

- Límites exactos de Cron Triggers por plan.
- Plan y costos de Neon a la escala esperada.
- Neon Auth vs Better Auth propio vs Clerk.
- Proveedor de mails.
- React o Vue como default.
- Límites vigentes de minutos de GitHub Actions y de builds de Cloudflare por plan.
- Cada proyecto declara en su arquitectura: monorepo o repos separados, y patrón de CI/CD.
- Idioma del código (inglés o español) por proyecto.
- Proveedor y modelos de IA por proyecto, con su presupuesto y cuotas.
- Plan de Sentry según volumen de eventos y replays; objetivos de crash-free por proyecto.
