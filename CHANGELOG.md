# Changelog

Qué cambia en cada versión del playbook. Cada versión es un tag `vN`, el mismo número que el encabezado de las guidelines. Para traerla a un proyecto, decí **actualizar el playbook**.

Cada entrada tiene tres secciones:
- **Cambia:** lo nuevo y lo que se hace distinto.
- **Rompe:** lo que obliga a un proyecto existente a hacer algo al actualizar, con qué hacer.
- **Arreglos:** lo que estaba mal y ahora está bien.

## v34 (2026-12-13)

### Cambia

- **Starter de código** en `playbook/starter/`: monorepo con `site`, `backoffice`, `api` y `packages/db`, con un ejemplo de “tareas” de punta a punta.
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
