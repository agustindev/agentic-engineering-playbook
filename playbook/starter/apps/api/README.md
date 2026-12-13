# @starter/api

Worker HTTP de la API (Hono en Cloudflare Workers). Detalle para agentes en `AGENTS.md`.

| Comando                              | Qué hace                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`                        | `wrangler dev` contra la base de `database/.env.local` (`APP_ENV=local`)       |
| `npm run build`                      | `wrangler deploy --dry-run`: empaqueta y muestra los bindings de prod          |
| `npm test`                           | tests en el runtime de Workers; sin `TEST_DATABASE_URL` se saltean los de base |
| `npm run test:db`                    | crea una rama efímera de Neon desde dev, migra, corre todo y la borra          |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript                                                            |

- Toda ruta de `/v1` exige `Authorization: Bearer <JWT>` salvo las de `src/public-routes.ts` (login, sesión, token, recuperar la contraseña y el contrato). Una ruta pública nueva va ahí, con su por qué.
- Una cuenta que tiene que cambiar la contraseña (el admin por defecto, guidelines 5.7) recibe 403 `password_change_required` en todo salvo `GET /v1/auth/me`, `POST /v1/auth/password/change` y `POST /v1/auth/sign-out` (`PASSWORD_CHANGE_ROUTES`).
- Referencia de la API fuera de prod: `GET /v1/docs`. Contrato: `GET /v1/openapi.json`.
- Variables locales: copiar `.dev.vars.example` a `.dev.vars`.
