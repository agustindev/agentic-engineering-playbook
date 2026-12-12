# Bootstrap: instrucciones para el agente que levanta un proyecto desde cero

> Este archivo es para **el agente** (Claude Code u otro). La guía para personas es [`PRIMEROS_PASOS.md`](PRIMEROS_PASOS.md): este runbook sigue el mismo orden y la misma numeración.

Tu trabajo: dejar un proyecto nuevo funcionando con todo este playbook (stack, equipo de agentes, Linear, Sentry, Notion, CI/CD), con todas las herramientas conectadas entre sí. Lo que puedas hacer por CLI, MCP o API, lo hacés vos. Lo que solo puede hacer la persona (crear cuentas, autorizar apps, pagar, cargar secretos), lo guiás paso a paso y esperás su confirmación.

## Prompt para arrancar (lo pega la persona)

```
Leé AGENTS.md y docs/setup/BOOTSTRAP_AGENT.md de este repo y levantá un proyecto nuevo con este playbook.
Hacé vos todo lo que puedas por CLI, MCP o API. Cuando un paso sea manual, decime exactamente qué tocar y dónde, y esperá a que te confirme.
Antes de algo pago, público o irreversible, preguntame.
Guardá el avance en docs/setup/bootstrap-state.yaml para poder retomar.
```

## Reglas

1. **Estado primero.** Al arrancar, buscá `docs/setup/bootstrap-state.yaml` en el repo del proyecto. Si existe, retomá desde el primer paso que no esté en `done`. Si no existe, copiá la plantilla [`bootstrap-state.template.yaml`](bootstrap-state.template.yaml) y completala a medida que avanzás. Actualizalo después de **cada** paso.
2. **Nunca un secreto en el estado, en el repo, en un issue ni en el chat.** En el YAML se guardan nombres e IDs públicos (nombre del workspace, ID de Hyperdrive, slug del proyecto de Sentry), nunca claves, tokens, contraseñas ni connection strings. Cuando un secreto tiene que llegar a un servicio, le das a la persona el comando para que lo corra ella (por ejemplo `wrangler secret put` o `gh secret set`, que leen el valor sin mostrarlo), o le decís dónde pegarlo en la interfaz.
3. **Preguntá antes de:**
   - cualquier cosa paga (planes, complementos, dominios);
   - cualquier cosa pública (publicar en Notion, repo público, indexación en buscadores);
   - cualquier cosa irreversible (borrar, cambiar permisos de una organización, invitar personas);
   - dar a una app acceso a una cuenta (las autorizaciones las hace siempre la persona).
4. **Un paso manual es una pausa.** Decí en pocas líneas qué hacer, en qué pantalla y qué tiene que ver la persona al terminar. Esperá a que confirme y después **verificá vos** que quedó bien antes de seguir.
5. **Verificá cada paso.** Cada paso tiene un chequeo. Si falla, no sigas: intentá corregir o explicá qué falta.
6. **No inventes.** Si una herramienta no tiene una operación que necesitás, o una ruta de menú no coincide con lo que ve la persona, decilo y pasá el paso a manual. Lo marcado **(verificar)** en `PRIMEROS_PASOS.md` se confirma en pantalla con la persona.
7. **Nada de datos personales** en issues, docs públicas ni en el repo, salvo lo que la persona pida explícitamente.

Leyenda: **[auto]** lo hacés vos · **[manual]** lo hace la persona guiada por vos · **[mixto]** parte y parte.

---

## Paso 0. Preguntas iniciales [manual]

Preguntá, de a una o en un solo mensaje corto:
- Nombre del proyecto y una línea de qué hace.
- Qué piezas tiene: web (React o Vue), API, workers de fondo, apps, extensión.
- Dominio a usar, si ya existe.
- Si es un proyecto independiente (va con su propio workspace de Linear y su propia organización de GitHub) o parte de uno existente.
- Qué cuentas ya existen: GitHub, Linear, Sentry, Cloudflare, Neon, Notion.
- Mail de la organización con el que se crean las cuentas.

Guardá las respuestas (sin datos personales innecesarios) en `project:` del estado.

