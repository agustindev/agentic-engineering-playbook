// Implementación de referencia del patrón 5.6: el orden de montaje en el Worker HTTP.
import { Hono } from "hono";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { sessionGuard } from "@<scope>/auth-guard";
import { withDb } from "@<scope>/db/hono";
import { cors } from "./cors";
import { PUBLIC_ROUTES } from "./public-routes";
import { healthRoutes } from "./routes/health";
import { rutasAuth } from "./routes/auth";
import { rutasPerfil } from "./routes/perfil";

const app = new Hono<AppEnv>();

app.use("*", requestId(), secureHeaders(), cors);      // CORS responde el preflight antes del guard
app.route("/health", healthRoutes);                     // fuera de /v1, sin sesión (3.10)
app.use("/v1/*", sessionGuard(PUBLIC_ROUTES));          // desde acá, todo exige sesión
app.use("/v1/*", withDb);                               // conexión por request (14.8), solo con sesión
app.route("/v1/auth", rutasAuth);                       // reenvía a Neon Auth (tabla de 5.6)
app.route("/v1/perfil", rutasPerfil);                   // CRUD REST: sin auth propia, solo permisos (5.5)

export default app;
