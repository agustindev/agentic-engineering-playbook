# Arranque guiado: cómo te lleva el agente cuando decís “iniciar”

> Este archivo es para **el agente**. La persona solo abre Claude Code en la carpeta del proyecto y dice **iniciar** (o `/iniciar`, `start`, `/start`, `init`). El resto lo conduce el agente con este protocolo.
>
> **Idioma:** el agente conversa en el idioma de la persona, aunque estos documentos estén en español.

Este documento define **cómo** se conduce el arranque: de a un paso por vez, verificando cada uno y dejando registro. **Qué** se hace en cada paso, con detalle, está en [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md) (misma numeración) y, para la persona, en [`GETTING_STARTED.md`](GETTING_STARTED.md). Si este archivo y esos dos difieren en el detalle de un paso, manda el detalle de esos dos; en el protocolo (orden, registro, verificación), manda este.

## 1. Qué tiene que sentir la persona

- No se tiene que acordar de nada: el agente sabe qué sigue y se lo dice.
- Ve un solo paso por vez, con qué tiene que hacer, dónde y qué va a ver al terminar.
- Nada se da por hecho sin una prueba: un comando, una respuesta de una API o lo que la persona confirma en pantalla.
- Puede cortar cuando quiera. Al volver a decir **iniciar**, el agente sabe dónde quedó.
- En lo que le toca hacer a ella, el agente le ofrece ayuda concreta: hacerlo juntos en el navegador o con un MCP, no solo un texto con instrucciones (sección 3.6).

**A dónde llega.** Al terminar, el proyecto queda como el de referencia que se armó con esta guía: `site`, `backoffice` (o `web`) y `api` en Cloudflare Workers, con dev (`dev-<worker>`) publicado en cada push a `develop` y prod en cada merge a `main`; base en Neon con un proyecto por entorno; CI en cada push; cada pase a prod es una versión `vX.Y.Z` con tag, migración y verificación automáticas; `/health` dice entorno, versión y base; Sentry crea issues en Linear; hooks locales que frenan código roto y commits a `main`; y la primera versión en prod.

**Modo rápido: probalo en 30 minutos.** Si la persona dice “modo rápido”, “probar” o algo parecido, el agente hace solo lo mínimo para ver el playbook andando, sin relevamiento ni arquitectura:
- **Bloque 0:** solo 0.1 (GitHub) y 0.3 (Cloudflare).
- **Bloque 3:** 3.2 a 3.5. Sin organización: un repo en la cuenta personal vale (3.1 queda `después`).
- **Bloque 6 mínimo:** 6.0 a 6.3. El starter desplegado en `*.workers.dev` con `npx wrangler deploy` desde cada app, sin Workers Builds, Neon ni dominio. Lo que el starter necesita de la base queda sin responder hasta tener Neon (ver `playbook/starter/STARTER.md`).
- **Todo lo demás** queda `después` en `SETUP_STATUS.md`, con el motivo “modo rápido”: Linear, Sentry, Neon, dominio, CI/CD. El modo queda anotado en el registro.

No es un proyecto listo para desarrollar: no hay relevamiento, arquitectura, CI ni Linear. Para seguir, la persona dice **iniciar** y el agente retoma el modo completo desde el primer paso abierto, empezando por los bloques 1 y 2 (sin ellos no se desarrolla).

## 2. El registro: `SETUP_STATUS.md`

El avance vive en **`SETUP_STATUS.md`, en la raíz del repo del proyecto**. Es el único registro del arranque: la persona lo puede leer, y cualquier agente que lo abra sabe qué está hecho, qué falta y cómo se comprobó.

**Se crea** copiando [`SETUP_STATUS.template.md`](SETUP_STATUS.template.md) la primera vez que alguien dice iniciar. **No se borra** al terminar: queda como constancia de cómo se armó el proyecto.

### 2.1 Formato

Tiene cuatro partes, en este orden, y no se le agregan otras:

1. **Encabezado:** nombre del proyecto, URL del playbook (el repo del que salió la copia: el original o un fork), versión del playbook (el tag `vN` y el commit de los que salió, con su fecha: `v34 · abc1234 (AAAA-MM-DD)`), el modo (completo o rápido) y fecha de la última actualización.
2. **Datos del proyecto:** solo nombres e IDs públicos (org de GitHub, repo, workspace y team de Linear, nombres de los Workers, scope del monorepo, gestor de paquetes, dominio, slugs de Sentry, IDs de Hyperdrive). **Nunca** claves, tokens, contraseñas, connection strings ni datos personales. Es un resumen: la lista completa de IDs está en `infra.properties` (sección 2.3).
3. **Pasos:** una tabla con una fila por paso del catálogo (sección 5), con estas columnas exactas:

   | Columna | Qué va |
   |---|---|
   | `ID` | El ID del catálogo, por ejemplo `3.4`. No se renumera. |
   | `Paso` | El nombre corto del catálogo. |
   | `Quién` | `agente`, `persona` o `los dos`. |
   | `Estado` | Uno de los estados de la sección 2.2. |
   | `Fecha` | `AAAA-MM-DD` del último cambio de estado. |
   | `Cómo se verificó` | La prueba, en una línea: el comando y lo que devolvió, o “confirmó la persona: <qué vio y dónde>”. Si el estado no es `hecho` ni `hecho antes`, qué falta. |

4. **Registro:** una línea por cambio, la más nueva abajo: `AAAA-MM-DD · <ID> · <estado> · <nota corta>`. Ahí también quedan los puntos **(verificar)** abiertos y las decisiones de la persona (“no usa Sentry por ahora”).

### 2.2 Estados

| Estado | Cuándo |
|---|---|
| `pendiente` | Todavía no se empezó. |
| `en curso` | El agente lo está haciendo. |
| `esperando a la persona` | El paso es de la persona y el agente le dijo qué hacer. |
| `hecho` | Se hizo en este arranque **y** se verificó. |
| `hecho antes` | Ya estaba hecho cuando se empezó a registrar; el agente lo **verificó** igual. |
| `no aplica` | El producto no lo lleva (por ejemplo, Notion sin documentación pública). Con el motivo en “Cómo se verificó”. |
| `después` | La persona decidió dejarlo para más adelante (por ejemplo, Neon o el dominio). Con el motivo. |
| `bloqueado` | Algo impide seguir. Con qué falta y quién lo destraba. |

