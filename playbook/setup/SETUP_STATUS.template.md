# Estado del setup

> Registro del arranque guiado. Lo mantiene el agente cada vez que la persona dice **iniciar** (ver `playbook/setup/GUIDED_SETUP.md`, sección 2).
> **Nunca** van acá claves, tokens, contraseñas, connection strings ni datos personales: solo nombres e IDs públicos.

- **Proyecto:** <nombre>
- **URL del playbook:** https://github.com/beaglecoder/agentic-engineering-playbook (o la del fork del que salió la copia)
- **Versión del playbook:** <vN> · <commit> (AAAA-MM-DD)
- **Modo:** completo (o “rápido”, ver `GUIDED_SETUP.md`, sección 1)
- **Última actualización:** AAAA-MM-DD

## Datos del proyecto

> Resumen. Todos los IDs (cuenta de Cloudflare, Workers, Hyperdrive, Neon, Linear, Sentry) están en `infra.properties`, en la raíz del repo.

| Dato | Valor |
|---|---|
| Organización de GitHub | |
| Repo | |
| Gestor de paquetes y scope (`@<scope>`) | |
| Apps (`apps/…`) | |
| Framework del frontend web (React o Vue) y por qué | |
| Mobile y escritorio (tecnología elegida, si hay) | |
| Workers de Cloudflare | |
| Workspace y team de Linear | |
| Organización y proyectos de Sentry | |
| Proyectos de Neon | |
| IDs de Hyperdrive (dev, prod) | |
| Dominio | |
| Plataforma anterior (si se migra) | |

## Pasos

Estados: `pendiente` · `en curso` · `esperando a la persona` · `hecho` · `hecho antes` · `no aplica` · `después` · `bloqueado`.

