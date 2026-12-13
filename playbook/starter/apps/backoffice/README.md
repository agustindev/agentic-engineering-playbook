# @starter/backoffice

Web de gestión con login (Neon Auth a través de la API) y cambio de contraseña obligatorio en el primer ingreso de las cuentas con contraseña inicial. Detalle para agentes en `AGENTS.md`.

| Comando                              | Qué hace                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`                        | Vite en `http://localhost:5174`, contra la API local (`http://localhost:8787`) |
| `npm run build`                      | build de producción en `dist/`                                                 |
| `npm test`                           | Vitest + Vue Test Utils (jsdom)                                                |
| `npm run lint` / `npm run typecheck` | ESLint y `vue-tsc`                                                             |
