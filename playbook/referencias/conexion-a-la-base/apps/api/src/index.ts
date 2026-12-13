// Implementación de referencia: cómo un Worker monta la conexión de 14.8.
import { withDb } from "@<scope>/db/hono";

app.use("/v1/*", sessionGuard(PUBLIC_ROUTES)); // primero la sesión (5.6)
app.use("/v1/*", withDb);                      // después la base: sin sesión, no se abre conexión
