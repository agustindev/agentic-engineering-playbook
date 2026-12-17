// The product's Neon projects (infra.properties, Neon section). Each has its own database and Neon Auth.
// The ids aren't secret: the endpoint is already in the public Neon Auth URL. They let /health
// name the project it connected to, based on what the database and the Auth URL report.
//
// PLACEHOLDERS: filled in during the Neon step of the bootstrap with `neon projects list`, `neon branches list`
// and the host of each project's Neon Auth URL. While they say "completar", /health in prod and dev
// marks db and auth as down (it can't tell which project they are): on purpose, so it doesn't go unnoticed.

export type NeonProject = {
  /** Project name in Neon. */
  name: 'starter-prod' | 'starter-dev'
  /** App environment that must use it (APP_ENV). */
  env: 'prod' | 'dev'
  projectId: string
  /** Neon branch used by the app and Auth, with its id. */
  branch: string
  branchId: string
  /** That branch's endpoint (compute): the first label of the Neon Auth host. */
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

/** Neon project by its id, or `undefined` if it isn't one of the product's (local or test database). */
export function neonProjectById(projectId: string | null): NeonProject | undefined {
  return NEON_PROJECTS.find((p) => p.projectId === projectId)
}

/** Neon project of a Neon Auth URL (`https://<endpoint>.neonauth.<region>.neon.tech/...`). */
export function neonProjectByAuthUrl(authUrl: string): NeonProject | undefined {
  const endpointId = new URL(authUrl).hostname.split('.')[0]
  return NEON_PROJECTS.find((p) => p.endpointId === endpointId)
}
