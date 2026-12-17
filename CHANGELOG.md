# Changelog

Qué cambia en cada versión del playbook. Cada versión es un tag `vN`, el mismo número que el encabezado de las guidelines. Para traerla a un proyecto, decí **actualizar el playbook**.

Cada entrada tiene tres secciones:
- **Cambia:** lo nuevo y lo que se hace distinto.
- **Rompe:** lo que obliga a un proyecto existente a hacer algo al actualizar, con qué hacer.
- **Arreglos:** lo que estaba mal y ahora está bien.

## v47 (2026-12-17)

### Cambia

- **El código va en inglés, siempre** (guidelines 14.4, `AGENTS.md`, checklist de `CODE_REVIEW.md`, ejemplos de las guidelines y código del starter). Antes, el idioma del código lo elegía cada proyecto, con la condición de que fuera uno solo, y eso terminaba en código mezclado.
  - **En inglés:** identificadores, comentarios, nombres de los tests, URLs de la API, tablas, columnas, valores guardados (enums y estados), claves de permisos, archivos, ramas y herramientas que ven otros sistemas (MCP, CLI).
  - **En el idioma del producto:** lo que lee la persona (pantallas, errores, mails, URLs visibles de las webs), manuales, ADR y documentación.
  - **Valor y etiqueta, separados:** se guarda `in_progress` y la etiqueta "En curso" vive en la definición de la opción o en el frontend. Un valor que va en una URL visible se traduce en un solo lugar.
  - Los ejemplos de las guidelines pasaron a inglés (`/v1/tasks`, `createTask()`, `TaskCard`), igual que los comentarios, tests e identificadores del starter y de las plantillas. Las migraciones del starter no cambian: la tabla `tareas`, sus columnas y sus valores guardados quedan como están.
- El tema "Idioma del código por proyecto" sale de los pendientes (guidelines 19 y `ROADMAP.md`).

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente con código en otro idioma:** nada se rompe solo, pero la regla nueva pide pasarlo. Lo guardado (valores de enums y estados) se pasa con una migración nueva; las migraciones ya subidas no se editan. Si se renombran herramientas de un servidor MCP, los clientes conectados tienen que reconectarse.

## v46 (2026-12-16)

### Cambia

- **El arranque no se saltea el orden aunque la persona se adelante** (`GUIDED_SETUP.md` secciones 3.3 y bloque 6, `BOOTSTRAP_AGENT.md` paso 6, `CLOUDFLARE_AUTOMATION.md` sección 1, skill `iniciar`). Viene de un proyecto real: la persona preguntó qué hacía falta para Cloudflare antes de tener el código, el agente contestó solo eso (token y permisos) y ella abrió *Workers & Pages*, creó un Worker e importó el repo, que todavía no tenía el monorepo.
  - **“Si la persona se adelanta”:** el agente dice qué paso falta y por qué, propone hacerlo primero, adelanta solo lo que no depende de eso y explica en el mismo mensaje cómo va a quedar enganchado y qué no tocar en el panel.
  - **El bloque 6 empieza con 3.4 en `hecho`:** los Workers se crean desde el código del repo y se conectan a ese repo. Antes, solo 6.0 y 6.0.1.
  - **Subdominio `workers.dev` y R2 son solo del panel:** el subdominio se crea al abrir *Workers & Pages* por primera vez y R2 se habilita a mano. El 6.0 ahora pide `cloudflare.workers_subdomain`.
- **Workers Builds por API, probado para reconfigurar** (`CLOUDFLARE_AUTOMATION.md` sección 6, `scripts/cf-builds.sh`, `scripts/README.md`, `WRANGLER_AND_NEON.md` lección 7, `GUIDED_SETUP.md`). En una cuenta real, `cf-builds.sh <app> --api` reemplazó la configuración de tres Workers conectados desde el panel y quedó verificada con `GET /builds/workers/<tag>`. Conectar desde cero (`POST`) sigue sin probar. Con un build token por Worker hay que pasar `--build-token`.
  - **Trampa del `PATCH`:** deja `previews_enabled: true` pero no crea el trigger de las otras ramas, así que `develop` no construía. `cf-builds.sh --api` ahora lo crea con `POST /builds/triggers` y verifica que cada Worker tenga dos triggers.
