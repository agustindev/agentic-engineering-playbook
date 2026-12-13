import { defineConfig } from '@neon/config/v1'

// Política de Neon como código (guidelines, sección 14.8). Se aplica con `neon deploy` desde packages/db
// al proyecto de .neon (starter-dev); a prod, con `--project-id` de starter-prod (infra.properties).
export default defineConfig({
  // Neon Auth (Better Auth gestionado) para el login del backoffice. Sus tablas viven en el
  // esquema neon_auth, que es de Neon: Drizzle no lo toca (schemaFilter en drizzle.config.ts).
  auth: true,
  branch: (branch) => {
    // Rama principal de cada proyecto (dev en starter-dev, production en starter-prod): sin vencimiento.
    if (branch.isDefault) return {}
    // Ramas nuevas personales o de PR (`neon checkout <nombre> --create`): vencen solas.
    if (!branch.exists) return { ttl: '7d' }
    return {}
  },
})
