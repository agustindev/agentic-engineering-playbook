/** Carga packages/db/.env.local en process.env sin pisar variables ya definidas. */
export function cargarEnvLocal(): void
/** Conexión directa (sin -pooler): Hyperdrive local de `wrangler dev` y scripts. */
export function urlDirecta(): string
