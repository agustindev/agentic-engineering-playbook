# Primeros pasos: dejar un proyecto listo para trabajar

Esta guía se sigue **una vez por proyecto nuevo**, antes de pedir el primer spec. Deja todas las herramientas del playbook creadas y conectadas entre sí, para que lo que pasa en una aparezca solo en las otras:

```
Pedido ──► Spec (doc de Linear) ──► Issues en Linear ──► Rama + PR en GitHub ──► CI (Actions)
                                         ▲                        │
                                         │                        ▼
          Feedback desde la app ─────────┤          Cloudflare (dev / prod) + Neon vía Hyperdrive
          Errores (Sentry) ──────────────┘                        │
                                                                  ▼
                                                    Notion (documentación pública)
```

¿Querés que lo haga un agente? Pegale el prompt de [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md): sigue estos mismos pasos, hace lo que puede por CLI y MCP, y te guía en lo manual.

Cómo leerla:
- Seguí los pasos en orden: cada uno usa algo del anterior.
- Cada paso dice **qué hacer**, **dónde** y **cómo comprobar** que funciona.
- Lo marcado **(verificar)** no se pudo confirmar en la documentación del proveedor: revisalo en pantalla antes de dar el paso por hecho.
- Nunca pegues claves, tokens ni connection strings en el repo, en issues ni en docs: van como secretos (sección 9 de las guidelines).

Las rutas de menú se revisaron en la documentación de cada proveedor en diciembre de 2026 y pueden cambiar.

---

## 0. Antes de empezar

- [ ] Definir si es un **proyecto independiente** (producto propio, cliente, emprendimiento aparte). Si lo es, tiene su propio workspace de Linear, su propia organización de GitHub, su organización o proyecto de Sentry y su espacio en Notion.
- [ ] Crear o elegir el **mail de la organización** (dominio de la empresa) con el que se van a crear las cuentas. Ninguna herramienta del proyecto debe quedar a nombre de una cuenta personal.
- [ ] Tener a mano un gestor de contraseñas para guardar las claves que se generan en el camino.

## 1. GitHub

**Qué hacer**
- [ ] Crear la organización de GitHub del proyecto, si no existe. Una organización de GitHub se puede conectar a **un solo** workspace de Linear (verificado en la ayuda de Linear), así que dos proyectos independientes no comparten organización. Si se usa una cuenta personal de GitHub en lugar de una organización **(verificar)** cómo aplica ese límite.
- [ ] Crear el repo (o los repos) y copiar este playbook en la raíz: `AGENTS.md`, `docs/`, `.claude/skills/`, `.github/`.
- [ ] Crear las ramas `main` y `develop`.
- [ ] *Settings → Branches*: branch protection en `main` y `develop` (PR obligatorio, checks en verde, sin push directo).
- [ ] *Settings → Environments*: crear `dev` y `prod`; en `prod`, aprobación requerida.
- [ ] *Settings → Code security*: secret scanning y push protection activados.
- [ ] Dar acceso a Claude al repo: instalar la app de GitHub de Claude en la organización y elegir **solo** los repos del proyecto. Para agregar un repo después, se vuelve a la configuración de la app y se suma a la lista.

**Cómo comprobar**
- [ ] Un push directo a `main` es rechazado.
- [ ] Claude puede leer el repo y abrir un PR de prueba a `develop`.

## 2. Linear

Ver la sección 18 de las guidelines para el porqué de cada decisión.

**Qué hacer**
- [ ] Crear un **workspace por proyecto independiente**, con el mail de la organización. El plan Free alcanza para arrancar (miembros ilimitados, 2 teams, hasta 250 issues). La facturación es por workspace.
- [ ] Crear **un solo team** dentro del workspace y activar **Triage** en el team.
- [ ] *Settings del team → Issues*: configurar los estados de la sección 18.2: Triage, Idea, En refinamiento, Listo, En curso, En revisión, En QA, Hecho, Descartado.
- [ ] Crear los labels de la sección 18.5 a nivel workspace: `rol:*`, `tipo:*`, `origen:*`, `modelo:*`, `necesita:*`, `docs:publica` y `producto:*` si hace falta.
- [ ] Crear las plantillas de issue (Idea, Historia, Bug, Tarea técnica) y la **plantilla de documento** para specs (sección 18.7).
- [ ] Crear las vistas: tablero por estado, por `rol:*`, Triage y “espera aprobación”.

