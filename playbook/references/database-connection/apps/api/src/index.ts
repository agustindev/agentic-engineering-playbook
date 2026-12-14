// Implementación de referencia: cómo un Worker monta la conexión de 14.8.
import type { MiddlewareHandler } from "hono";
import { withDb } from "@<scope>/db/hono";

// sessionGuard deja pasar las rutas públicas (login, OpenAPI…) sin usuario; en las demás,
// requireAuth (5.3) deja el usuario verificado en c.get("user").
// La base solo se abre cuando hay sesión, así una ruta pública no gasta conexión.
const onlyWithSession =
  (mw: MiddlewareHandler): MiddlewareHandler =>
  (c, next) => (c.get("user") ? mw(c, next) : next());

app.use("/v1/*", sessionGuard(PUBLIC_ROUTES));  // primero la sesión (5.6)
app.use("/v1/*", onlyWithSession(withDb));      // después la base: sin sesión, no se abre conexión
