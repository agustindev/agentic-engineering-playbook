/** Loads database/.env.local into process.env without overwriting variables already set. */
export function loadLocalEnv(): void
/** Direct connection (no -pooler): local Hyperdrive for `wrangler dev`, and scripts. */
export function directUrl(): string