- **Lecciones 20 y 21** en `WRANGLER_AND_NEON.md`: el Worker creado desde la primera pantalla del panel (cómo queda y qué hacer) y la cuenta nueva sin subdominio ni R2 (los mensajes de la API).

### Rompe

- Nada. En un proyecto existente con el arranque terminado no cambia nada; en uno a medio arrancar, el 6.0 suma anotar `cloudflare.workers_subdomain`.

## v45 (2026-12-16)

### Cambia

- **Registro de horas con horario, presencia y tres cifras** (guidelines 18.3, `AGENTS.md`, plantillas `HOURS.md` y `scripts/hours.mjs`, `CI_CD.md`, `starter/package.json` y el paso 7.1 del arranque). Viene de un proyecto real con varias sesiones de Claude Code en paralelo: la suma de los ⏱ no decía cuánto tiempo había pasado ni cuánto había estado la persona, y algunos tramos se habían estimado.
  - **El ⏱ lleva el horario del reloj, la presencia y la sesión:** `⏱ Tiempo: 40m · 14:10–14:50 · presencia: 12m · sesión del AAAA-MM-DD · sesión: <nombre corto> · rol: <rol> · <qué se hizo>`. Sin tiempos muertos (máquina suspendida, esperas sin trabajo): si los hubo, van varios horarios. Un tramo va en un solo issue.
  - **Tres cifras:** **presencia** (el tiempo de la persona: sus mensajes, desde 2 minutos antes de cada uno, uniendo los que están a 15 minutos o menos), **neto** (el tiempo de reloj con alguna sesión trabajando; lo que corre en paralelo cuenta una vez) y **bruto** (el trabajo de cada sesión, sumado).
  - **`npm run hours`** (plantilla `scripts/hours.mjs`, sin dependencias) las calcula por día, semana y mes desde los registros locales de Claude Code (`~/.claude/projects/`). `--tramo HH:MM-HH:MM` da la presencia de un tramo para el ⏱; `--md` da el documento entero. Lo que no deja registro local (por ejemplo, claude.ai) va por día en `scripts/hours-extra.json`.
  - **Reporte de horas:** un documento de Linear del team que se reemplaza entero con `npm run hours -- --md --person <nombre>`, por semana y por mes (y por día, plegado). Reemplaza al reporte mensual que sumaba los ⏱ a mano.
  - **`HOURS.md`**: el detalle (formato, cómo cargar un tramo que faltó, el cálculo y sus límites), copiado a la raíz con las plantillas.

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:** solo si el proyecto registra tiempo. Copiar `playbook/setup/templates/HOURS.md` a la raíz y `scripts/hours.mjs` y `scripts/hours-extra.json` a `scripts/`, sumar `"hours": "node scripts/hours.mjs"` al `package.json` raíz y traer la regla de `AGENTS.md`. Los ⏱ viejos quedan como están (sin horario ni presencia); las cifras de `npm run hours` se recalculan desde los registros locales que todavía haya. Si la carpeta del repo no se llama como el proyecto, pasar `--project`.

## v44 (2026-12-14)

### Cambia

- **Una sola revisión de código, todo junto antes del pase a prod** (`playbook/team/CODE_REVIEW.md`, `TEAM.md`, guidelines 8.1, 14 y 18, `AGENTS.md`, `CI_CD.md`, `GETTING_STARTED.md`, `BOOTSTRAP_AGENT.md` y los skills de los roles). Viene de un proyecto real: aun en segundo plano, revisar cada push sumaba tiempo y vueltas en dev, donde no hace falta.
  - **En dev no hay code review por cambio**, tampoco el de las migraciones antes del push. Antes de cada push siguen lint, typecheck y los tests de lo que se tocó; con una migración nueva, además los tests de base en local. Si después aparece algo en una migración, se corrige con otra.
  - **Antes de `npm run release`**, un subagente por revisor, en paralelo, revisa todo lo que entró desde el último tag. Lo bloqueante se arregla antes de abrir el PR `develop → main`, y el resultado queda en el PR.
  - Prod no cambia: `release-checks` corre todo de cero, las migraciones de prod las aplica el CI y `release` verifica prod.

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:** traer `playbook/team/`, las guidelines, `AGENTS.md` (la regla de oro de la revisión) y los skills. Un proyecto que prefiera seguir revisando cada push puede dejarlo así y anotarlo como adaptación en su `AGENTS.md`.

