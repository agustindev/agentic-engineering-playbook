# Protección por defecto: implementación de referencia

Una forma de implementar el patrón de la sección 5.6 de las guidelines: **todo exige sesión salvo lo que se declara público**. Es una referencia, no código para copiar tal cual: se adapta al stack y a la estructura del proyecto, y lo que tiene que quedar cumplido son los requisitos de 5.6.

**Stack de esta referencia:** Cloudflare Workers con Hono, monorepo (npm o pnpm), Neon Auth (Better Auth) y verificación local del JWT con `jose` (`requireAuth` de la sección 5.3).

| Archivo | Qué resuelve |
|---|---|
| `packages/auth-guard/src/session.ts` | El middleware compartido: un solo punto de control que exige sesión salvo en las rutas públicas. Lo usan todos los Workers HTTP del proyecto |
| `apps/api/src/public-routes.ts` | La lista de rutas públicas de esta API, con método y path exactos |
| `apps/api/src/index.ts` | El orden de montaje: CORS, `/health`, el guard y recién después la base y los routers |
| `apps/api/test/protected-routes.test.ts` | El test que recorre todas las rutas y exige `401` sin token salvo en las públicas |

## Cómo se adapta

- **Monorepo (como acá):** el middleware vive una sola vez en un paquete interno (`packages/auth-guard`) y cada Worker que expone rutas lo monta. Cada app aporta solo su lista de rutas públicas y su controller de auth.
- **Multirepo:** cada repo que expone una API tiene que cumplir el patrón. Si la organización puede publicar paquetes privados, el middleware se publica una vez y cada repo lo instala con versión fija. Si no, se implementa en cada repo. En los dos casos, cada repo tiene su lista y su test.
- **Otro framework u otro proveedor de auth:** cambian los nombres (un `beforeEach` del router, un guard, un filtro), no los requisitos. Lo que no cambia: un solo punto de control antes de los controllers, lista exacta sin comodines, `401` sin llegar al controller y el test.
- **Una sola fuente del JWT:** todos los Workers del proyecto validan contra el mismo JWKS, `iss` y `aud` (5.3), configurados igual en cada Worker.
