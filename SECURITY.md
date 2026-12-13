# Seguridad

## Cómo reportar una vulnerabilidad

**No abras un issue público.** Reportala en privado con GitHub Security Advisories:

1. Entrá a la pestaña [**Security**](https://github.com/beaglecoder/agentic-engineering-playbook/security) del repo.
2. Tocá **Report a vulnerability**.
3. Contá qué archivo o regla está afectado, cómo se reproduce y qué impacto tiene en un proyecto que usa el playbook.

El reporte lo ven solo quienes mantienen el repo. Te respondemos en el mismo advisory, acordamos el arreglo y, cuando está publicado, lo anunciamos en el [`CHANGELOG.md`](CHANGELOG.md) con crédito para vos si lo querés.

## Qué entra en el alcance

- **Scripts** de `playbook/setup/` (por ejemplo, que filtren una connection string o un token en la salida, o que carguen un secreto en el entorno equivocado).
- **Hooks** de `.claude/hooks/` y `.husky/` (por ejemplo, una forma de saltear el bloqueo de `--no-verify`).
- **Plantillas** de `playbook/setup/plantillas/` y del starter (por ejemplo, permisos de más en un workflow de GitHub Actions).
- **Patrones de seguridad de las guidelines** (autenticación, RLS, manejo de secretos, seguridad perimetral) que, aplicados como dicen, dejen un proyecto expuesto.

Queda fuera: las vulnerabilidades de Cloudflare, Neon, GitHub, Linear, Sentry o Claude Code mismos (reportalas a cada proveedor), y los errores de configuración de un proyecto puntual que no vengan del playbook.

## Nunca publiques secretos

Ni en issues, ni en PRs, ni en comentarios, ni en capturas: tokens, connection strings, claves de API, DSN con credenciales, cookies o contenidos de `.dev.vars`, `.env.local` o `infra.properties` con datos reales. Si pegaste uno por error, **rotalo ya** en el proveedor: borrar el comentario no alcanza.