Reglas del registro:
- **Sin prueba no hay `hecho`.** Si no se pudo verificar, queda `esperando a la persona` o `bloqueado`, nunca `hecho`.
- **Se actualiza al cerrar cada paso**, antes de proponer el siguiente, no al final de la sesión.
- **Se commitea al terminar cada bloque** (0, 1, 2, 3…) con el mensaje `chore(setup): bloque <N> del arranque`. Antes de que el proyecto tenga su propio historial (paso 3.3) vive solo en la carpeta. Desde ahí, el commit va directo a `develop`, sin PR (guidelines, sección 8.1). Entre un commit y otro, manda el archivo local.
- Un paso que pasa a `después` o `no aplica` lo decide la persona, no el agente.

### 2.3 La referencia rápida: `infra.properties`

Además del registro, cada proyecto tiene **`infra.properties` en la raíz del repo**: todos los IDs de infraestructura a mano, en formato `clave=valor`, uno por línea. El ID de la cuenta de Cloudflare y su subdominio `workers.dev`, el nombre, tag y URL de cada Worker, los IDs de Hyperdrive y en qué cuenta quedaron, la organización de Neon, sus dos proyectos (`neon.project_id` es prod y `neon.dev.project_id` es dev), región y ramas, el repo de GitHub, el workspace y team de Linear y los proyectos de Sentry. El formato y todas las claves están en [`infra.properties.example`](infra.properties.example).

- **Se commitea**, porque solo tiene IDs que no son secretos. Tokens, contraseñas y connection strings van en `.env.local` (ignorado por git).
- **Lo crea el agente** junto con `SETUP_STATUS.md`, copiando el ejemplo, y **lo completa en cada paso** que produce un ID: el paso no está `hecho` hasta que su ID está anotado.
- **Los scripts lo leen y lo actualizan** ([`scripts/`](scripts/README.md)): sacan de ahí la cuenta de Cloudflare en lugar de preguntarla, y frenan si no coincide con la del entorno.
- Cuando la persona pide un ID (“¿cuál es el account de Cloudflare?”), el agente lo busca primero ahí.

## 3. El protocolo, cada vez que la persona dice “iniciar”

### 3.1 Ubicarse

1. **¿Dónde estoy?** Corré `bash playbook/setup/detect-state.sh` desde la raíz. Es de solo lectura: lista lo que se puede comprobar por comandos (git, GitHub, monorepo, Workers, Wrangler) y no cambia nada.
2. **¿De dónde salió esta carpeta?** Sin `SETUP_STATUS.md`, hay tres casos (`detect-state.sh` los distingue):
   - **Copia clonada del playbook:** `origin` apunta a la URL del playbook (el campo “URL del playbook” de [`SETUP_STATUS.template.md`](SETUP_STATUS.template.md)), o el `README.md` empieza con `# Agentic Engineering Playbook` y el historial trae los tags del playbook (`v34`, `v35`…: un solo número). Es un proyecto nuevo sobre un clon del playbook o de un fork: **no se pushea nunca a ese `origin`**. El historial y el remoto se rehacen en el paso 3.3.
   - **Creado con “Use this template” de GitHub:** el `README.md` es el del playbook y existe `playbook/setup/GUIDED_SETUP.md`, pero el historial es nuevo (sin tags del playbook) y `origin` es el repo del proyecto. Se conserva: el paso 3.3 solo verifica.
   - **Repo que ya existía**, al que se le trajo el playbook (sección 4): `origin` es el del proyecto y se conserva.
   En los dos últimos casos, la versión del playbook sale del encabezado de las guidelines (`Versión 35` es el tag `v35`) y su commit de `git ls-remote <url-del-playbook> 'refs/tags/v34^{}'`.
3. **¿Hay registro?**
   - Si existe `SETUP_STATUS.md`: leelo, mostrá en tres líneas dónde quedó (qué bloques están hechos, qué falta, cuál es el próximo paso) y seguí desde el **primer paso** que no esté en `hecho`, `hecho antes`, `no aplica` ni `después`.
   - Si no existe: copiá la plantilla, completá el encabezado y pasá a **detectar lo que ya está hecho** (3.2).
4. **¿Hay un playbook más nuevo?** Compará el tag del encabezado con el último tag `vN` del playbook (`git ls-remote --tags --refs <url-del-playbook> 'v*'`, el número más alto). Si hay uno más nuevo, ofrecé actualizar la copia (sección 7) en una línea, sin frenar el arranque.

### 3.2 Detectar lo que ya está hecho

Un proyecto puede llegar a medio armar (el repo ya existe, un Worker ya despliega). No se rehace nada y no se pregunta lo que se puede comprobar:

1. Con la salida de `detect-state.sh` y los conectores que haya (MCP de Linear, de Sentry, de Cloudflare), recorré el catálogo y probá la verificación de cada paso.
2. Lo que pasa la verificación queda `hecho antes`, con la prueba.
3. Lo que no se puede comprobar desde acá (una cuenta, una vista de Linear, un permiso de una app), preguntalo **en un solo mensaje**, como lista corta, y anotá la respuesta como “confirmó la persona”.
4. Mostrá el resumen: “Ya tenés esto: … Falta esto: … Arrancamos por <ID> <paso>.”

### 3.3 Un paso por vez

Para cada paso, siempre este ciclo:

1. **Anunciar.** Una línea: `Paso <ID> de <total del bloque>: <paso>.` y para qué sirve, en una frase.
2. **Hacer o pedir.**
   - Si es del **agente**: hacelo (CLI, MCP o API) y mostrá el resultado en una línea.
   - Si es de la **persona**: decile, en pocas líneas numeradas, qué abrir, qué tocar y qué tiene que ver al terminar, y ofrecé en una línea las ayudas que haya para ese paso (sección 3.6). Marcá el paso `esperando a la persona` y **esperá** a que diga que terminó. No pases a otro paso mientras tanto.
3. **Verificar.** Corré la verificación del catálogo. Si falla, decí qué viste, proponé cómo corregirlo y volvé al punto 2. No avances con un paso fallado.
4. **Registrar.** Actualizá la fila y agregá la línea al registro.
5. **Proponer el siguiente.** Una línea con el próximo paso y la pregunta “¿Seguimos?”. Al terminar un bloque, además: qué quedó listo y commit del registro.