## v43 (2026-12-14)

### Cambia

- **Sin drawers para contenido: modales anchos** (`playbook/guidelines/UI_STANDARD.md`, secciones 1, 3, 4.1, 4.4, 4.7, 4.9 y 5; guidelines 4.6; skills `estandar-ui`, `ux-ui-designer` y `frontend-dev`). Viene de un proyecto real, donde el único panel lateral (el de un perfil con su matriz de permisos) quedaba angosto y distinto del resto: se pasó a un modal centrado de dos columnas, como los de las apps actuales.
  - **Default sugerido: el drawer no se usa para contenido**, solo para el menú de navegación en mobile. El detalle de una fila, los formularios y los filtros avanzados van en un modal.
  - **Modal ancho, de dos o tres columnas**, reemplaza al “modal de dos columnas” y al drawer: maestro-detalle sin salir del listado, datos más una lista o matriz, formulario más vista previa, muchos datos cortos. En mobile, las columnas se apilan.
  - **Modal con pasos:** stepper arriba con los pasos numerados y su nombre; Cancelar a la izquierda, Atrás y Siguiente a la derecha, y el último botón dice la acción. Solo para pasos que dependen uno del otro.
  - **Modal de ajustes:** la lista de secciones a la izquierda y el contenido de la elegida a la derecha.
  - El modal ancho de detalle tiene URL propia, como antes el drawer. El estándar del proyecto fija cuántos anchos de modal hay y qué grilla usa cada uno.
  - El estándar de UI genérico pasa a la versión 2.

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:** traer `playbook/guidelines/UI_STANDARD.md` y los skills `estandar-ui`, `ux-ui-designer` y `frontend-dev`. El estándar del proyecto (`playbook/design/UI_STANDARD.md`) no se pisa: si usa drawers para contenido, puede seguir así (decisión del proyecto) o pasarlos a modal ancho cuando toque esas pantallas, y anotar la decisión en su estándar.

## v42 (2026-12-14)

### Cambia

- **Dev rápido: la revisión va después del push, y todo junto antes de prod.** Viene de un proyecto real, donde tres cambios chicos tardaban unos 45 minutos en llegar a dev por los revisores que frenaban el push, la suite con base corrida en local y la sesión esperando al CI y al deploy. Reemplaza la revisión según el riesgo de la v41 (`playbook/team/CODE_REVIEW.md`, “Cuándo se revisa” y “Cómo se corre la revisión”; guidelines 8.1, 14.6, 14.7, 18.2 y 18.3).
  - **Antes del push:** lint, typecheck y los tests de lo que se tocó. Una migración nueva, además, corre los tests de base y la revisan Datos y Seguridad antes del push, porque una vez subida no se edita y se aplica en dev enseguida.
  - **Después del push:** un subagente revisor en segundo plano, con los roles que correspondan. Lo bloqueante se arregla en el commit siguiente. El issue pasa a En revisión al pushear, y a En QA con la revisión sin bloqueantes.
  - **La suite completa, con base, la corre el CI.** No se corre en local ni se espera al CI o al deploy de dev con la sesión frenada: se mira al final y, si el CI falla, se arregla enseguida.
  - **Antes del pase a prod:** los revisores revisan juntos todo lo que entró desde el último tag (`git log -p <último tag>..HEAD`) y lo bloqueante se arregla antes del PR `develop → main`. Los controles de prod no cambian.
  - Sale la línea `Revisión: agrupada`: antes de prod se revisa todo.
