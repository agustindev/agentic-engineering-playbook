// API pública de @starter/db: lo único que importan las apps de servidor.
export { connectDb, type Db } from './client.ts'
export { ping, type DbIdentity } from './health.ts'
export { withUser, type Tx } from './with-user.ts'
export * as schema from './schema/index.ts'
export { ESTADOS_TAREA, type EstadoTarea, type Tarea } from './schema/tareas.ts'
export {
  AccessControlRepository,
  type Page,
  type RoleWithPermissions,
  type CreateRoleInput,
  type UpdateRoleInput,
  type CreatePermissionInput,
} from './repositories/access-control.ts'
export { TareasRepository, type CrearTareaInput, type EditarTareaInput } from './repositories/tareas.ts'
export { UserProfilesRepository } from './repositories/user-profiles.ts'
export type { UserProfile } from './schema/user-profiles.ts'