**Si la persona se adelanta.** Si pregunta o pide algo de un bloque posterior (por ejemplo, “¿qué necesitás para Cloudflare?” antes de tener el código), no saltes ni contestes solo lo que preguntó:
- Decí en una línea qué paso falta antes y por qué, y proponé hacerlo primero. El caso típico: **los Workers se crean desde el código del repo (6.3) y se conectan a ese repo con Workers Builds (6.4)**; sin el monorepo del paso 3.4 no hay nada que desplegar ni que conectar.
- Lo que no depende de lo que falta se puede adelantar en paralelo, diciéndolo: las cuentas del bloque 0, y la cuenta, el subdominio `workers.dev` y el token de Cloudflare (6.0 y 6.0.1).
- En el mismo mensaje, explicale cómo va a quedar enganchado (un Worker por app, creado desde el código y conectado al repo del proyecto) y qué hacer y qué **no** hacer en el panel mientras tanto (nota del bloque 6: no crear un Worker ni importar el repo desde la primera pantalla de *Workers & Pages*).

### 3.4 Lo que siempre es de la persona

El agente lo pide, explica dónde y espera. **Nunca** lo hace por ella, ni pide que le pase el valor:
- Crear cuentas, aceptar términos y elegir o pagar planes.
- Aprobar permisos e instalar apps (la de GitHub de Claude, la de Linear, la de Cloudflare, la de Sentry) y elegir a qué repos acceden.
- `wrangler login`, `/mcp` y cualquier autorización en el navegador.
- Tokens, claves, contraseñas y connection strings: el agente le da el comando que los lee sin mostrarlos (`wrangler secret put`, `gh secret set`) o le dice dónde pegarlos. Lo mismo con la contraseña inicial del admin: `npm run db:initial-admin` lo corre la persona (paso 3.4.2). **Nunca** crea ni pide un token, y nunca lo escribe en el registro, el repo ni el chat.
- Transferir un repo, borrar, cambiar permisos de una organización, invitar personas, publicar algo.
- Mergear el PR `develop → main`. Los agentes tienen prohibido `git push … main` (`permissions.deny` de `.claude/settings.json`): `main` nace en el remoto con `playbook/setup/scripts/gh-initial-repo.sh` (paso 3.3) y después solo cambia por ese PR.

### 3.5 Cuando algo no coincide

- Si la pantalla que ve la persona no coincide con la guía, pedile que te diga qué ve, adaptá la instrucción y anotá en el registro la diferencia como **(verificar)**.
- Si una herramienta no tiene la operación que hace falta, el paso pasa a la persona. No se inventan comandos.
- Si la persona quiere saltear un paso, preguntá si va como `después` o `no aplica` y anotá el motivo.

### 3.6 Cómo ayuda el agente en los pasos de la persona

En cada paso de la persona, el agente ofrece las formas de hacerlo que haya, en este orden de preferencia, y la persona elige. La elección general (por ejemplo “usá el navegador siempre que se pueda”) se anota en las notas de `SETUP_STATUS.md` y no se vuelve a preguntar.

| Ayuda | Cuándo existe | Qué hace el agente | Qué sigue siendo de la persona |
|---|---|---|---|
| **CLI o MCP** | `gh`, `wrangler`, `neon` instalados; MCP de Linear, Sentry, Cloudflare o Neon conectado | Hace el paso con el comando o la herramienta y muestra el resultado | Autorizar: `gh auth login`, `wrangler login`, `/mcp` |
| **Navegador** | Claude in Chrome (o el navegador integrado de Claude) conectado | Abre el panel en una pestaña nueva, navega, completa los campos que no son secretos, lee la pantalla para verificar y lee logs (por ejemplo, el log de un build fallado de Workers Builds) | Iniciar sesión, aceptar términos, aprobar permisos e instalar apps, pagar, y escribir tokens, contraseñas o connection strings |
| **Instrucciones** | Siempre | Dicta qué abrir y qué tocar, un campo por mensaje, y verifica después | Todo el paso |

Reglas:
- Al empezar (3.1), el agente se fija qué ayudas tiene disponibles (los MCP conectados, si el navegador responde) y lo dice en una línea: “Puedo ayudarte con: GitHub y Cloudflare por terminal, Linear por MCP y el navegador”. Si falta alguna que serviría (por ejemplo, el MCP de Linear antes del bloque 4), explica en una línea cómo conectarla.
- Con el navegador, la persona ve lo que pasa. Antes de guardar un cambio en un panel, el agente dice qué va a guardar y espera el sí. En una pantalla de login, de pago, de términos o de un secreto, el agente frena y le pasa el control.
- Lo de la sección 3.4 no cambia con ninguna ayuda: nunca la hace el agente.
- La verificación del paso se hace igual que siempre. Que el agente lo haya hecho con el navegador no lo da por `hecho`: la prueba es la del catálogo.
- Ejemplos donde más rinde: Workers Builds (6.4 a 6.4.5: cargar los campos de la ficha en cada Worker y leer el log si el build falla), Environments y secretos de GitHub (3.6, 7.2: el agente abre la pantalla y la persona pega el valor), vistas y plantillas de Linear (4.5, 4.6), alertas y monitor de Sentry (5.4), Preview URLs (6.4.3).

## 4. Cómo arranca la persona (lo que dice el README)

**Proyecto nuevo:**

```
git clone <url-del-playbook> <nombre-del-proyecto>
cd <nombre-del-proyecto>
claude
```

y escribe **iniciar** (o **modo rápido**, para probarlo en 30 minutos: sección 1).

**Con “Use this template” de GitHub:** crea el repo del proyecto desde el playbook, lo clona, abre Claude Code y escribe **iniciar**. El historial ya es del proyecto (sección 3.1).

**Repo que ya existe:** abre Claude Code en ese repo y escribe:

```
Traé el playbook de <url-del-playbook> a este repo y después iniciar.
```

El agente baja el playbook a una carpeta temporal fuera del repo, copia solo los archivos **del playbook** de la sección 7.1 (si alguno ya existe en el proyecto, pregunta antes de pisarlo), crea `SETUP_STATUS.md` con la versión copiada en el encabezado, crea `infra.properties` desde `playbook/setup/infra.properties.example` (sección 2.3) y sigue con el protocolo de la sección 3, detectando lo que ya está hecho.

## 5. Catálogo de pasos

Cada paso tiene un ID fijo, quién lo hace y cómo se verifica. El detalle de cómo se hace está en el paso del mismo número de [`BOOTSTRAP_AGENT.md`](BOOTSTRAP_AGENT.md). `<org>`, `<repo>`, `<producto>`, `<scope>`, `<app>` y `<dominio>` se reemplazan por los datos del proyecto.