- **Subagentes solo para lo grande** (`TEAM.md` y `AGENTS.md`): los cambios chicos y medianos los hace el agente principal, sin subagentes, porque cada uno cuesta minutos de arranque, contexto e integración. Los subagentes en paralelo quedan para trabajo grande e independiente, con un encargo acotado: no corren la suite completa ni escriben documentación que nadie pidió. Y sin extras por defecto: si el pedido es simple, nada de virtualización, guías ni tests exhaustivos que nadie pidió.
- **Patrón de listados** (guidelines 3.1, 4.7, 14.8 y regla 16; `UI_STANDARD.md`, secciones 3, 4.4, 4.5 y 4.9, y la plantilla). Viene del mismo proyecto, donde cada listado paginaba distinto, devolvía la entidad completa y los selectores eran `<select>` nativos.
  - **API:** cursor opaco con keyset (base64url de los valores de orden y el id; inválido, `400 invalid_cursor`), `limit` de 1 a 100 con 50 por defecto, `search` para el texto, respuesta `{ data, nextCursor }`, orden útil con el id al final y un solo helper compartido para el `limit + 1` (`database/src/pagination.ts`). La lista devuelve un resumen con lo que muestra la pantalla y `GET /:id`, la entidad completa.
  - **Front:** un solo `useInfiniteList` sobre `useInfiniteQuery`, scroll infinito con un centinela (`IntersectionObserver`) y un “Cargar más” visible de respaldo, virtualización solo cuando la lista se hace larga, el detalle se pide al abrir la fila y una fábrica de claves de query por feature. Los selectores son un `Combobox` con buscador (con shadcn/ui, `Popover` + `Command`, sobre `cmdk`), nunca `<select>` nativo, con búsqueda en el servidor si el listado es grande.
  - El estándar de UI de cada proyecto ya no elige entre paginación numerada o infinita: la carga de a tandas la fijan las guidelines.
  - El starter todavía no sigue el patrón (usa el id crudo como cursor y un `<select>` nativo en tareas): queda en el [`ROADMAP.md`](ROADMAP.md).

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:**
  - Reemplazar en `playbook/team/CODE_REVIEW.md` “Cuándo se revisa” y “Cómo se corre la revisión”, y traer `TEAM.md`, los skills (`architect`, `backend-dev`, `code-reviewer`, `data-dev`, `frontend-dev`, `security-reviewer` y `ux-ui-designer`), la plantilla del PR y las reglas de oro de revisión, checks y subagentes del `AGENTS.md` del proyecto.
  - Si el proyecto marcó commits con `Revisión: agrupada` desde el último tag, entran en la revisión de todo lo que entró antes del próximo pase a prod: no hace falta nada más.
  - En el CI no cambia nada.
  - Los listados que ya existen se pasan al patrón nuevo cuando se tocan. Si el `UI_STANDARD.md` del proyecto eligió paginación numerada, se actualiza (o se deja un ADR que explique la excepción).

### Arreglos

- **Las guidelines decían que lo lento de los hooks iba al push** (sección 14.7): desde la v41, `pre-push` no corre tests. Lo lento, la suite completa con base, va al CI.
- **El `README` decía que el code review era antes de subir a `develop`.** Ahora dice cuándo se revisa.
- **El ejemplo de `useTasks` de la sección 4.3** traía el listado entero como un array; ahora usa `useInfiniteList` y la fábrica de claves.

## v41 (2026-12-14)

### Cambia

- **Dev más liviano, prod igual.** Viene de un proyecto real, donde cada push tardaba minutos y un error de los tests de base recién apareció en el pase a prod.
  - **Tests de base en el CI de cada push.** El job `checks` de la plantilla `ci.yml` levanta un Postgres del CI. Corre `turbo run lint typecheck test` sobre todo el monorepo, con el caché de turbo guardado en el caché de GitHub Actions: solo se vuelve a correr lo que cambió desde la última corrida en verde (guidelines, sección 8.5).
  - **`release-checks` no cambia:** corre todo de cero, sin el caché.
  - **`pre-push` ya no corre tests.** Solo bloquea los pushes a `main`, así pushear tarda segundos. En local se corren lint, typecheck y los tests de lo que se tocó (sección 14.7).
