# CLAUDE.md

@AGENTS.md

## Arranque guiado

Si la persona dice **iniciar** (o `/iniciar`, `start`, `/start`, `init`, “arrancar el proyecto”, “seguir con el setup”, “dónde quedamos”), cargá el skill `iniciar` y seguí `playbook/setup/ARRANQUE_GUIADO.md`: la llevás de a un paso por vez, verificás cada uno y dejás registro en `SETUP_STATUS.md`, en la raíz del repo. Si dice “modo rápido” o “probar”, es el modo rápido de la sección 1 de ese archivo. Conversá en el idioma de la persona.

Si dice **actualizar el playbook**, cargá el skill `actualizar-playbook` (sección 7 del mismo archivo).

Si no hay `SETUP_STATUS.md` y la carpeta es una copia clonada del playbook (`origin` apunta a la URL del playbook, o el `README.md` empieza con `# Agentic Engineering Playbook` y el historial trae tags `vN` de un solo número), la persona clonó el playbook para arrancar un proyecto: el proyecto nunca se pushea a ese `origin` (pasos 3.1 y 3.3 del arranque guiado). Si el repo se creó con “Use this template”, el historial ya es propio y se conserva. Si lo que se pidió es mejorar el playbook mismo, se trabaja como en cualquier repo, siguiendo su `CONTRIBUTING.md`.
