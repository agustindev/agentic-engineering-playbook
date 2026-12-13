# Cómo contribuir

Gracias por querer mejorar el playbook. Las contribuciones más valiosas salen de proyectos reales: un paso que no funcionó como decía la guía, un error con su arreglo, un script que faltaba, una regla que no se entendía.

## Antes de empezar

- **Cambio chico** (un error de tipeo, un link roto, una aclaración, una fila nueva en una tabla de errores): abrí el PR directamente.
- **Cambio grande** (una regla del proceso, una pieza de infraestructura, un paso nuevo del arranque, un cambio de estructura): abrí primero un [issue de mejora](https://github.com/beaglecoder/agentic-engineering-playbook/issues/new/choose) y esperá el visto bueno. Así no trabajás en algo que después no entra.
- **Una vulnerabilidad:** no abras un issue. Seguí [`SECURITY.md`](SECURITY.md).

## Cómo proponer un cambio

1. Hacé un fork y una rama desde `main`.
2. Hacé el cambio. Si toca una regla del proceso, cambiá también la sección de las guidelines que la define (`playbook/guidelines/ENGINEERING_GUIDELINES.md`) y los documentos y skills que la repiten (`AGENTS.md`, `playbook/team/`, `playbook/setup/`, `.claude/skills/`). Una regla que dice una cosa en un archivo y otra en otro es un bug.
3. Si cambia una regla, subí la versión del encabezado de las guidelines (`Versión N · fecha`) y agregá la entrada en el [`CHANGELOG.md`](CHANGELOG.md), en la versión que viene.
4. Abrí el PR a `main` de este repo. Contá qué cambia, por qué y, si viene de un proyecto real, qué pasó ahí.

> En este repo, el del playbook, los cambios entran por PR a `main`. Es distinto del flujo que el playbook define para los proyectos (push directo a `develop` y un único PR `develop → main`): eso es para el producto que armás con él.

## Cómo se escribe

- **Español rioplatense, con voseo:** “abrís”, “corré”, “fijate”. Frases cortas y concretas, sin marketing.
- **Instrucciones que un agente pueda ejecutar:** qué archivo, qué comando, cómo se verifica.
- **Placeholders, nunca datos reales:** `<org>`, `<repo>`, `<producto>`, `<scope>`, `<app>`, `<dominio>`, `ABC-123`.
- **Lo que no se pudo confirmar** en la documentación del proveedor se marca **(verificar)**. No se inventan nombres de menú, flags ni precios.
- **Commits** en [Conventional Commits](https://www.conventionalcommits.org/es/), en español: `docs(setup): …`, `feat(starter): …`, `fix(hooks): …`.

## El camino de vuelta: de tu proyecto al playbook

Cada proyecto lleva su copia del playbook. Cuando en un proyecto arreglás o mejorás algo que le sirve a cualquiera, esa mejora tiene que volver acá; si no, el próximo proyecto vuelve a tropezar con lo mismo.

**1. Separá lo genérico de lo del proyecto.** La referencia es la tabla de la sección 7.1 de [`ARRANQUE_GUIADO.md`](playbook/setup/ARRANQUE_GUIADO.md#71-qué-es-del-playbook-y-qué-es-del-proyecto):

| Es genérico (vuelve al playbook) | Es del proyecto (se queda allá) |
|---|---|
| Guidelines, guías de `playbook/setup/`, scripts y plantillas | `README.md` de la raíz, `SETUP_STATUS.md`, `infra.properties` |
| Skills de los roles, hooks, `.husky/`, `.mcp.json` | La arquitectura del producto (`playbook/architecture/README.md`) y sus ADRs `0001` en adelante |
| Tablas de errores, costos, plantillas de arquitectura | El documento de negocio y el funcional completado |
| El starter (`playbook/starter/`) | El código del producto, sus workflows y su `package.json` |

Una pregunta rápida: *¿esto le pasaría igual a otro proyecto con el mismo stack?* Si la respuesta es sí, es genérico.

**2. Llevalo a placeholders.** Sacá todo lo que identifique al proyecto: nombres, dominios, IDs de cuentas, de Workers, de Hyperdrive o de proyectos de Neon, URLs, nombres de personas, connection strings y cualquier secreto. Reemplazalos por los placeholders de arriba.

**3. Abrí el PR acá.** Con el agente es una línea: *“Llevá esta mejora al playbook: abrí un PR en https://github.com/beaglecoder/agentic-engineering-playbook con el cambio en placeholders, sin datos del proyecto”*. Antes de crear el PR, revisá el diff: es público.

**4. Cuando se publique la versión**, tu proyecto la recibe como a cualquier otra con **actualizar el playbook**.

## Lecciones de campo

Si algo falló en un proyecto real, documentalo donde lo va a buscar el próximo: en la tabla de errores que corresponde, con **síntoma** (lo que se ve, con el mensaje de error textual si hay), **causa** y **arreglo**.

| Si falló… | Tabla |
|---|---|
| Wrangler, Neon, Hyperdrive, Neon Auth, secretos | [`WRANGLER_Y_NEON.md`](playbook/setup/WRANGLER_Y_NEON.md#3-trampas-que-ya-nos-pasaron), sección 3 |
| CI/CD, ramas, versiones, migraciones, deploys | [`CI_CD.md`](playbook/setup/CI_CD.md#12-problemas-típicos), sección 12 |
| Workers Builds en el panel de Cloudflare | [`CLOUDFLARE_WORKERS_BUILDS.md`](playbook/setup/CLOUDFLARE_WORKERS_BUILDS.md#6-errores-típicos-y-cómo-se-ven), sección 6 |

Si el arreglo cambia una regla o un script, arreglá también la regla o el script, no solo la tabla. Si confirmaste algo que estaba marcado **(verificar)**, sacale la marca y decí en el PR cómo lo confirmaste.

## Versiones

- El playbook se versiona con tags `vN` (`v33`, `v34`, …), el mismo número que el encabezado de las guidelines.
- Cada versión tiene su entrada en el [`CHANGELOG.md`](CHANGELOG.md) con tres secciones: **Cambia**, **Rompe** y **Arreglos**.
- **Rompe** es todo lo que obliga a un proyecto existente a hacer algo al actualizar: un archivo que se mueve, un secreto que cambia de lugar, un comando que se renombra. Decí qué hacer, no solo qué cambió.
- El tag lo crea quien mantiene el repo, después del merge.

## Qué revisa el CI de este repo

Cada PR corre [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

- **shellcheck** sobre los scripts bash (`playbook/setup/`, `.claude/hooks/`, `.husky/`).
- **actionlint** sobre los workflows, incluidas las plantillas de `playbook/setup/plantillas/`.
- **Links:** que los links relativos de los `.md` apunten a archivos que existen.
- **Tests de los hooks** (`tests/`): que el bloqueo de `--no-verify` y los checks se comporten como dicen las guidelines.

Los comandos exactos están en el workflow; corrélos antes de abrir el PR.

## Conducta

Participar en este proyecto implica respetar el [código de conducta](CODE_OF_CONDUCT.md).

Al contribuir, aceptás que tu aporte se publique bajo la [licencia MIT](LICENSE) del repo.