| ID | Paso | Quién | Estado | Fecha | Cómo se verificó |
|---|---|---|---|---|---|
| 0.1 | Cuenta de GitHub | persona | pendiente | | |
| 0.2 | Cuenta de Linear | persona | pendiente | | |
| 0.3 | Cuenta de Cloudflare | persona | pendiente | | |
| 0.4 | Cuenta de Neon | persona | pendiente | | |
| 0.5 | Cuenta de Sentry | persona | pendiente | | |
| 1.1 | Documentos de negocio recibidos (o “no hay”) | persona | pendiente | | |
| 1.2 | Documento de negocio `playbook/business/README.md` | los dos | pendiente | | |
| 1.3 | Documento funcional (opcional) | los dos | pendiente | | |
| 2.1 | Plantilla, plataformas, framework del frontend y piezas elegidas | los dos | pendiente | | |
| 2.2 | `playbook/architecture/README.md` y ADR `0001` | los dos | pendiente | | |
| 3.1 | Organización de GitHub del proyecto | persona | pendiente | | |
| 3.2 | Repo del proyecto **en la organización** | los dos | pendiente | | |
| 3.3 | Playbook en el repo, historial propio y remoto | agente | pendiente | | |
| 3.4 | Monorepo desde el starter | agente | pendiente | | |
| 3.4.1 | Paquete de la base `database/` | agente | pendiente | | |
| 3.4.2 | Admin por defecto: migración con el hash de la contraseña inicial (`npm run db:initial-admin`, lo corre la persona) | persona | pendiente | | |
| 3.5 | Ramas `develop` (por defecto) y `main`, y nada más; solo merge commit | agente | pendiente | | |
| 3.6 | Environments `dev` y `prod`; `prod` solo desde `main` | los dos | pendiente | | |
| 3.7 | App de GitHub de Claude con acceso al repo | persona | pendiente | | |
| 3.8 | Secret scanning y push protection | los dos | pendiente | | |
| 4.1 | Workspace y team propios, con Triage | persona | pendiente | | |
| 4.2 | MCP de Linear conectado | persona | pendiente | | |
| 4.3 | Estados (guidelines 18.2) | los dos | pendiente | | |
| 4.4 | Labels (18.5) | agente | pendiente | | |
| 4.5 | Vistas estándar (18.9) | persona | pendiente | | |
| 4.6 | Plantillas de issue y de spec (18.7) | persona | pendiente | | |
| 4.7 | IA de Linear apagada y notificaciones al mínimo | persona | pendiente | | |
| 4.8 | Integración de GitHub en el workspace | persona | pendiente | | |
| 4.9 | Regla por rama destino: merge a `main` → Hecho; `linear.team` en `infra.properties` | los dos | pendiente | | |
| 5.1 | Organización de Sentry | persona | pendiente | | |
| 5.2 | Un proyecto por componente | los dos | pendiente | | |
| 5.3 | Integración Sentry ↔ Linear | persona | pendiente | | |
| 5.4 | Alerta “Todo error nuevo → Linear”, solo `environment:prod`, y monitor de uptime de `/health` de prod | los dos | pendiente | | |
| 5.5 | DSN, `environment` y `release` en cada componente | agente | pendiente | | |
| 6.0 | Cuenta de Cloudflare decidida (los Workers no se mueven entre cuentas) | persona | pendiente | | |
| 6.0.1 | Token de API cargado en la terminal de la persona (solo modo automatizado) | persona | pendiente | | |
| 6.1 | `wrangler login` (o el token de 6.0.1) | persona | pendiente | | |
| 6.2 | `wrangler.jsonc` por app: raíz = prod, `previews` = dev | agente | pendiente | | |
| 6.3 | Un Worker por app en Cloudflare | los dos | pendiente | | |
| 6.4 | Cada Worker conectado a GitHub con Workers Builds | persona | pendiente | | |
| 6.4.1 | Build de producción de cada Worker | persona | pendiente | | |
| 6.4.2 | Builds de las ramas que no son `main` | persona | pendiente | | |
| 6.4.3 | Preview URLs activas | persona | pendiente | | |
| 6.4.4 | Dev publicado desde `develop` | los dos | pendiente | | |
| 6.4.5 | Checklist de Workers Builds confirmada, Worker por Worker | persona | pendiente | | |
| 6.5 | Sacar la plataforma anterior (si se migra, por ejemplo Vercel) | persona | pendiente | | |
| 6.6 | Dominio y DNS (opcional hasta salir a prod con dominio propio) | persona | pendiente | | |
| 6.7 | Custom domains de prod y URLs en `infra.properties` | los dos | pendiente | | |
| 6.8 | Neon: proyectos dev y prod, roles y Neon Auth | los dos | pendiente | | |
| 6.9 | Hyperdrive, R2, colas y secretos | los dos | pendiente | | |
| 6.10 | Health check | agente | pendiente | | |
| 7.1 | Plantillas copiadas: workflows `ci`, `migrate`, `release` y `e2e` (sin `apps/e2e` termina en verde), scripts `release.mjs`, `upload-preview.sh`, `verify-deploy.mjs` y `hours.mjs` (con `hours-extra.json`), `HOURS.md`, `.nvmrc`, `.github/CODEOWNERS` y `.github/dependabot.yml` | agente | pendiente | | |
| 7.2 | Secretos por Environment | persona | pendiente | | |
| 7.3 | Hooks locales (husky, lint-staged) y de Claude Code | agente | pendiente | | |
| 7.4 | Playwright con el smoke del login | agente | pendiente | | |
| 8.1 | Feedback desde la app (opcional) | los dos | pendiente | | |
| 9.1 | Notion para documentación pública (opcional) | los dos | pendiente | | |
| 10.1 | Documentos base actualizados e issue “Bootstrap” en Linear | agente | pendiente | | |
| 11.1 | Ciclo de prueba de punta a punta y primera versión | los dos | pendiente | | |
| 12.1 | Definition of Ready | los dos | pendiente | | |

## Registro

<!-- Una línea por cambio, la más nueva abajo: AAAA-MM-DD · <ID> · <estado> · <nota corta>. También los (verificar) abiertos y las decisiones de la persona. -->