### Bloque 0. Cuentas

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 0.1 | Cuenta de GitHub | persona | `gh auth status` con la cuenta correcta |
| 0.2 | Cuenta de Linear | persona | confirma la persona (se comprueba de verdad en 4.2) |
| 0.3 | Cuenta de Cloudflare | persona | confirma la persona (se comprueba en 6.1) |
| 0.4 | Cuenta de Neon | persona | confirma la persona (se comprueba en 6.8) |
| 0.5 | Cuenta de Sentry | persona | confirma la persona (se comprueba en 5.1) |

### Bloque 1. Relevamiento del negocio

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 1.1 | Documentos de negocio recibidos (o “no hay”) | persona | la persona los pasó o dijo que no hay |
| 1.2 | Documento de negocio `playbook/business/README.md` | los dos | el archivo existe y la persona lo aprobó |
| 1.3 | Documento funcional (opcional) | los dos | el archivo existe y está aprobado, o `no aplica` |

### Bloque 2. Arquitectura

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 2.1 | Plantilla, plataformas, framework del frontend y piezas elegidas | los dos | la persona eligió y quedó en “Datos del proyecto”, con el porqué del framework |
| 2.2 | `playbook/architecture/README.md` y ADR `0001` | los dos | los dos archivos existen y la persona los aprobó |

**No se pasa al bloque 3 sin 1.2 y 2.2 en `hecho` o `hecho antes`.**

### Bloque 3. GitHub y estructura del repo

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 3.1 | Organización de GitHub del proyecto | persona | `gh api orgs/<org> --jq .login` responde |
| 3.2 | Repo del proyecto **en la organización** | los dos | `gh api repos/<org>/<repo> --jq '.owner.type'` devuelve `Organization` (en modo rápido, una cuenta personal vale) |
| 3.3 | Playbook en el repo, historial propio y remoto | agente | `git remote -v` muestra `origin` → `<org>/<repo>`; existen `AGENTS.md`, `CLAUDE.md` y `playbook/`; el encabezado de `SETUP_STATUS.md` tiene la URL, el tag y el commit del playbook |
| 3.4 | Monorepo desde el starter | agente | `package.json` raíz con `workspaces` y `packageManager`, `turbo.json`, `.nvmrc`, el lockfile en la raíz, `apps/site`, `apps/backoffice` y `apps/api` con el scope del proyecto (no queda el del starter, ver `playbook/starter/STARTER.md`); `npm install`, `npm run build` y `npm test` terminan en verde |
| 3.4.1 | Paquete de la base `database/` | agente | existe `database/` con `src/client.ts`, `src/schema/index.ts`, `migrations/`, `drizzle.config.ts` y `package.json` (`@<scope>/db`, scripts `db:*`); `apps/api` lo declara como dependencia; `git check-ignore database/.neon database/.env.local` los muestra ignorados; `npm run typecheck -w @<scope>/db` en verde |
| 3.4.2 | Admin por defecto: migración con el hash de la contraseña inicial | persona | existe `database/migrations/*_admin_por_defecto.sql` con un hash `<32 hex>:<128 hex>` y está en `migrations/meta/_journal.json`; no hay nada parecido a una contraseña en claro en ese SQL (el agente no la conoce: `sed -E 's/[0-9a-f]{32}:[0-9a-f]{128}//g; s/[0-9a-f-]{36}//g' database/migrations/*_admin_por_defecto.sql \| grep -E '[A-HJ-NP-Za-km-np-z2-9]{24}'` no devuelve nada); la persona confirma que guardó la contraseña en su gestor |
| 3.5 | Ramas `develop` (por defecto) y `main`, y nada más; solo merge commit | agente | `git ls-remote --heads origin` lista solo `develop` y `main`; `gh api repos/<org>/<repo> --jq .default_branch` dice `develop`; `gh api repos/<org>/<repo> --jq '[.allow_merge_commit, .allow_squash_merge, .allow_rebase_merge]'` dice `[true,false,false]` ([`CI_CD.md`](CI_CD.md), sección 4). Reglas de rama en `main` solo si el plan lo permite (sección 4, paso 7) |
| 3.6 | Environments `dev` y `prod`; `prod` solo desde `main` | los dos | `gh api repos/<org>/<repo>/environments --jq '.environments[].name'` lista los dos; la persona confirma *Deployment branches* de `prod` = `main` |
| 3.7 | App de GitHub de Claude con acceso al repo | persona | el agente puede crear una rama de prueba y borrarla |
| 3.8 | Secret scanning y push protection | los dos | `gh api repos/<org>/<repo> --jq .security_and_analysis` muestra `secret_scanning` y `secret_scanning_push_protection` en `enabled`. En repos públicos son gratis; en un repo privado hacen falta GitHub Team o Enterprise con Secret Protection: en el plan Free queda `no aplica` con ese motivo |

