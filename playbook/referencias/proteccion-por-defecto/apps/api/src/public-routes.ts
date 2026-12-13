// Implementación de referencia del patrón 5.6. Lo único público de la API: sumar una ruta acá lo revisa Seguridad.
import type { PublicRoute } from "@<scope>/auth-guard";

export const PUBLIC_ROUTES = [
  "POST /v1/auth/sign-in/email",      // login
  "POST /v1/auth/sign-up/email",      // registro: 404 salvo AUTH_ALLOW_SIGN_UP=true
  "POST /v1/auth/sign-out",           // usa la cookie de sesión, no el JWT
  "GET /v1/auth/session",             // idem
  "GET /v1/auth/token",               // canjea la cookie por el JWT corto
  "POST /v1/auth/password/forgot",    // recuperar contraseña
  "POST /v1/auth/password/reset",
] as const satisfies readonly PublicRoute[];