**Conectar GitHub con Linear (dos lados)**

Se hace en este orden. Si un paso falla, no sigas: casi siempre el problema está en el paso anterior.

1. [ ] **Lado Linear.** *Settings → Features → Integrations → GitHub → Enable* (verificado) y conectar la organización (o la cuenta) de GitHub del paso 1. Un workspace de Linear puede conectar varias organizaciones de GitHub, pero una organización de GitHub se conecta a **un solo** workspace de Linear (verificado en la ayuda de Linear).
2. [ ] **Lado GitHub: darle acceso al repo.** Al conectar, se instala la app de GitHub de Linear (el nombre exacto que muestra GitHub **(verificar)**). Revisar a qué repos tiene acceso:
   - En una organización: *Settings de la organización → GitHub Apps → Configure* en la app de Linear.
   - En una cuenta personal: *Settings → Applications → Installed GitHub Apps → Configure*.
   - En *Repository access*, elegir **All repositories** o **Only select repositories** con `<repo>` incluido. Con “Only select”, cada repo nuevo del proyecto se suma acá.
3. [ ] **Aceptar permisos pendientes.** Si la app muestra *Permission updates requested*, la persona responsable los revisa y acepta: **solo** los de la app de Linear. Sin esos permisos (por ejemplo, leer y escribir issues) la sincronización de issues no se puede guardar.
4. [ ] **Sincronizar issues de GitHub (opcional).** En *Settings → Integrations → GitHub* de Linear, sección GitHub Issues sync: mapear `<repo>` con el team `<team>` (verificado). Recomendado: **una sola dirección, GitHub → Linear**, para que lo que alguien reporta en GitHub entre a Linear y Linear siga siendo la herramienta central. La sincronización en dos sentidos también existe (verificado), pero duplica la conversación en dos lugares.
5. [ ] **Vincular ramas y PRs con issues.** Linear vincula un PR con un issue por el ID del issue en el nombre de la rama (`feature/<ID>-algo`), en el título o la descripción del PR, o con una palabra mágica en un commit (`Fixes <ID>`) (verificado). Por eso toda rama lleva el ID del issue.
6. [ ] **Automatizar estados.** *Settings del team → Issues → Rules → Pull request and commit automations* (verificado): PR abierto → **En revisión**; merge → **En QA**. Linear tiene reglas por rama destino (*branch-specific rules*, verificado en la guía de GitHub de Linear): usarlas para que el merge a `develop` lleve a **En QA**, y no a Hecho. Si no se configuran, QA mueve el issue a mano.

**Problema típico: “no deja guardar” la sincronización de issues**
- Causas: la app de Linear no tiene acceso a `<repo>`, le faltan permisos de issues, o hay permisos pendientes de aceptar.
- Solución: abrir el *Configure* de la app en GitHub (paso 2), sumar el repo, aceptar los permisos pendientes de la app de Linear (paso 3) y volver a guardar en Linear.

**Conectar Claude (MCP de Linear)**
- [ ] En Claude Code: `claude mcp add --transport http linear-server https://mcp.linear.app/mcp` y después `/mcp` en una sesión para autenticarse (OAuth) (verificado en la documentación de Linear).
- [ ] Opcional: una rutina del asistente que revise Linear cada hora y avise qué cambió o qué espera aprobación.

**Cómo comprobar**
- [ ] Claude lista los issues del team y puede crear un documento de prueba.
- [ ] Una rama con el ID de un issue (ej. `feature/abc-1-prueba`) y su PR mueven el issue a **En revisión** solos.
- [ ] Si activaste la sincronización: crear un issue de prueba en `<repo>` y confirmar que aparece en el team `<team>` de Linear (en Triage). Después cerrarlo en los dos lados.

## 3. Sentry

Ver la sección 11 (observabilidad) y la 18.4 (bugs a Linear) de las guidelines.