Notas del bloque:
- **3.2, repo creado en una cuenta personal:** se pasa a la organización con *Settings → General → Danger Zone → Transfer ownership* (lo hace la persona). Después de transferirlo, todo lo que ya estaba conectado al repo viejo (Workers Builds, Linear) **se vuelve a conectar** en los pasos 4.8 y 6.4, aunque ya estuviera hecho: GitHub redirige el repo, pero las integraciones quedan apuntando al dueño anterior. Marcá esos pasos `pendiente` otra vez.
- **3.3, copia clonada (sección 3.1):** antes de tocar nada, anotá en el encabezado de `SETUP_STATUS.md` la URL del playbook (`git remote get-url origin`), el tag (`git describe --tags --abbrev=0`) y el commit con su fecha (`git log -1 --format='%h %cs'`). Después el proyecto arranca su propio historial: se borra la carpeta `.git` de la copia (es una copia recién clonada, no se pierde nada), `git init -b develop`, primer commit `chore: proyecto creado desde el playbook <vN>` en `develop`, y `playbook/setup/scripts/gh-initial-repo.sh <org>/<repo>` ([`scripts/README.md`](scripts/README.md)). Se corre parado en `develop`, con ese primer commit, `gh auth login` hecho y `jq`. Si el repo no existe, lo crea privado y sube solo `develop` (`gh repo create <org>/<repo> --private --source=. --remote=origin --push`); si existe vacío, conecta `origin` y sube `develop`. `main` no se pushea: el script la crea por la API en el mismo commit que `develop`. Deja `develop` por defecto y solo merge commit (squash y rebase apagados), y anota `github.repo` en `infra.properties` si existe. Pregunta antes de cada cambio (sin terminal interactiva pide `ASSUME_YES=1`, con el OK de la persona) y se puede correr dos veces. Corta si `origin` apunta a otro repo o si el remoto ya tiene un `main` con otra historia (por ejemplo, creado desde la web con README): en ese caso la persona crea el repo **vacío**. Así `main` nace en el remoto sin que un agente la pushee: los agentes tienen prohibido `git push … main` (`.claude/settings.json`). Nunca se pushea al repo del playbook. Con “Use this template” o en un repo que ya existía, el historial y `origin` se conservan: si falta `main` o la configuración de merge, se corre el mismo script.
- **3.4, el starter:** el monorepo no se arma a mano: se copia [`playbook/starter/`](../starter/STARTER.md) a la raíz (`cp -R playbook/starter/. ./`), se renombra el scope y el producto como dice `STARTER.md`, y se corren `npm install`, `npm run build` y `npm test`. Trae `package.json` raíz con workspaces, `turbo.json`, `.nvmrc`, `apps/site`, `apps/backoffice`, `apps/api` (Hono, `/health`, auth con Neon Auth, errores y Sentry) y `database/` con Drizzle, con un ejemplo de “tareas”. Una carpeta por app desplegable; los Workers auxiliares (crons, colas) van en `apps/api/src/workers/<tipo>/`. Cada app tiene los scripts `dev`, `build`, `deploy`, `upload:preview`, `test`, `lint` y `typecheck`. El lockfile va **siempre en la raíz**.
- **3.4.1, la base:** `database/` viene con el starter, con la estructura de la sección 14.8 de las guidelines: cliente `connectDb` (pg + Drizzle), `src/schema/`, `migrations/`, `seeds/`, `drizzle.config.ts` y los scripts `db:*`, expuestos también en el `package.json` raíz. Lo importa solo el código de servidor (`apps/api`, `tools/`), nunca un frontend. El `.gitignore` de la raíz lleva `.neon` y `.env.local` sin barra al principio. Todavía no hace falta Neon: el paso queda `hecho` con la estructura y el typecheck; la conexión se prueba en 6.8.
- **3.4.2, el admin por defecto:** el starter no trae admin ni contraseña: cada proyecto genera la suya (guidelines, sección 5.7). Con el starter copiado y renombrado, y antes del primer push a `develop` que migra dev, **la persona** corre en su terminal `npm run db:initial-admin` (pide el mail del admin; mejor uno de rol, como `admin@<dominio>`). El script genera una contraseña aleatoria de 24 caracteres, escribe `database/migrations/<NNNN>_admin_por_defecto.sql` con su hash y se la muestra una sola vez para que la guarde en su gestor de contraseñas. Es como un secreto (sección 3.4): el agente le da el comando, no lo corre (el script se niega sin una terminal), no pide la contraseña y no la escribe en ningún lado; solo verifica el archivo y commitea la migración con `migrations/meta/`. La misma migración crea el admin en dev con el primer `migrate` y en prod con el primer pase a prod; en cada entorno, el primer ingreso obliga a cambiar la contraseña. Si la persona la pierde antes de entrar, corre `npm run db:initial-admin -- --nueva`.
- **3.8, secretos en el repo:** se activan en *Settings → Code security* (o por la API, si la persona lo aprueba). Son la red si un secreto llega a un commit.

### Bloque 4. Linear

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 4.1 | Workspace y team propios, con Triage | persona | confirma la persona; en 4.2 se lista el team |
| 4.2 | MCP de Linear conectado | persona | con el servidor `linear` de `.mcp.json`, `get_workspace` devuelve el workspace de `linear.workspace` (`infra.properties`) y el agente lista sus teams |
| 4.3 | Estados (guidelines 18.2) | los dos | el MCP lista los estados del team y coinciden con 18.2 |
| 4.4 | Labels (18.5) | agente | el MCP lista los labels y están todos |
| 4.5 | Vistas estándar (18.9) | persona | confirma la persona; el MCP las lista si lo permite **(verificar)** |
| 4.6 | Plantillas de issue y de spec (18.7) | persona | confirma la persona |
| 4.7 | IA de Linear apagada y notificaciones al mínimo | persona | confirma la persona |
| 4.8 | Integración de GitHub en el workspace | persona | un commit con el ID de un issue de prueba aparece vinculado en el issue |
| 4.9 | Regla por rama destino: merge a `main` → Hecho; `linear.team` en `infra.properties` | los dos | la persona confirma la regla; se prueba en 11.1 con el PR de la primera versión |

Nota de 4.8: una organización de GitHub se conecta a **un solo** workspace de Linear. Si la instalación de GitHub de esa organización ya está en otro workspace, hay que conectarla aparte en este (o sacarla del otro). La guía paso a paso está en `GETTING_STARTED.md`, paso 4, “Conectar GitHub con Linear”.

### Bloque 5. Sentry

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 5.1 | Organización de Sentry | persona | confirma la persona o la lista el MCP de Sentry |
| 5.2 | Un proyecto por componente | los dos | los slugs están en “Datos del proyecto” |
| 5.3 | Integración Sentry ↔ Linear | persona | confirma la persona en los dos lados |
| 5.4 | Alerta “Todo error nuevo → Linear”, solo `environment:prod`, y monitor de uptime de `/health` de prod | los dos | la alerta existe con el filtro de entorno; el error de prueba de prod se prueba en 11.1 |
| 5.5 | DSN, `environment` y `release` en cada componente | agente | un error forzado en dev llega a Sentry con `environment:dev` y el release de esa versión, y no crea issue ([`CI_CD.md`](CI_CD.md), sección 7) |

### Bloque 6. Cloudflare y Neon

Este bloque tiene dos modos. En el **manual**, la persona hace cada paso en el panel de Cloudflare con el agente dictándole. En el **automatizado**, la persona dice algo como “hacelo vos”, carga un token en su terminal y el agente crea y configura todo con Wrangler y la API de Cloudflare, siguiendo [`CLOUDFLARE_AUTOMATION.md`](CLOUDFLARE_AUTOMATION.md). El agente pregunta cuál prefiere al empezar el bloque y lo anota en las notas de `SETUP_STATUS.md`. Las filas son las mismas en los dos modos; en el automatizado cambia el **Quién** de varias (ver más abajo).

**El bloque 6 empieza con 3.4 en `hecho`.** Los Workers salen del código del repo y se conectan a ese repo: sin el monorepo no hay qué desplegar ni qué conectar. Antes de 3.4 se pueden preparar solo 6.0 y 6.0.1 (sección 3.3, “Si la persona se adelanta”). Una cuenta nueva necesita además dos cosas que **solo se hacen en el panel**:
- **El subdominio `workers.dev`**: se crea la primera vez que la persona abre *Workers & Pages* (si deja elegirlo, `<producto>`). Se anota en `cloudflare.workers_subdomain`. Sin él, la API responde `You do not have a workers.dev subdomain`.
- **R2 habilitado**, si el producto lo usa: *R2 Object Storage* en el panel. Puede pedir un medio de pago aunque se quede en el plan gratis **(verificar)**. Sin eso, la API responde `Please enable R2 through the Cloudflare Dashboard`.

