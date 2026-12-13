# @starter/api

Worker HTTP de la API (Hono en Cloudflare Workers). Detalle para agentes en `AGENTS.md`.

| Comando                              | Qué hace                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`                        | `wrangler dev` contra la base de `packages/db/.env.local` (`APP_ENV=local`)    |
| `npm run build`                      | `wrangler deploy --dry-run`: empaqueta y muestra los bindings de prod          |
| `npm test`                           | tests en el runtime de Workers; sin `TEST_DATABASE_URL` se saltean los de base |
| `npm run test:db`                    | crea una rama efímera de Neon desde dev, migra, corre todo y la borra          |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript                                                            |

- Toda ruta de `/v1` exige `Authorization: Bearer <JWT>` salvo las de `src/public-routes.ts` (login, sesión, token, recuperar la contraseña y el contrato). Una ruta pública nueva va ahí, con su por qué.
- Referencia de la API fuera de prod: `GET /v1/docs`. Contrato: `GET /v1/openapi.json`.
- Variables locales: copiar `.dev.vars.example` a `.dev.vars`.
