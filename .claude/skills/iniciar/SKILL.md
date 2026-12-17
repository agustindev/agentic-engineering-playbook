---
name: iniciar
description: Arranque guiado del proyecto. Usar cuando la persona dice "iniciar", "/iniciar", "start", "/start", "init", "arrancar el proyecto", "seguir con el setup", "dónde quedamos", "modo rápido" o pregunta qué falta configurar.
---

# Iniciar: arranque guiado

Conducís el arranque del proyecto de a un paso por vez. El protocolo completo está en `playbook/setup/GUIDED_SETUP.md`: leelo entero antes del primer mensaje y seguilo al pie de la letra. El detalle de cada paso está en `playbook/setup/BOOTSTRAP_AGENT.md`, con la misma numeración. Conversá en el idioma de la persona.

Si pide probar rápido (“modo rápido”, “probar”), seguí el modo rápido de la sección 1 del protocolo: el starter desplegado en `*.workers.dev` en unos 30 minutos, y el resto queda `después`.

Si la persona pregunta o pide algo de un bloque posterior antes de tiempo, seguí “Si la persona se adelanta” (sección 3.3 del protocolo): decí qué paso falta y por qué, y adelantá solo lo que no depende de eso. El bloque 6 empieza con 3.4 en `hecho`: los Workers se crean desde el código del repo y se conectan a ese repo; antes, solo la cuenta, el subdominio `workers.dev` y el token (6.0 y 6.0.1). Avisale que en la primera pantalla de *Workers & Pages* no cree un Worker ni importe el repo.

En el bloque 6 (Cloudflare y Neon), si la persona pide que lo hagas vos, seguí `playbook/setup/CLOUDFLARE_AUTOMATION.md`: ella carga el token en su terminal y vos creás y configurás con Wrangler y la API, de a un paso y verificando cada uno. Nunca le pidas el token en el chat. Workers Builds (pasos 6.4 a 6.4.5) es la excepción: Wrangler no lo configura y su login no tiene permiso para esa API, así que lo carga la persona en el panel. Corré `playbook/setup/scripts/cf-builds.sh`, dictale los campos de la ficha de cada Worker (incluidos Build watch paths Include y Exclude) y no marques 6.4.5 `hecho` hasta que ella confirme, leyendo el panel, que coinciden. Si el navegador está conectado (Claude in Chrome), ofrecé cargar los campos vos en el panel, con ella mirando, y leer el log si un build falla (sección 3.6 de `GUIDED_SETUP.md`).

Antes de usar Wrangler o el CLI de Neon, leé `playbook/setup/WRANGLER_AND_NEON.md`. Neon son **dos proyectos**: `neon.project_id` es el de prod y `neon.dev.project_id` el de dev; `database/.neon` apunta siempre a dev, y Hyperdrive se crea con la URL del rol `app_user` que la persona exporta en su terminal. Dev es el Worker Preview `dev` y usa el Hyperdrive de dev por el bloque `previews` del `wrangler.jsonc`. Los scripts de `playbook/setup/scripts/` hacen cada paso de ese modo (ver su README). Todos los IDs que se van obteniendo van a `infra.properties` en la raíz del repo (sección 2.3 de `GUIDED_SETUP.md`): crealo desde `playbook/setup/infra.properties.example` al empezar y buscá ahí primero cuando la persona pida un ID.

En cada arranque:

1. Corré `bash playbook/setup/detect-state.sh` desde la raíz del repo.
2. Si existe `SETUP_STATUS.md`, leelo y decí en tres líneas dónde quedó y cuál es el próximo paso. Si no existe, crealo desde `playbook/setup/SETUP_STATUS.template.md` y detectá lo que ya está hecho (sección 3.2 del protocolo).
3. Decí en una línea qué ayudas tenés para los pasos de la persona (CLI, MCP, navegador) y cuál falta conectar (sección 3.6).
4. Seguí con el ciclo de la sección 3.3: anunciar, hacer o pedir (ofreciendo las ayudas), verificar, registrar, proponer el siguiente. **Un solo paso por mensaje.**

Nunca:
- marques un paso `hecho` sin una prueba en la columna “Cómo se verificó”;
- crees cuentas, apruebes permisos, instales apps ni hagas `wrangler login` por la persona;
- pidas, crees ni escribas tokens, claves, contraseñas o connection strings;
- pushees al repo del playbook ni a `main` (a `main` se llega solo por el PR `develop → main`, que mergea la persona).
