---
name: actualizar-playbook
description: Actualiza la copia del playbook que tiene este proyecto al último tag, o devuelve una mejora genérica al playbook. Usar cuando la persona dice "actualizar el playbook", "traer la última versión del playbook", "proponer esto al playbook", o cuando el arranque guiado detecta un tag más nuevo.
---

# Actualizar el playbook

Seguí la sección 7 de `playbook/setup/ARRANQUE_GUIADO.md`:

1. Leé en el encabezado de `SETUP_STATUS.md` la URL del playbook y la versión (tag `vN` y commit).
2. Cloná el playbook en una carpeta temporal **fuera** del repo y elegí el último tag `vN` (nunca lo que haya en `main`).
3. Leé el `CHANGELOG.md` del playbook desde la versión registrada hasta la nueva. Mostrale a la persona, **primero y aparte, lo que rompe** (cambios que piden tocar archivos del proyecto) y después lo nuevo, en pocas líneas. Seguí cuando diga que sí.
4. Reemplazá solo los archivos **del playbook** (tabla 7.1) que el proyecto no modificó. Los que el proyecto modificó, y los que salieron de las plantillas o del starter, mostráselos a la persona y que decida. Los archivos **del proyecto** no se tocan: lo que pidan, va como paso `pendiente`.
5. Sumá los pasos nuevos del catálogo a `SETUP_STATUS.md` como `pendiente`, actualizá el tag y el commit del encabezado y agregá la línea al registro.
6. Commit `chore: actualizar playbook a <vN>` directo a `develop` (sin PR, guidelines, sección 8.1), con la lista de lo que cambió y lo que quedó sin pisar. Borrá la carpeta temporal.

## Devolver una mejora al playbook

Si en el proyecto mejoró algo **genérico** (no del producto), seguí la sección 7.3: proponelo en una línea, y con el sí de la persona preparalo en un clon del playbook fuera del repo, sin datos del proyecto, siguiendo el `CONTRIBUTING.md` del playbook, como PR que revisa la persona. Nunca pushees directo al playbook.