- **Revisión según el riesgo** (`playbook/team/CODE_REVIEW.md`, “Cuándo se revisa”). Casi todo se sigue revisando antes del push: código, base, auth y permisos, secretos, CI/CD, UI, documentos que definen reglas y tests que se aflojan. Los cambios chicos que no cambian nada de eso (docs que no definen reglas, tests nuevos o más estrictos y arreglos de una o dos líneas sin cambio de comportamiento) llevan `Revisión: agrupada` en el commit. Un Code Reviewer los revisa juntos antes de `npm run release` y verifica que cada uno admitía ir agrupado.

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:**
  - Traer `.husky/pre-push` y la plantilla `ci.yml`. Si el proyecto adaptó su `ci.yml`, sumarle al job `checks` el servicio `postgres`, `TEST_DATABASE_URL` y los pasos del caché de turbo, y cambiar `turbo run … --filter="...[$BASE]"` por la corrida completa: con caché y cancelación, el filtro perdería los cambios de los pushes cancelados.
  - En `turbo.json`, pasar `TEST_DATABASE_URL` de `passThroughEnv` a `env` en la tarea `test`, y sumar `"globalDependencies": ["eslint.config.mjs", ".nvmrc"]` (y cada archivo de configuración compartido de la raíz): turbo no los ve si no están ahí, y un cambio de reglas de lint o de versión de Node no se revisaría.
  - La plantilla `ci.yml` pasa a `cancel-in-progress: true` también en los pushes a `develop`: el caché de turbo hace que la corrida siguiente revise lo que quedó sin revisar. Si el proyecto adaptó su `ci.yml` y no usa el caché, que no lo cambie.
  - Traer la regla de revisión al `AGENTS.md` del proyecto, y los skills `code-reviewer`, `backend-dev` y `frontend-dev`, `CI_CD.md` (sección 9) y la plantilla del PR, que suman la revisión agrupada.

### Arreglos

- **Las guidelines decían que el hook `Stop` corría tests.** Corre lint y typecheck, como dice el hook (sección 14.7).
- **Pushes a `develop` sin revisar.** La plantilla `ci.yml` no cancelaba pushes en curso, pero GitHub igual cancela los que quedan en espera en el mismo grupo, y esos cambios no se revisaban nunca. Con el caché de turbo, la corrida siguiente los revisa.

## v40 (2026-12-14)

### Cambia

- **Archivos y carpetas en inglés.** Los documentos se llaman `GUIDED_SETUP.md` (antes `ARRANQUE_GUIADO.md`), `GETTING_STARTED.md` (`PRIMEROS_PASOS.md`), `DATABASE.md` (`BASE_DE_DATOS.md`), `CLOUDFLARE_AUTOMATION.md`, `WRANGLER_AND_NEON.md`, `UI_STANDARD.md` (`ESTANDAR_DE_UI.md`), `COSTS.md`, `TEMPLATES.md`, `PROVIDERS.md` y `FUNCTIONAL.md`. Las carpetas `playbook/references/` (antes `referencias/`, con `database-connection/` y `protected-by-default/`) y `playbook/setup/templates/` (antes `plantillas/`). La plantilla de ADR es `0000-template.md`. Los hooks son `block-no-verify.sh` y `checks-before-finishing.sh`, y los scripts `detect-state.sh`, `gh-initial-repo.sh`, `generate-diagrams.py` y `rename.mjs`. En el starter: `db:initial-admin` (antes `db:admin-inicial`), `migrations.test.ts` y los archivos de la feature de ejemplo en `tasks` (`TasksPage`, `TasksList`, `useTasks`). El contenido sigue en español, y no cambian los nombres de los skills, las tablas, los permisos ni las URLs (`/v1/tareas`).

### Rompe

- **API del starter:** el recurso de ejemplo pasa de `/v1/tareas` a `/v1/tasks`, con `title` y `status` en lugar de `titulo` y `estado`. Un proyecto ya arrancado tiene su propio código y no cambia nada; uno nuevo arranca con la versión en inglés.
- `npm run hours -- --span` reemplaza a `--tramo`, que se sigue aceptando.
- **Actualizar el playbook en un proyecto existente:** los archivos del playbook se traen con el nombre nuevo, y los viejos se borran. Los archivos del proyecto que citan rutas del playbook (`AGENTS.md`, `CLAUDE.md`, `SETUP_STATUS.md`, sus ADR) se actualizan con los nombres nuevos. Si el proyecto salió del starter, renombrar `db:admin-inicial` a `db:initial-admin` en `database/package.json`, y `.claude/settings.json` tiene que apuntar a los hooks nuevos.

