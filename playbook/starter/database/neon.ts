import { defineConfig } from '@neon/config/v1'

// Neon policy as code (guidelines, section 14.8). Applied with `neon deploy` from database
// to the .neon project (starter-dev); to prod, with starter-prod's `--project-id` (infra.properties).
export default defineConfig({
  // Neon Auth (managed Better Auth) for the backoffice login. Its tables live in the
  // neon_auth schema, which belongs to Neon: Drizzle doesn't touch it (schemaFilter in drizzle.config.ts).
  auth: true,
  branch: (branch) => {
    // Each project's main branch (dev in starter-dev, production in starter-prod): no expiry.
    if (branch.isDefault) return {}
    // New personal or PR branches (`neon checkout <name> --create`): they expire on their own.
    if (!branch.exists) return { ttl: '7d' }
    return {}
  },
})
