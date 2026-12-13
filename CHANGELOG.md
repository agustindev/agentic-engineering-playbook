# Changelog

Qué cambia en cada versión del playbook. Cada versión es un tag `vN`, el mismo número que el encabezado de las guidelines. Para traerla a un proyecto, decí **actualizar el playbook**.

Cada entrada tiene tres secciones:
- **Cambia:** lo nuevo y lo que se hace distinto.
- **Rompe:** lo que obliga a un proyecto existente a hacer algo al actualizar, con qué hacer.
- **Arreglos:** lo que estaba mal y ahora está bien.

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