**Qué hacer**
- [ ] Crear la organización de Sentry del proyecto (o usar la de la empresa) y **un proyecto de Sentry por componente**: cada Worker, cada frontend y cada app.
- [ ] Guardar cada DSN como secreto o variable del componente: nunca en el código. Configurar `environment` (dev/prod) y `release`.

**Conectar con Linear (dos lados)**
- [ ] En Sentry: *Organization Settings → Integrations → Linear* e instalarla (verificado; requiere ser owner, manager o admin, y no funciona con Sentry autoalojado).
- [ ] En Linear: *Settings → Workspace → Integrations → Sentry* y activarla (verificado). Conecta **una** organización de Sentry por workspace y solo funciona con teams públicos de Linear.

**Que todos los errores lleguen solos a Linear (configuración recomendada)**

Linear es la herramienta central: ahí se decide qué se arregla, sea cual sea la prioridad. Por eso todo error nuevo, de cualquier prioridad, tiene que terminar en Linear.

- [ ] En Sentry, crear **una sola alerta por organización** llamada “Todo error nuevo → Linear”. En la interfaz nueva se crea en *Monitors → Alerts* (verificado en la documentación de Sentry); en la vieja, en *Alerts*.
- [ ] Disparadores: cuando se crea un issue **nuevo** y cuando un issue resuelto vuelve a no resuelto (**regresión**).
- [ ] Fuente: **todos los proyectos** de la organización. Solo Owners y Managers de la organización pueden crear alertas sobre todos los proyectos (verificado). Si no tenés ese permiso, conectá cada proyecto a la alerta uno por uno.
- [ ] Acción: **Linear** (crear un issue de Linear). En el modal *Linear Settings*, elegir el team del producto, el label (`tipo:bug` y `origen:sentry`) y la prioridad (verificado).
- [ ] El modal no muestra un campo de estado. Con Triage activo en el team, los issues que crean las integraciones deberían entrar a **Triage** **(verificar)**.
- [ ] Las alertas por mail que ya existan (por ejemplo las de prioridad alta) pueden quedar, solo como aviso por mail. Ninguna otra alerta necesita la acción de Linear, así no se duplican issues.

**Opcional: análisis y arreglo desde Linear**
- [ ] Instalar el *Sentry Agent for Linear* (beta). Dejar la ejecución automática **apagada**, para que pida confirmación con un botón antes de analizar.

**Cómo comprobar**
- [ ] Forzar un error de prueba en dev: aparece en Sentry y, al rato, como issue en Linear con el ícono de Sentry.
- [ ] Completar ese issue en Linear: el error queda **resuelto** en Sentry solo (verificado: la sincronización va de Linear a Sentry).

## 4. Cloudflare y Neon

Ver las secciones 1, 8 y 9 de las guidelines.

**Neon**
- [ ] Crear dos proyectos: `<app>-dev` y `<app>-prod`.
- [ ] En cada uno, crear los roles `app_owner` (migraciones) y `app_user` (la app). Guardar las contraseñas en el gestor: Neon no las vuelve a mostrar.
- [ ] Copiar el connection string de `app_user` **sin connection pooling** (directo), porque Hyperdrive hace el pooling (verificado en la documentación de Cloudflare).

**Cloudflare**
- [ ] Crear la cuenta con el mail de la organización y agregar el dominio.
- [ ] Hyperdrive, uno por entorno, desde *Hyperdrive → Create Configuration* o con `npx wrangler hyperdrive create <app>-db-dev --connection-string="..."` (verificado). Poner el ID en el `wrangler.jsonc` de cada Worker, en `env.dev` y `env.prod`.
- [ ] Crear por entorno los buckets de R2, las colas y lo que pida la arquitectura del producto.
- [ ] Cargar los secretos de cada Worker con `wrangler secret put <NOMBRE> --env dev` y `--env prod`: claves de auth, DSN de Sentry, clave de la API de Linear si hay feedback desde la app.
- [ ] Conectar cada Worker a **Workers Builds** y cada frontend a **Pages** con el repo de GitHub, el directorio raíz y las rutas a vigilar (sección 8.5).

**Cómo comprobar**
- [ ] Un push a `develop` despliega en dev solo lo que cambió.
- [ ] Un endpoint de salud del Worker responde y llega a Neon por Hyperdrive.