### Arreglos

- **Costos** (`COSTS.md`): la columna de Cloudflare estaba sobrestimada en 100.000 y 1 millón de usuarios. La sección 4.1 trae el desglose por componente. La tabla del backup separa R2 y egress de Workers Paid, así 1.000 usuarios no parece más caro que 5.000. El gráfico de costos está al día.
- **Plantilla de landing** (`TEMPLATES.md`): nombra React (o Vue) prerenderizado con Vite como opción.

## v39 (2026-12-13)

### Cambia

- **Criterios de formularios en el estándar de UI** (`ESTANDAR_DE_UI.md`, secciones 3 y 4.5, y la plantilla): orden de carga (primero quién es, después lo que depende de eso, al final lo específico), el mismo dato se carga igual en todas las pantallas (un grupo repetido es un componente), pares en la misma fila con una grilla por sección, columnas según el ancho de la superficie y campos que ocupan lo que pide su contenido, filas que no se desalinean, datos fijos como dato y no como campo deshabilitado, y valores deducibles que se proponen sin pisar lo que escribió la persona.
- **Público y legibilidad** (`ESTANDAR_DE_UI.md`, secciones 3 y 4.8): el estándar define quién usa el producto y de ahí salen los tamaños de letra y de controles. Tamaños de referencia y, si hace falta, preferencias de apariencia (tamaño de letra, color, tema) que escalan toda la interfaz.

## v38 (2026-12-13)

### Cambia

- **Todo cambio de la base va por migración, también los datos** (guidelines 14.8, 15.4 y regla 11 de la sección 16): estructura, catálogo de permisos, rol `admin`, perfiles prearmados, configuración base y el admin por defecto van en migraciones versionadas, nunca a mano sobre la base. Las migraciones de datos son idempotentes y no pisan lo que se editó desde la app. Los seeds quedan solo para datos de prueba de dev. El PR `develop → main` replica en prod la estructura y los datos precargados probados en dev, y `release-checks` aplica todas las migraciones desde cero.
- **La base vive en `database/`** (`database/migrations`), no en `packages/db`. El paquete sigue llamándose `@<scope>/db`. Con varias bases: `database-<nombre>/`.
- **Admin por defecto como migración** (guidelines 5.7): crea la cuenta en Neon Auth con el hash de Better Auth (scrypt), su perfil con `must_change_password = true` y el rol `admin`, con un id fijo e idempotente. El pase a prod lo crea con las demás migraciones, sin variables ni secretos del admin en GitHub.
- **`npm run db:admin-inicial`** (starter, `database/scripts/admin-inicial.ts`): lo corre la persona en su terminal en el arranque (paso 3.4.2). Genera una contraseña aleatoria de 24 caracteres, la muestra una sola vez y escribe la migración solo con el hash. Se niega a correr sin terminal, así el agente nunca ve la contraseña. Con `-- --nueva` genera otra contraseña si se perdió antes del primer ingreso.
- **Cambio de contraseña obligatorio en el primer ingreso** (guidelines 5.7, starter): con `must_change_password = true`, toda ruta protegida responde `403 password_change_required` salvo `GET /v1/auth/me`, `POST /v1/auth/password/change` y `POST /v1/auth/sign-out`. Lo controla `passwordChangeGuard` de `@<scope>/auth-guard`, en el mismo punto que la sesión. El backoffice lleva a la pantalla de cambio y no deja navegar a otra; el cambio no acepta la misma contraseña, baja la marca y cierra las otras sesiones.

### Rompe

