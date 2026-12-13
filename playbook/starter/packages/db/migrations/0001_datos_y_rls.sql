-- Datos base del control de acceso: el rol de sistema `admin` con el permiso comodín `*` y los permisos
-- del catálogo de apps/api/src/lib/permissions.ts. Idempotente.
INSERT INTO "permissions" ("key", "description") VALUES
	('*', 'Todos los permisos (administrador)'),
	('access-control:read', 'Ver roles, permisos y asignaciones'),
	('access-control:write', 'Crear, editar y asignar roles y permisos'),
	('tareas:read', 'Ver sus tareas'),
	('tareas:write', 'Crear, editar y borrar sus tareas')
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "roles" ("key", "name", "description", "is_system") VALUES
	('admin', 'Administrador', 'Acceso total. Rol de sistema: no se borra ni cambian sus permisos.', true)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r, "permissions" p
WHERE r."key" = 'admin' AND p."key" = '*'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- RLS de tareas (guidelines, sección 7.1): habilitado y forzado (también para el dueño de la tabla).
-- Cada usuario ve y cambia solo sus filas. `app.user_id` lo fija `withUser` (packages/db/src/with-user.ts)
-- por transacción; sin él, current_setting devuelve NULL o '' y la política no deja ver ni escribir nada.
ALTER TABLE "tareas" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tareas" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tareas_del_usuario" ON "tareas"
	USING ("owner_id" = current_setting('app.user_id', true))
	WITH CHECK ("owner_id" = current_setting('app.user_id', true));