En esa primera pantalla de *Workers & Pages* la persona **no crea un Worker ni importa el repo**. Un Worker creado ahí con “Import a repository” queda con un nombre que no es el de ninguna app, Root directory `/`, la rama por defecto (`develop`) como rama de producción y sin build: no sirve para el monorepo (lección 20 de [`WRANGLER_AND_NEON.md`](WRANGLER_AND_NEON.md)). Lo que sí deja hecho es la GitHub App de Cloudflare instalada con acceso al repo.

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 6.0 | Cuenta de Cloudflare decidida (los Workers no se mueven entre cuentas), con su subdominio `workers.dev` | persona | `cloudflare.account_name`, `cloudflare.account_id` y `cloudflare.workers_subdomain` están en `infra.properties`; `scripts/cf-check.sh` pasa |
| 6.0.1 | Token de API cargado en la terminal de la persona (solo modo automatizado) | persona | `npx wrangler whoami` lo muestra autenticado con token; `.env.local` está en `.gitignore`; el token nunca pasó por el chat |
| 6.1 | `wrangler login` (o el token de 6.0.1) | persona | `npx wrangler whoami` muestra la cuenta |
| 6.2 | `wrangler.jsonc` por app: raíz = prod, `previews` = dev | agente | cada app tiene el suyo, su `name` es el del Worker (`<producto>-<app>` o el que eligió el proyecto, anotado en `worker.<app>.name` de `infra.properties`) y tiene `preview_urls: true` y el bloque `previews` (vacío en los frontends; en la api, con todos los bindings y `vars` de dev) |
| 6.3 | Un Worker por app en Cloudflare | los dos | `npx wrangler deployments list` desde cada app responde |
| 6.4 | Cada Worker conectado a GitHub con Workers Builds | persona | un push que toca `apps/<app>` dispara el build de ese Worker y termina en verde |
| 6.4.1 | Build de producción de cada Worker | persona | la persona confirma en *Settings → Build*: Root directory `apps/<app>`, el build command con `cd ../..`, Production branch `main` y Deploy command `npx wrangler deploy`; un push a `main` despliega |
| 6.4.2 | Builds de las ramas que no son `main` | persona | la persona confirma en *Settings → Build* que los builds de otras ramas están activos y que su Preview command es `npm run upload:preview` (en `develop` publica el Preview `dev`) |
| 6.4.3 | Preview URLs activas | persona | en *Settings → Domains & Routes → Preview URLs* ya no dice “Preview URLs are disabled” |
| 6.4.4 | Dev publicado desde `develop` | los dos | después de un push a `develop`, `node scripts/verify-deploy.mjs dev --minutes 10` termina bien: `dev-<worker>.<subdominio>.workers.dev` responde en cada app y producción no cambió |
| 6.4.5 | Checklist de Workers Builds confirmada, Worker por Worker | persona | el agente muestra la tabla de `scripts/cf-builds.sh` y la persona, leyendo el panel, dice que los campos de la ficha coinciden (incluidos Build watch paths Include y Exclude); un push que solo toca otra app no dispara el build de este Worker |
| 6.5 | Sacar la plataforma anterior (si se migra, por ejemplo Vercel) | persona | la app de esa plataforma ya no está instalada en la organización de GitHub; no quedan `vercel.json` ni `.vercel/` |
| 6.6 | Dominio y DNS (opcional hasta salir a prod con dominio propio) | persona | la zona está activa y el dominio responde con TLS, o `después`: dev y la primera versión pueden vivir en `*.workers.dev` |
| 6.7 | Custom domains de prod y URLs en `infra.properties` | los dos | `<dominio>` y `api.<dominio>` responden (o `*.workers.dev` hasta tener dominio); `worker.<app>.url` y `worker.<app>.dev_url` anotadas |
| 6.8 | Neon: proyectos dev y prod, roles y Neon Auth | los dos | dos proyectos, con `neon.project_id` (prod) y `neon.dev.project_id` (dev) en `infra.properties`; `database/.neon` apunta a dev; el rol `app_user` sin `BYPASSRLS` existe en los dos, creado con SQL y no desde el panel (`DATABASE.md`, sección 2); si la app tiene login, Neon Auth configurado en los dos (`WRANGLER_AND_NEON.md`, sección 2.1) y un login de prueba desde cada frontend responde `INVALID_EMAIL_OR_PASSWORD`, no `INVALID_ORIGIN`; el health check llega a la base (6.10) |
| 6.9 | Hyperdrive, R2, colas y secretos | los dos | los IDs están en los `wrangler.jsonc` y en `infra.properties` (`r2.bucket.prod` / `.dev`, `queue.<nombre>.prod` / `.dev`); los secretos, cargados por la persona: `npx wrangler preview secret list --name dev` y `npx wrangler secret list` muestran los nombres en dev y en prod |
| 6.10 | Health check | agente | `GET /health` responde `200` con `"env":"prod"` en producción, `"env":"dev"` en el Preview `dev` y `"env":"local"` en la máquina, con `version` y el proyecto de Neon de la base y de Auth (`DATABASE.md`, secciones 6 y 9; guidelines 3.10) |

**Pasos 6.4 a 6.4.5: seguí la ficha [`CLOUDFLARE_WORKERS_BUILDS.md`](CLOUDFLARE_WORKERS_BUILDS.md)** campo por campo, en su orden, un campo por mensaje, y verificá con su checklist. **Estos pasos son de la persona en los dos modos: Wrangler no configura Workers Builds** y el permiso de `wrangler login` no alcanza para su API. Corré `scripts/cf-builds.sh` para tener los campos de cada Worker con sus valores ya resueltos y dictalos desde ahí. Tiene dónde está cada campo en el panel, el valor exacto para copiar y los errores típicos con cómo se ven en el log. Lo esencial:

