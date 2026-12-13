// Proyectos de Neon del producto (infra.properties, sección Neon). Cada uno tiene su base y su Neon Auth.
// Los ids no son secretos: el endpoint ya está en la URL pública de Neon Auth. Sirven para que /health
// diga con nombre a qué proyecto se conectó, a partir de lo que informan la base y la URL de Auth.
//
// PLACEHOLDERS: se completan en el paso de Neon del arranque con `neon projects list`, `neon branches list`
// y el host de la URL de Neon Auth de cada proyecto. Mientras digan "completar", /health en prod y dev
// marca db y auth como caídos (no sabe de qué proyecto son): es a propósito, para que no pase desapercibido.

export type NeonProject = {
  /** Nombre del proyecto en Neon. */
  name: 'starter-prod' | 'starter-dev'
  /** Entorno de la app que tiene que usarlo (APP_ENV). */
  env: 'prod' | 'dev'
  projectId: string
  /** Rama de Neon que usan la app y Auth, con su id. */
  branch: string
  branchId: string
  /** Endpoint (compute) de esa rama: es el primer tramo del host de Neon Auth. */
  endpointId: string
}

export const NEON_PROJECTS: readonly NeonProject[] = [
  {
    name: 'starter-prod',
    env: 'prod',
    projectId: 'completar-project-id-prod',
    branch: 'production',
    branchId: 'br-completar-prod',
    endpointId: 'ep-completar-prod',
  },
  {
    name: 'starter-dev',
    env: 'dev',
    projectId: 'completar-project-id-dev',
    branch: 'dev',
    branchId: 'br-completar-dev',
    endpointId: 'ep-completar-dev',
  },
]

/** Proyecto de Neon por su id, o `undefined` si no es uno del producto (base local o de test). */
export function neonProjectById(projectId: string | null): NeonProject | undefined {
  return NEON_PROJECTS.find((p) => p.projectId === projectId)
}

/** Proyecto de Neon de una URL de Neon Auth (`https://<endpoint>.neonauth.<región>.neon.tech/...`). */
export function neonProjectByAuthUrl(authUrl: string): NeonProject | undefined {
  const endpointId = new URL(authUrl).hostname.split('.')[0]
  return NEON_PROJECTS.find((p) => p.endpointId === endpointId)
}