- **`packages/db` pasa a `database/`.** Al actualizar: `git mv packages/db database`, sumar `"database"` a los `workspaces` del `package.json` raíz, regenerar el lock con `npm install`, y cambiar las rutas en los workflows (`working-directory: database`, `paths: ["database/migrations/**"]`), en CODEOWNERS, en la configuración de ESLint y Prettier, y en los watch paths de Workers Builds (`database/*` en lugar de `packages/db/*`).
- **Sale el patrón `BOOTSTRAP_ADMIN_USER_IDS`.** El primer admin ya no se da por variable de entorno: se crea con `db:admin-inicial` y la migración del admin. Los tests que lo usaban dan el rol con un helper (`grantAdmin()` en el starter).
- **Un proyecto existente suma `user_profiles` y el guard de cambio de contraseña** (migración `0002_user_profiles.sql` del starter como modelo). Si ya tiene un admin creado a mano, no hace falta la migración del admin: un usuario sin perfil cuenta como que no tiene que cambiar la contraseña.

## v37 (2026-12-13)

### Cambia

- **Un agente por defecto, varios solo en paralelo** (`TEAM.md` y `AGENTS.md`): trabaja un solo agente que cambia de skill según la fase (spec, UX/UI, datos, back, front) y deja escrita la entrega de cada una. Los agentes separados se usan solo para trabajo que puede ir en paralelo: la revisión (siempre), piezas independientes con el contrato ya cerrado e investigación que no bloquea. El agente principal coordina: prepara, escribe un encargo por subagente, integra, verifica y registra; los subagentes no commitean ni mueven estados.

### Rompe

- Reemplaza la regla anterior de `TEAM.md`, que mandaba agentes separados por rol para el trabajo grande o nuevo. Un proyecto que la copió en sus propios documentos la actualiza al traer esta versión.

## v36 (2026-12-13)

### Cambia

- **Portada en inglés y más simple.** `README.md` queda en inglés y `README.es.md` en español, los dos cortos: qué es, cómo arrancar, los pasos, stack y procesos, cómo fluye el trabajo y dónde está cada cosa. Requisitos en detalle, preguntas frecuentes, glosario, versiones y el mapa del repo pasan a [`playbook/FAQ.md`](playbook/FAQ.md). Sale `README.en.md`.
- **Diagramas nuevos en SVG** en lugar de Mermaid: la infraestructura en Cloudflare (`playbook/assets/infraestructura.svg`) y el flujo de un issue en Linear (`playbook/assets/flujo-en-linear.svg`), al día con el proceso actual. Se generan con `playbook/assets/generar-diagramas.py`: se edita el contenido ahí y se vuelve a generar, no se editan los SVG a mano.

## v35 (2026-12-13)

### Cambia

