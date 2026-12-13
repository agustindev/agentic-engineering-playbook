# Conexión a la base: implementación de referencia

Una forma de implementar el patrón de conexión de la sección 14.8 de las guidelines: **ninguna app arma conexiones ni lee credenciales, y las credenciales viven solo en Cloudflare**. Es una referencia, no código para copiar tal cual: se adapta al stack y a la estructura del proyecto, y lo que tiene que quedar cumplido son los requisitos de 14.8.

**Stack de esta referencia:** Cloudflare Workers con Hono, Hyperdrive, Drizzle con el driver `pg` y Neon, en un monorepo (npm o pnpm).

| Archivo | Qué resuelve |
|---|---|
| `packages/db/src/hono.ts` | `withDb`: una conexión por request a partir del binding `HYPERDRIVE`, cerrada sin demorar la respuesta. Va en un subpath (`@<scope>/db/hono`) para que scripts y seeds no carguen Hono |
| `apps/api/src/index.ts` | Cómo la monta un Worker: después del guard de sesión, así sin sesión no se abre conexión |

`connectDb` (el cliente) está en la sección 14.8 de las guidelines.

## Cómo se adapta

- **Monorepo (como acá):** el módulo vive una sola vez en `packages/db` y lo usan todos los Workers del proyecto (HTTP, crons, consumers).
- **Multirepo:** el módulo se publica como paquete privado versionado o, si no se puede, se implementa en cada repo que toca la base. Lo que no cambia: todos los Workers del proyecto, estén en el repo que estén, usan el **mismo binding** (`HYPERDRIVE`) apuntando a la **misma configuración de Hyperdrive** de cada entorno. La credencial se carga una vez en Cloudflare, no una por repo.
- **Otro framework o driver:** cambia el middleware (o el equivalente: un plugin, un hook por request), no el criterio. La URL sale del binding de Cloudflare, nunca del código ni de una variable suelta.
