# apps/backoffice: AGENTS.md

Web de gestión: Vue 3 + Vite + TypeScript + Tailwind, SPA servida por un Worker de archivos estáticos (`starter-backoffice`).

- Estructura por feature (guidelines, sección 4.2): `src/features/<feature>/{api,components,pages}` y su `index.ts` con las rutas. Una feature no importa archivos internos de otra.
- `src/lib/api.ts` es el único cliente de la API: JWT en memoria, renovación con la cookie de sesión y errores como `ApiError`. Ante un 401 renueva el JWT una vez; si no puede, avisa con `onSessionExpired` y el router lleva al login con la pantalla en `?redirect=`. Ante un 403 `password_change_required` avisa con `onPasswordChangeRequired` y el router lleva a la pantalla de cambio de contraseña. Los componentes no hacen `fetch`.
- `src/lib/auth.ts` (`useAuth`) carga la sesión (`/v1/auth/me`). El guard global de `src/app/router.ts` pide sesión para toda pantalla salvo las `meta.public` (login; recuperar contraseña o registro, si se suman). Después del login se vuelve solo a un path de la app (`safeRedirect`), nunca a una URL completa.
- Cambio de contraseña obligatorio (guidelines 5.7): si `/v1/auth/me` dice `mustChangePassword`, el guard lleva a `/cambiar-contrasena` (`features/auth/pages/ChangePasswordPage.vue`) con la pantalla pedida en `?redirect=` y no deja ir a otra. La pantalla pide la actual, la nueva y la confirmación; al terminar (`useAuth().changePassword`, que recarga `/me`) vuelve a donde iba.
- Datos del servidor con TanStack Query (`features/<feature>/api/`); componentes de presentación con props y eventos, sin llamadas a la API.
- `VITE_API_URL` sale de `vite.config.ts` según el entorno del build (`local`, `dev`, `prod`). Nada secreto en el front.

Comandos: `npm run dev:backoffice` (raíz, puerto 5174), `npm test -w @starter/backoffice`, `npm run build -w @starter/backoffice`.
