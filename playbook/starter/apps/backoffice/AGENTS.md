# apps/backoffice: AGENTS.md

Web de gestión: Vue 3 + Vite + TypeScript + Tailwind, SPA servida por un Worker de archivos estáticos (`starter-backoffice`).

- Estructura por feature (guidelines, sección 4.2): `src/features/<feature>/{api,components,pages}` y su `index.ts` con las rutas. Una feature no importa archivos internos de otra.
- `src/lib/api.ts` es el único cliente de la API: JWT en memoria, renovación con la cookie de sesión y errores como `ApiError`. Los componentes no hacen `fetch`.
- `src/lib/auth.ts` (`useAuth`) carga la sesión (`/v1/auth/me`) y el guard de `src/app/router.ts` manda al login lo que no es `meta.public`.
- Datos del servidor con TanStack Query (`features/<feature>/api/`); componentes de presentación con props y eventos, sin llamadas a la API.
- `VITE_API_URL` sale de `vite.config.ts` según el entorno del build (`local`, `dev`, `prod`). Nada secreto en el front.

Comandos: `npm run dev:backoffice` (raíz, puerto 5174), `npm test -w @starter/backoffice`, `npm run build -w @starter/backoffice`.
