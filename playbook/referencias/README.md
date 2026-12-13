# Implementaciones de referencia

El playbook no trae librerías ni código que un proyecto importe. Define **patrones**: qué tiene que cumplir cualquier implementación, sin importar el stack ni cómo se reparta el código en repos. Esta carpeta guarda, para algunos de esos patrones, **una forma de implementarlos** que ya funcionó en un proyecto real.

Cómo se usan:

- **Son una referencia, no código para copiar tal cual.** El agente (o la persona) la lee para entender la forma y la implementa en el proyecto con su propio stack, nombres y estructura. Si el proyecto usa otro framework, otro proveedor de auth u otro driver de base, cambia el código y se mantienen los requisitos.
- **Lo que no se negocia son los requisitos del patrón**, en la sección de las guidelines que cada referencia indica. Una implementación distinta está bien mientras los cumpla, incluido el test que lo comprueba.
- **Dentro del proyecto, una sola implementación compartida en runtime** siempre que la estructura lo permita: en un monorepo, un paquete interno (`packages/<nombre>`) que usan todos los Workers, nunca una copia por app. En multirepo se publica como paquete privado versionado o, si no se puede, se implementa en cada repo que lo necesita, con el mismo test en cada uno.
- Nada de esta carpeta entra en `cp -R playbook/setup/plantillas/. ./`: eso es solo para los workflows y scripts de CI/CD.

| Referencia | Patrón | Stack de la referencia |
|---|---|---|
| [`proteccion-por-defecto/`](proteccion-por-defecto/) | Sesión por defecto y lista de rutas públicas (guidelines, 5.6) | Workers + Hono, monorepo pnpm, Neon Auth, `jose` |
| [`conexion-a-la-base/`](conexion-a-la-base/) | Conexión a la base con credenciales en Cloudflare (guidelines, 14.8) | Workers + Hono, Hyperdrive, Drizzle con `pg`, monorepo pnpm |