- **Framework del frontend elegido en el arranque** (paso 2): React o Vue según el documento funcional, con los criterios de `PLANTILLAS.md` (sección 6), y queda en la arquitectura, el ADR 0001 y `SETUP_STATUS.md`. El starter trae Vue.
- **Escritorio y mobile**: Electron para escritorio (sale Tauri); Capacitor o PWA como opciones de mobile además de React Native.
- **`withDb` se monta solo con sesión** (14.8 y `referencias/conexion-a-la-base`): `onlyWithSession(withDb)`, porque `sessionGuard` deja pasar las rutas públicas y con `withDb` a secas el login abría conexión.
- **El repo pasa a la organización [`beaglecoder`](https://github.com/beaglecoder)**: todos los enlaces apuntan a `github.com/beaglecoder/agentic-engineering-playbook`. GitHub redirige la URL vieja, pero conviene actualizar el `origin` de los clones (`git remote set-url origin https://github.com/beaglecoder/agentic-engineering-playbook`).
- **Foco en la empresa de una persona**: el README, su versión en inglés y `TEAM.md` presentan el playbook como el de una persona con un equipo de agentes, con todas las premisas (infraestructura escalable y segura, arquitectura y patrones definidos, dev y prod, operación, costo cero al inicio). Más personas pueden sumarse con el mismo proceso.
- **Starter de código** en `playbook/starter/`: monorepo con `site`, `backoffice`, `api`, `packages/db` y `packages/auth-guard`, con un ejemplo de “tareas” de punta a punta. Ya cumple los patrones de protección por defecto (5.6) y de conexión a la base (14.8).
- **Protección por defecto (guidelines 5.6):** todo exige sesión salvo una lista de rutas públicas con método y path exactos, un solo control antes de los controllers, y un test que lo comprueba. Lo mismo en el router del backoffice.
- **Conexión a la base (guidelines 14.8):** ninguna app arma conexiones ni lee credenciales; `withDb` en `@<scope>/db/hono`, montado después del control de sesión; las credenciales viven solo en Hyperdrive.
- **Estándar de UI por proyecto** (guidelines 4.6 y `playbook/guidelines/ESTANDAR_DE_UI.md`) y skill `estandar-ui`: cada proyecto define su estética y sus patrones de pantalla antes de la primera pantalla, y las pantallas componen esos patrones.
- **Implementaciones de referencia** en `playbook/referencias/` (protección por defecto y conexión a la base), para adaptar los patrones a otro stack o a multirepo.
- **Arranque:**
  - **Modo rápido:** el starter desplegado en `workers.dev` sin Linear, Sentry, Neon ni dominio, para probar en menos de una hora.
  - `gh-repo-inicial.sh`: el script que deja listo el repo inicial del proyecto en GitHub.
  - Detecta si el proyecto salió de clonar el playbook por URL o de “Use this template”, y nunca pushea el proyecto al repo del playbook.
  - **Actualizar el playbook** trae el último tag, no la punta de `main`.
  - Ayudas por navegador (Claude in Chrome) y por MCP en los pasos de la persona.
- **Coherencia en todos los documentos y skills:**
  - Push directo a `develop` y un único PR `develop → main`, en todos los docs y skills.
  - npm por defecto; pnpm si el repo tiene `pnpm-lock.yaml`.
  - Se saca Cloudflare Access: la autenticación es solo Neon Auth.
  - `NEON_AUTH_URL` como nombre único de la URL de Neon Auth.
  - **Hecho** quiere decir “en prod”: un issue pasa a Hecho con el merge del PR `develop → main`.
- **Plantillas nuevas:** `.nvmrc`, `e2e.yml`, `CODEOWNERS` y `dependabot.yml`.
- **Operación y soporte:** cómo se atiende un error de prod, de Sentry a Linear, con `/health`, logs y vuelta atrás.
- **Costos:** el costo del agente (Claude Code) como primer costo, y cuándo pasar a pago en cada servicio.
- **Proyecto abierto:** licencia MIT, `CONTRIBUTING.md` (con el camino de vuelta de un proyecto al playbook), `SECURITY.md`, `CODE_OF_CONDUCT.md`, `ROADMAP.md`, plantillas de issues y `README.en.md`. Diagramas del README en Mermaid, con el modelo actual.
- **CI del propio repo:** shellcheck, actionlint, links relativos y tests de los hooks.

### Rompe

- **Proyectos con auth ruta por ruta:** pasan al control de sesión único con lista de rutas públicas (5.6) y suman el test de rutas protegidas. Referencia: `playbook/starter/` o `playbook/referencias/proteccion-por-defecto/`.
- **Proyectos con pnpm:** si sus hooks siguen llamando a pnpm, están bien; no hay que cambiar nada. El cambio a npm por defecto es para proyectos nuevos.
- **Proyectos que cargaron secretos de dev con el script viejo:** ese script los mandaba a prod. Revisá los secretos de prod de cada Worker (`npx wrangler secret list` desde `apps/<app>`) y, si alguno tiene el valor de dev, volvé a cargar el de prod. Los de dev van al Preview `dev`.
- **Proyectos con Cloudflare Access:** se puede dejar, pero el playbook ya no lo configura ni lo revisa. La autenticación la hace la app con Neon Auth.

### Arreglos

- **Seguridad:**
  - Los scripts ya no imprimen connection strings.
  - Los secretos de dev se cargan en el Preview `dev` (antes iban a prod).
  - `release.yml` con permisos mínimos.
  - El hook que bloquea `--no-verify` es más robusto y ya no depende de `jq`.

## v33 y anteriores

Hasta v33 el historial está en los commits del repo (`git log`). Los hitos recientes:

- **v33:** se bloquean commits y pushes a `main` desde la máquina, y se suma la sección de ayudas del arranque guiado (CLI, MCP y navegador).
- **v32:** cambia el modelo de ramas: push directo a `develop` (dev, con Worker Previews), un único PR `develop → main` (prod) con versión `vX.Y.Z`, tag y plantillas de workflows listas para copiar.
