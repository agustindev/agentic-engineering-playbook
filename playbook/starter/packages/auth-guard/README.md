# @starter/auth-guard

La auth de todos los Workers del proyecto, escrita una vez (guidelines, secciones 5.3, 5.5, 5.6 y 5.7): el control de sesión por defecto, la verificación del JWT de Neon Auth, el cambio de contraseña obligatorio y los permisos por acción. Detalle para agentes en `AGENTS.md`.

| Export                        | Qué hace                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `sessionGuard(PUBLIC_ROUTES)` | exige sesión en todo lo que cubre, salvo las rutas públicas (método + path exactos)      |
| `requireAuth`                 | verifica el `Bearer` contra el JWKS de `NEON_AUTH_URL` y deja el usuario en `c.var.user` |
| `requirePermission(...)`      | exige permisos `<recurso>:<acción>`; 403 si falta alguno                                 |
| `getUserAccess(c)`            | roles y permisos efectivos del usuario, una consulta por request                         |
| `onlyWithSession(middleware)` | corre un middleware solo con sesión (ej. `withDb`: las rutas públicas no abren conexión) |
| `passwordChangeGuard(rutas)`  | con `must_change_password`, 403 `password_change_required` salvo en `rutas` (exactas)    |
| `mustChangePassword(c)`       | la marca del perfil del usuario, una consulta por request                                |

| Comando                              | Qué hace                                   |
| ------------------------------------ | ------------------------------------------ |
| `npm test`                           | tests del guard y de los permisos, sin red |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript                        |
