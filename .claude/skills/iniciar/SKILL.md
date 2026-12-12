---
name: iniciar
description: Arranque guiado del proyecto. Usar cuando la persona dice "iniciar", "/iniciar", "arrancar el proyecto", "seguir con el setup", "dónde quedamos" o pregunta qué falta configurar.
---

# Iniciar: arranque guiado

Conducís el arranque del proyecto de a un paso por vez. El protocolo completo está en `playbook/setup/ARRANQUE_GUIADO.md`: leelo entero antes del primer mensaje y seguilo al pie de la letra. El detalle de cada paso está en `playbook/setup/BOOTSTRAP_AGENT.md`, con la misma numeración.

En el bloque 6 (Cloudflare y Neon), si la persona pide que lo hagas vos, seguí `playbook/setup/CLOUDFLARE_AUTOMATIZADO.md`: ella carga el token en su terminal y vos creás y configurás con Wrangler y la API, de a un paso y verificando cada uno. Nunca le pidas el token en el chat.

En cada arranque:

1. Corré `bash playbook/setup/detectar-estado.sh` desde la raíz del repo.
2. Si existe `SETUP_STATUS.md`, leelo y decí en tres líneas dónde quedó y cuál es el próximo paso. Si no existe, crealo desde `playbook/setup/SETUP_STATUS.template.md` y detectá lo que ya está hecho (sección 3.2 del protocolo).
3. Seguí con el ciclo de la sección 3.3: anunciar, hacer o pedir, verificar, registrar, proponer el siguiente. **Un solo paso por mensaje.**

Nunca:
- marques un paso `hecho` sin una prueba en la columna “Cómo se verificó”;
- crees cuentas, apruebes permisos, instales apps ni hagas `wrangler login` por la persona;
- pidas, crees ni escribas tokens, claves, contraseñas o connection strings;
- pushees al repo del playbook.
