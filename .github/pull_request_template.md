<!--
El único PR del repo es develop → main: el pase a prod. Lo abre `npm run release`, que escribe el cuerpo
(versión, cambios e issues). Si se abre a mano, usá este checklist. A develop se sube sin PR (guidelines, sección 8.1).
-->

## Pase a prod: vX.Y.Z

Issues incluidos: (los lista `npm run release`)

## Antes de mergear (merge commit, lo hace la persona)

- [ ] Checks en verde: `checks`, `release-checks`, `solo-desde-develop` y `e2e` (si el proyecto tiene e2e).
- [ ] Migraciones compatibles hacia atrás (o no hay).
- [ ] Esta versión se probó en dev: QA verificó y el PO aceptó cada issue.
- [ ] Revisión de todo lo que entró desde el último tag (`git log -p <último tag>..HEAD`), sin bloqueantes, con su resultado acá.
- [ ] Code review del PR completo (`playbook/team/CODE_REVIEW.md`).
- [ ] Documentación pública preparada para publicar, si cambia algo visible para el usuario.
- [ ] Plan para volver atrás: `npx wrangler rollback` del Worker afectado y, si hubo migración, cómo se revierte (guidelines, secciones 8.7 y 11.6).
