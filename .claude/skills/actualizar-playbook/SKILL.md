---
name: actualizar-playbook
description: Actualiza la copia del playbook que tiene este proyecto. Usar cuando la persona dice "actualizar el playbook", "traer la última versión del playbook" o cuando el arranque guiado detecta que hay una versión más nueva.
---

# Actualizar el playbook

Seguí la sección 7 de `playbook/setup/ARRANQUE_GUIADO.md`:

1. Leé la versión del playbook en el encabezado de `SETUP_STATUS.md`.
2. Bajá el playbook nuevo a una carpeta temporal fuera del repo y listá qué cambió desde esa versión.
3. Reemplazá solo los archivos **del playbook** (tabla 7.1) que el proyecto no modificó. Los que el proyecto modificó, mostráselos a la persona y que decida. Los archivos **del proyecto** no se tocan.
4. Sumá los pasos nuevos del catálogo a `SETUP_STATUS.md` como `pendiente`, actualizá la versión y el registro.
5. Commit `chore: actualizar playbook a <commit>` en `develop` (sin PR, guidelines, sección 8.1) con la lista de lo que cambió y lo que quedó sin pisar en el cuerpo del commit y en el issue.
