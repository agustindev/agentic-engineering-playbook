// Public API of @starter/db: the only thing server apps import.
export { connectDb, type Db } from './client.ts'
export { ping, type DbIdentity } from './health.ts'
export { withUser, type Tx } from './with-user.ts'
export * as schema from './schema/index.ts'
export { TASK_STATUSES, type TaskStatus, type Task } from './schema/tasks.ts'
export {
  AccessControlRepository,
  type Page,
  type RoleWithPermissions,
  type CreateRoleInput,
  type UpdateRoleInput,
  type CreatePermissionInput,
} from './repositories/access-control.ts'
export { TasksRepository, type CreateTaskInput, type UpdateTaskInput } from './repositories/tasks.ts'
export { UserProfilesRepository } from './repositories/user-profiles.ts'
export type { UserProfile } from './schema/user-profiles.ts'