- Un **Worker Preview** es la app construida desde una rama que no es `main`, con su propio link, sin tocar producción. El de `develop` se llama `dev` y **es el entorno dev**; cualquier otra rama tiene el suyo.
- **Root directory** `apps/<app>`. Como el lockfile está en la raíz, el **build command** sube primero: `cd ../.. && npm ci && npm run build -w @<scope>/<app>`. Es **el mismo** para producción y para las previews.
- Solo cambia el comando final: `npx wrangler deploy` en `main`, y Preview command `npm run upload:preview` en las otras ramas (`scripts/upload-preview.sh`: `wrangler preview --name dev` en `develop`). Los Previews usan el bloque `previews` del `wrangler.jsonc`: así dev usa el Hyperdrive de dev y no el de prod ([`CI_CD.md`](CI_CD.md), sección 3.3).
- Builds de otras ramas activados en *Branch control* y **Preview URLs en Enable** en *Settings → Domains & Routes* (vienen apagadas).
- **Build watch paths, Include:** la carpeta de la app (`apps/<app>/*`), cada paquete que usa (`database/*`) y `package.json` y `package-lock.json` de la raíz. Exclude vacío.
- **No toques “Disable builds”**: apaga todos los deploys.
- **Si Workers Builds no dispara el primer build** (por ejemplo, después de transferir el repo), se reconecta el repo y el primer deploy se hace a mano desde `apps/<app>` con `npx wrangler deploy`.

**Modo automatizado: seguí [`CLOUDFLARE_AUTOMATION.md`](CLOUDFLARE_AUTOMATION.md).** Antes de crear nada, 6.0 y 6.0.1 tienen que estar `hecho`. Después el agente hace con Wrangler y la API los pasos 6.3 (deploy inicial), 6.4.4 (rama de prueba), 6.7 (custom domains en `wrangler.jsonc`) y 6.9 (Hyperdrive, R2, colas, KV y secretos desde un archivo local ignorado, con `scripts/cf-secrets.sh <app> <archivo> <dev|prod>`). Siguen siendo de la persona: la cuenta, el token, la GitHub App, **toda la configuración de Workers Builds (6.4 a 6.4.3, cargada en el panel con la checklist de `cf-builds.sh`) y su confirmación (6.4.5)**, los valores de los secretos, la connection string de Neon y los nameservers del dominio. El agente nunca pide un token, una contraseña o una connection string en el chat y nunca los escribe en el repo ni en este registro; en la columna **Cómo se verificó** de `SETUP_STATUS.md` anota “automatizado” y lo que comprobó.

Para la base (6.8 a 6.10), el ejemplo completo y verificado es [`DATABASE.md`](DATABASE.md): dos proyectos de Neon, `app_user` por SQL, un Hyperdrive por entorno, dev contra la base de dev, `database/` y `/health`. Antes de correr comandos, el agente lee [`WRANGLER_AND_NEON.md`](WRANGLER_AND_NEON.md): qué hace cada comando de Wrangler y de Neon y las trampas conocidas (cuenta equivocada, URL con pooler, secretos en el repo). Para cada paso hay un script en [`scripts/`](scripts/README.md): `cf-check.sh` (6.0, 6.0.1), `cf-workers.sh` (6.3), `cf-builds.sh` (6.4 a 6.4.5: imprime la checklist del panel; con `--api` usa la API: probado al reconfigurar un Worker ya conectado, sin probar al conectarlo desde cero), `neon-hyperdrive.sh` (6.8, 6.9) y `cf-secrets.sh` (6.9). Preguntan antes de crear, se pueden correr dos veces, nunca imprimen secretos y van completando `infra.properties`.

Neon (6.8) y lo que depende de la base (6.9, 6.10) pueden quedar `después` mientras se arma el resto: lo decide la persona.

**6.8, dónde corre el CLI de Neon:** `neon init` y `neon env pull` se corren **desde `database/`**, no desde la raíz (guidelines, sección 14.8). `neon init` se hace con el proyecto de **dev** (`--project-id <proyecto de dev> --branch dev`): en la máquina no hay credenciales de prod, y a prod `neon.ts` se aplica con `neon deploy --project-id <proyecto de prod> --no-env-pull`. Así `.neon`, `neon.ts` y el `.env.local` con las URLs de la base quedan en el paquete de la base: `neon.ts` se commitea y los otros dos están en `.gitignore`. La prueba de 6.8 suma `npm run db:migrate` contra la rama de dev, que tiene que terminar sin error.

**6.9, Hyperdrive:** uno por entorno, con la URL del rol `app_user` (no la de `neon env pull`), que la persona exporta en su terminal solo para correr `scripts/neon-hyperdrive.sh dev` o `prod`. El de prod va en la raíz del `wrangler.jsonc` de la api y el de dev en `previews` (lo usan el Preview `dev` y los de las demás ramas; guidelines 8.2 y 8.3).

### Bloques 7 a 12

| ID | Paso | Quién | Cómo se verifica |
|---|---|---|---|
| 7.1 | Plantillas copiadas: workflows `ci`, `migrate`, `release` y `e2e` (sin `apps/e2e` termina en verde), scripts `release.mjs`, `upload-preview.sh`, `verify-deploy.mjs` y `hours.mjs` (con `hours-extra.json`), `HOURS.md`, `.nvmrc`, `.github/CODEOWNERS` y `.github/dependabot.yml` | agente | existen en la raíz y en `package.json` (`release`, `upload:preview` por app); un push sano a `develop` deja `ci` en verde ([`CI_CD.md`](CI_CD.md), sección 3) |
| 7.2 | Secretos por Environment | persona | `gh secret list --env dev` y `--env prod` muestran `DATABASE_URL_MIGRATIONS` |
| 7.3 | Hooks locales (husky, lint-staged) y de Claude Code | agente | `git config core.hooksPath` dice `.husky/_`; un commit con un error de tipos es rechazado; un commit en `main` y un push a `main` son rechazados; `--no-verify` queda bloqueado; `prepare` es `husky \|\| true` |
| 7.4 | Playwright con el smoke del login | agente | el workflow `e2e.yml` (plantilla) corre después de un push a `develop` y en el PR `develop → main`; si el plan tiene reglas de rama, `e2e` es check obligatorio en `main`. Sin e2e todavía, `después` |
| 8.1 | Feedback desde la app (opcional) | los dos | un reporte de prueba en dev llega a Triage, o `no aplica` |
| 9.1 | Notion para documentación pública (opcional) | los dos | la página abre en una ventana privada, o `no aplica` |
| 10.1 | Documentos base actualizados e issue “Bootstrap” en Linear | agente | el issue existe y enlaza el repo y este registro |
| 11.1 | Ciclo de prueba de punta a punta y primera versión | los dos | una feature chica llegó a prod como `v1.0.0` (`npm run release`, PR `develop → main`, `release` en verde con tag y Release), su issue quedó en Hecho, y un error de prueba de prod fue de Sentry a Linear y se resolvió ([`CI_CD.md`](CI_CD.md), sección 11); la persona entró al backoffice de prod con el admin por defecto y la app la obligó a cambiar la contraseña (y lo mismo en dev, si no lo hizo antes) |
| 12.1 | Definition of Ready | los dos | todo en `hecho`, `hecho antes`, `no aplica` o `después` (el dominio, 6.6 y 6.7, puede quedar `después` mientras prod corre en `*.workers.dev`), y la primera funcionalidad en **Listo** |