**Chequeo:** el bloque `project:` del estado está completo.

## Paso 1. GitHub [mixto]

- [manual] Crear la organización de GitHub si no existe. Una organización de GitHub se conecta a un solo workspace de Linear.
- [auto] `gh repo create <org>/<repo> --private` (preguntá antes si lo quiere público).
- [auto] Copiar el playbook a la raíz, crear `main` y `develop`, primer commit.
- [auto] Branch protection en `main` y `develop` y Environments `dev` y `prod` (con aprobación en `prod`) vía `gh api`.
- [manual] Instalar la app de GitHub de Claude en la organización y darle acceso **solo** a los repos del proyecto.

**Chequeo [auto]:** `gh api repos/<org>/<repo>/branches/main/protection` responde; un push directo a `main` es rechazado.

## Paso 2. Linear [mixto]

- [manual] Crear el workspace (uno por proyecto independiente) con el mail de la organización. Plan Free.
- [manual] Crear un team y activar Triage.
- [manual] Cargar los estados de la sección 18.2 de las guidelines en *Settings del team → Issues*. Dale la lista exacta para copiar.
- [manual] Conectar el MCP de Linear: `claude mcp add --transport http linear-server https://mcp.linear.app/mcp` y `/mcp` para autenticarse.
- [auto] Crear los labels de la sección 18.5 con el MCP de Linear.
- [auto] Crear el project fijo Operación y mantenimiento con el MCP de Linear.
- [manual] Dejar apagados el agente de código de Linear y las automatizaciones que consumen créditos; notificaciones al mínimo; en GitHub, acceso de las apps solo a los repos del proyecto. Si hay una herramienta anterior, revocar sus tokens y archivarla.
- [manual] Crear las dos vistas estándar de workspace, Product development y User reports (sección 18.9). Guiar a la persona paso a paso; si el MCP de Linear permite crear vistas de workspace, hacerlo así **(verificar)**.
- [manual] Crear las plantillas de issue y la de spec (sección 18.7). Pasale el texto listo para pegar.
- [manual] Conectar GitHub con Linear siguiendo `PRIMEROS_PASOS.md`, paso 2, “Conectar GitHub con Linear”, en su orden: activar la integración en Linear; en GitHub, darle a la app de Linear acceso a `<repo>` (*Configure → Repository access*); configurar las automatizaciones (PR abierto → En revisión, merge a `develop` → En QA, con reglas por rama destino). No se usan issues de GitHub: Linear es la fuente única.

**Chequeo [auto]:** listar statuses y labels del team con el MCP y compararlos con la sección 18; crear un issue de prueba en Linear, una rama con su ID y un PR a `develop`, y ver que el issue pasa a En revisión; al mergear, que pasa a En QA. Después cerrar y borrar lo de prueba.

## Paso 3. Sentry [mixto]

- [manual] Crear o elegir la organización de Sentry.
- [auto si hay MCP o CLI de Sentry, si no manual] Crear un proyecto de Sentry por componente (cada Worker, cada frontend, cada app). Anotar los slugs en el estado.
- [manual] Instalar la integración en Sentry (*Organization Settings → Integrations → Linear*) y activarla en Linear (*Settings → Workspace → Integrations → Sentry*).
- [mixto] Crear la alerta recomendada **“Todo error nuevo → Linear”** (ver `PRIMEROS_PASOS.md`, paso 3). Si la API o el MCP de Sentry permiten crear una alerta con la acción Linear **(verificar)**, hacelo vos; si no, guiá a la persona.
- [auto] Cargar cada DSN como variable del componente (no es secreto, pero tampoco va en el código).

**Chequeo:** forzar un error en dev; aparece en Sentry y como issue en Triage de Linear; completarlo en Linear y ver que se resuelve en Sentry.

## Paso 4. Cloudflare y Neon [mixto]

