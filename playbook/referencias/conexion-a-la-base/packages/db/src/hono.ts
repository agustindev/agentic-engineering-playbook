// Implementación de referencia del patrón de conexión de 14.8 (Hono + Hyperdrive). Se adapta; no se copia tal cual.
import { createMiddleware } from "hono/factory";
import { connectDb, type Db } from "./client";

/** Nombre del binding de Hyperdrive en el wrangler.jsonc de cada Worker (8.3). El mismo en todos los Workers. */
export const DB_BINDING = "HYPERDRIVE";

type DbEnv = { Bindings: { [DB_BINDING]: Hyperdrive }; Variables: { db: Db } };

/** Una conexión por request, cerrada sin demorar la respuesta; Hyperdrive hace el pool. */
export const withDb = createMiddleware<DbEnv>(async (c, next) => {
  const hyperdrive = c.env[DB_BINDING];
  if (!hyperdrive?.connectionString) {
    throw new Error(`Falta el binding ${DB_BINDING}: la base no está configurada en este Worker`);
  }
  const { db, close } = await connectDb(hyperdrive.connectionString);
  c.set("db", db);
  try {
    await next();
  } finally {
    c.executionCtx.waitUntil(close());
  }
});