## 6. Al terminar

Cuando todas las filas están cerradas, mostrá un resumen de una pantalla: qué quedó listo, qué quedó en `después` y quién lo retoma, y qué sigue abierto como **(verificar)**. Desde ahí, decir **iniciar** muestra ese resumen y ofrece retomar lo que esté en `después`.

## 7. Mantener actualizada la copia del playbook

Cada proyecto lleva **su copia** del playbook (no un submódulo): así cualquier agente la lee sin red. La versión de la que salió (tag `vN` y commit) y la URL del playbook quedan en el encabezado de `SETUP_STATUS.md`. Cuando sale una versión nueva del playbook, la copia se actualiza con este procedimiento. Lo dispara la persona diciendo **actualizar el playbook**, o el agente lo ofrece al ver un tag más nuevo (sección 3.1).

Se actualiza siempre a un **tag** `vN` del playbook (el último), nunca a lo que haya en `main`: cada tag es una versión cerrada, con su entrada en el `CHANGELOG.md` del playbook.

### 7.1 Qué es del playbook y qué es del proyecto

| Del playbook: se reemplaza al actualizar | Del proyecto: **nunca** se toca al actualizar |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | `README.md` y `CHANGELOG.md` de la raíz, y los `README.md` y `AGENTS.md` de cada app |
| `playbook/guidelines/`, `playbook/setup/` (incluidos `scripts/`, `templates/` e `infra.properties.example`), `playbook/starter/`, `playbook/team/`, `playbook/assets/` | `SETUP_STATUS.md` e `infra.properties` |
| `playbook/architecture/TEMPLATES.md`, `PROVIDERS.md`, `COSTS.md` | `playbook/architecture/README.md` (la arquitectura de este producto) |
| `playbook/adr/0000-template.md` | `playbook/adr/0001-…` en adelante |
| `playbook/business/FUNCTIONAL.md` solo si sigue siendo la plantilla sin completar | `playbook/business/README.md` y el funcional ya completado |
| `.claude/skills/`, `.claude/hooks/`, `.claude/settings.json`, `.mcp.json` | `.claude/settings.local.json` y skills propios del proyecto |
| `.husky/`, `.github/pull_request_template.md` | `.github/workflows/`, `.github/CODEOWNERS`, `.github/dependabot.yml`, `.nvmrc`, `scripts/`, `package.json`, código (salieron de las plantillas o del starter: se comparan, paso 4) |

### 7.2 Cómo se actualiza

1. En `develop`, al día con `origin/develop`.
2. Bajá el playbook a una carpeta temporal **fuera** del repo: `git clone <url-del-playbook> /tmp/playbook-nuevo` (la URL del encabezado de `SETUP_STATUS.md`).
3. Elegí la versión nueva: el último tag, `git -C /tmp/playbook-nuevo tag --list 'v*' --sort=-v:refname | head -1`, y `git -C /tmp/playbook-nuevo checkout <vN nuevo>`.
4. **Antes de aplicar nada, mostrale a la persona qué trae.** Leé el `CHANGELOG.md` del playbook (`/tmp/playbook-nuevo/CHANGELOG.md`) desde la versión registrada hasta la nueva y mostrá en pocas líneas lo nuevo y, primero y aparte, **lo que rompe**: cambios que piden tocar archivos del proyecto (nombres, variables, workflows, pasos nuevos del catálogo). Seguí cuando la persona diga que sí.
5. Listá qué archivos cambiaron: `git -C /tmp/playbook-nuevo diff --stat <vN registrado>..<vN nuevo>`. Si el registro tiene solo un commit (copia vieja), usá ese commit; si no está en el historial, compará archivo por archivo con `diff -rq`.
6. Para cada archivo **del playbook** que cambió:
   - si en el proyecto está igual a la versión vieja, se reemplaza por el nuevo;
   - si alguien lo tocó en el proyecto (difiere de la versión vieja), **no se pisa**: se le muestra a la persona la diferencia y decide si gana el nuevo, si se combina o si se deja.
   - Los archivos que salieron de `playbook/setup/templates/` (workflows, `scripts/`, `.nvmrc`, `CODEOWNERS`, `dependabot.yml`) o del starter se tratan igual: si la plantilla cambió, se compara con la copia del proyecto y se aplica con la misma regla.
7. Los archivos **del proyecto** no se tocan. Si un cambio del playbook pide cambiar algo del proyecto (un paso nuevo en el catálogo, una convención nueva de nombres, lo que rompe del paso 4), se anota como paso `pendiente` en `SETUP_STATUS.md` y se le avisa a la persona.
8. Se agregan al registro los pasos nuevos del catálogo como `pendiente`, se actualiza la versión del encabezado (tag y commit) y se agrega una línea al registro: `AAAA-MM-DD · playbook · actualizado de <vN viejo> a <vN nuevo>`.
9. Commit `chore: actualizar playbook a <vN nuevo>` directo a `develop` (sin PR), con la lista de archivos que cambiaron y los que se dejaron sin pisar. Se borra la carpeta temporal.

### 7.3 Devolver una mejora al playbook

El camino de vuelta: cuando en un proyecto algo **genérico** mejora (una trampa nueva, un paso que faltaba, un script más robusto, una regla que no servía), no se queda solo en la copia del proyecto.

1. El agente lo detecta y lo dice en una línea: “Esto sirve para cualquier proyecto: ¿lo proponemos al playbook?”. Lo específico del producto no se devuelve.
2. Con el sí de la persona, prepara el cambio en un clon del repo del playbook, **fuera** del repo del proyecto, siguiendo el `CONTRIBUTING.md` del playbook, sin datos del proyecto (nombres, IDs, dominios, clientes).
3. Lo propone con un PR al repo del playbook; la persona lo revisa y decide si lo abre. Nunca se pushea directo al playbook.
4. Mientras tanto, el proyecto sigue con su copia cambiada: en la próxima actualización (7.2) ese archivo aparece como “tocado en el proyecto” y se resuelve con la persona.
