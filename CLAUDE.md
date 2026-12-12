# CLAUDE.md

@AGENTS.md

## Arranque guiado

Si la persona dice **iniciar** (o `/iniciar`, “arrancar el proyecto”, “seguir con el setup”, “dónde quedamos”), cargá el skill `iniciar` y seguí `playbook/setup/ARRANQUE_GUIADO.md`: la llevás de a un paso por vez, verificás cada uno y dejás registro en `SETUP_STATUS.md`, en la raíz del repo.

Si dice **actualizar el playbook**, cargá el skill `actualizar-playbook` (sección 7 del mismo archivo).

Si `origin` apunta al repo del playbook y no hay `SETUP_STATUS.md`, la persona clonó el playbook para arrancar un proyecto: el proyecto nunca se pushea a ese repo (paso 3.3 del arranque guiado). Si lo que se pidió es mejorar el playbook mismo, se trabaja como en cualquier repo.
