// Implementación de referencia del patrón 5.6 (Hono). Se adapta al stack del proyecto; no se copia tal cual.
import { createMiddleware } from "hono/factory";
import { requireAuth } from "./index"; // verificación local del JWT con jose (sección 5.3)

/** "MÉTODO /path" exacto, sin comodines. Ej.: "POST /v1/auth/sign-in/email". */
export type PublicRoute = `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /${string}`;

/**
 * Exige sesión (JWT válido) en todo lo que cubre, salvo las rutas públicas listadas.
 * Se monta una sola vez por Worker: app.use("/v1/*", sessionGuard(PUBLIC_ROUTES)).
 */
export function sessionGuard(publicRoutes: readonly PublicRoute[]) {
  for (const r of publicRoutes) {
    if (r.includes("*") || r.includes(":")) throw new Error(`Ruta pública con comodín o parámetro: ${r}`);
  }
  const publicas = new Set<string>(publicRoutes);
  return createMiddleware((c, next) => {
    const path = c.req.path.length > 1 ? c.req.path.replace(/\/+$/, "") : c.req.path; // "/x/" = "/x"
    const method = c.req.method === "HEAD" ? "GET" : c.req.method;
    return publicas.has(`${method} ${path}`) ? next() : requireAuth(c, next);
  });
}
