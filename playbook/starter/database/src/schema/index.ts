// Tablas de la base de datos (Drizzle). Cada dominio en su archivo y reexportado acá.
// Después de cambiar el esquema: `npm run db:generate` crea la migración en database/migrations.
export * from './access-control.ts'
export * from './tareas.ts'
export * from './user-profiles.ts'