## 5. GitHub Actions (CI)

- [ ] Agregar los workflows de la sección 8.5: lint, typecheck, tests, documentación y migraciones de Neon.
- [ ] Cargar los secretos en GitHub por Environment (`dev` y `prod`): connection string de `app_owner` y token de Cloudflare con permisos mínimos. El token es de la organización, no personal.
- [ ] Marcar los checks como obligatorios en la branch protection del paso 1.

**Cómo comprobar**
- [ ] Un PR con un test roto no se puede mergear.
- [ ] Un merge a `main` pide aprobación en el Environment `prod` antes de migrar.

## 6. Feedback desde la app hacia Linear (opcional)

Ver la sección 18.8 de las guidelines.

- [ ] En Linear, crear una clave de API para el workspace y guardarla **solo** como secreto del Worker (`wrangler secret put LINEAR_API_KEY`). Qué permisos mínimos alcanzan para solo crear issues **(verificar)**.
- [ ] Endpoint en el Worker con `requireAuth` y rate limit que crea el issue en **Triage** con `origen:usuario`, sin datos personales del usuario.
- [ ] Botón “Reportar un problema / Sugerir una mejora” en el frontend.

**Cómo comprobar**
- [ ] Un reporte de prueba desde dev aparece en Triage con sus labels y sin mail ni nombre del usuario.

## 7. Notion (documentación pública)

Ver la sección 12.1 de las guidelines.

- [ ] Crear el workspace de Notion **de la organización** (mail de la empresa).
- [ ] Crear la página raíz de la documentación pública: manuales, ayuda y API pública.
- [ ] Publicarla desde *Share → Publish* (verificado). Sale en una dirección `notion.site` gratis; un dominio propio requiere plan pago y un complemento.
- [ ] Activar la indexación en buscadores en el mismo menú, si se quiere que aparezca en Google (puede tardar hasta cuatro semanas).
- [ ] Opcional: conectar Notion a Claude para que los agentes actualicen las páginas. Darle acceso solo a la documentación pública **(verificar los permisos por página)**.

**Cómo comprobar**
- [ ] La página se abre desde una ventana privada del navegador.
- [ ] Las subpáginas que no deben ser públicas están marcadas como privadas.

## 8. Claude Code y los agentes

- [ ] Abrir el repo en Claude Code. Los skills de `.claude/skills/` (uno por rol) y `AGENTS.md` se leen desde el repo.
- [ ] Confirmar que están conectados el MCP de Linear (paso 2) y, si se usa, el de Notion (paso 7).
- [ ] Completar `docs/architecture/` y `docs/business/` con lo estable del producto.

**Cómo comprobar**
- [ ] Pedirle a Claude que resuma el flujo de trabajo: tiene que citar `AGENTS.md`, `TEAM.md` y la sección 18.

## 9. Primer ciclo de prueba (de punta a punta)

Con todo lo anterior listo, se prueba el circuito completo una vez:

- [ ] **Pedido:** pedirle a Claude una feature chica.
- [ ] **Spec:** el agente PO (y el Arquitecto si toca estructura) escribe el spec y lo sube como documento de Linear, vinculado al issue en **En refinamiento**.
- [ ] **Aprobación:** leerlo, comentar si hace falta y moverlo a **Listo**.
- [ ] **Implementación:** un agente toma el issue, crea la rama con el ID y abre el PR. El issue pasa solo a **En revisión**.
- [ ] **CI y review:** checks en verde y code review de un rol distinto.
- [ ] **Dev:** merge a `develop`, Cloudflare despliega en dev, el issue pasa a **En QA** y QA verifica.
- [ ] **Cierre:** el PO marca **Hecho**; el agente dejó su comentario de cierre (PR, resumen, modelo, tiempo).
- [ ] **Prod:** PR `develop → main`, aprobación, merge y deploy.
- [ ] **Error de prueba:** un error forzado llega de Sentry a Linear, y al completarlo en Linear se resuelve en Sentry.
- [ ] **Docs:** si el cambio es visible para el usuario, su página de Notion está actualizada.

Si todo esto funcionó, el proyecto está listo para trabajar con el playbook.