- [manual] Crear las cuentas (mail de la organización) y agregar el dominio en Cloudflare.
- [manual] `wrangler login` (autorización de la persona).
- [mixto] Neon: crear `<app>-dev` y `<app>-prod` con `neonctl` si la persona te da acceso, o guiarla en la consola. Crear los roles `app_owner` y `app_user`. Las contraseñas las guarda la persona.
- [manual] La persona crea los Hyperdrive con el connection string directo (sin pooling): le das el comando `npx wrangler hyperdrive create <app>-db-dev --connection-string="..."` para que lo corra ella. Vos anotás los IDs (no son secretos) en el estado y en los `wrangler.jsonc`.
- [auto] Crear buckets de R2 y colas por entorno con `wrangler`.
- [manual] Cargar los secretos de cada Worker: le das los comandos `wrangler secret put <NOMBRE> --env dev|prod` para que los corra ella.
- [manual] Conectar cada Worker a Workers Builds y cada frontend a Pages desde el dashboard, con directorio raíz y rutas a vigilar (sección 8.5).

**Chequeo [auto]:** push a `develop`, esperar el deploy y llamar al endpoint de salud; responde y llega a Neon.

## Paso 5. GitHub Actions [mixto]

- [auto] Agregar los workflows de la sección 8.5 y marcarlos como checks obligatorios.
- [manual] Cargar los secretos por Environment: le das los comandos `gh secret set <NOMBRE> --env dev|prod` para que los corra ella.
- [auto] Control local (guidelines, sección 14.7): `pnpm add -D husky lint-staged` en la raíz, script `"prepare": "husky"` y bloque `lint-staged` en el `package.json` raíz, y `pnpm install` para instalar los hooks. Dejar `.husky/pre-commit`, `.husky/pre-push`, `.claude/settings.json` y `.claude/hooks/` como vienen con el playbook.
- Desde este paso, vos tampoco commiteás sin checks en verde ni usás `--no-verify`.

**Chequeo [auto]:** en una rama de prueba, un commit con un error de tipos es rechazado por el hook y un push con un test roto también; un `git commit --no-verify` queda bloqueado por el hook de Claude Code. Un PR con un test roto queda bloqueado en CI; un PR sano pasa. Después borrar la rama.

## Paso 6. Feedback desde la app (opcional) [mixto]

Preguntá si lo quiere. Si sí:
- [manual] La persona crea la clave de API de Linear y la carga con `wrangler secret put LINEAR_API_KEY --env dev|prod`.
- [auto] Implementar el endpoint del Worker y el botón del frontend (sección 18.8), por el flujo normal de issues y PR.

**Chequeo [auto]:** un reporte de prueba en dev llega a Triage sin datos personales.

## Paso 7. Notion [mixto]

- [manual] Crear el workspace de Notion de la organización y conectarlo a Claude, con acceso solo a la documentación pública.
- [auto] Crear la estructura de páginas (manuales, ayuda, API pública).
- [manual] Publicar (*Share → Publish*) y decidir si se indexa en buscadores. **Preguntá antes**: es público.

**Chequeo:** la página se abre desde una ventana privada.

## Paso 8. Agentes y documentación base [auto]

- [auto] Completar las plantillas `docs/architecture/README.md` y `docs/business/README.md` con lo que contó la persona en el paso 0. Lo que no sepas queda marcado como pendiente, no se inventa.
- [auto] Crear `docs/adr/0001-stack-inicial.md` desde `docs/adr/0000-plantilla.md`, con las decisiones del stack y el enlace al issue “Bootstrap” de Linear. Explicale a la persona la regla: todo cambio de definición de producto o de arquitectura deja su ADR en el mismo PR (guidelines, sección 12.2).
- [auto] Dejar un issue “Bootstrap” en Linear con el resumen del estado y los pendientes marcados **(verificar)**.

**Chequeo:** el issue existe y enlaza el repo.

## Paso 9. Ciclo de prueba de punta a punta [mixto]

Seguí el paso 9 de `PRIMEROS_PASOS.md`: pedido → spec en Linear → aprobación de la persona (Listo) → implementación → PR → CI → review → dev → QA → Hecho → `develop → main` con aprobación → prod, más un error forzado Sentry → Linear → resuelto.

**Chequeo:** todo en `done` en el estado. Cerrá con un resumen de una pantalla: qué quedó listo, qué quedó manual pendiente y qué puntos siguen **(verificar)**.
