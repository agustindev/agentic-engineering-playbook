import type { ExactRoute, PublicRoute } from '@starter/auth-guard'

// Lo único público de la API (guidelines, sección 5.6): todo lo demás bajo /v1 exige sesión por `sessionGuard`,
// incluida una ruta que todavía no existe. Método + path exactos, nunca un prefijo ni un comodín, y cada una con
// por qué es pública. Sumar una ruta acá la revisa Seguridad. `test/rutas-protegidas.test.ts` comprueba que toda
// ruta que no está en la lista responde 401 sin token y que la lista no nombra rutas que ya no existen.
//
// Fuera de esta lista, y fuera de /v1: `GET /health` (sin datos sensibles, guidelines 3.10). El preflight de CORS
// (`OPTIONS`) lo responde el middleware de CORS antes del control de sesión.

export const PUBLIC_ROUTES = [
  // Rutas de sesión: no usan el JWT, las valida Neon Auth con su cookie (tabla de la sección 5.6).
  'POST /v1/auth/sign-in/email', // login: crea la sesión y devuelve la cookie. Con rate limit
  'POST /v1/auth/sign-up/email', // registro: 404 salvo AUTH_ALLOW_SIGN_UP=true (en un backoffice, las cuentas las crea un admin). Con rate limit
  'POST /v1/auth/sign-out', // logout: revoca la sesión de la cookie, aunque el JWT ya haya vencido
  'GET /v1/auth/session', // sesión actual según la cookie
  'GET /v1/auth/token', // canjea la cookie por el JWT corto: es como se consigue el JWT
  'POST /v1/auth/password/forgot', // recuperar la contraseña: quien la olvidó no tiene sesión. Con rate limit
  'POST /v1/auth/password/reset', // ídem, con el token del mail. Con rate limit

  // Contrato de la API (guidelines, sección 12): describe las rutas, no expone datos.
  'GET /v1/openapi.json',
  'GET /v1/docs', // referencia navegable del contrato; en prod responde 404 (app.ts)
] as const satisfies readonly PublicRoute[]

// Lo único que puede usar una cuenta que tiene que cambiar la contraseña (guidelines, sección 5.7): el admin por
// defecto y toda cuenta creada con una contraseña inicial. En el resto de las rutas con sesión, `passwordChangeGuard`
// responde 403 `password_change_required` hasta que la cambie. Método + path exactos, como PUBLIC_ROUTES.
export const PASSWORD_CHANGE_ROUTES = [
  'GET /v1/auth/me', // el frontend ve `mustChangePassword` y lleva a la pantalla de cambio
  'POST /v1/auth/password/change', // el cambio, que apaga la marca
  'POST /v1/auth/sign-out', // salir sin cambiarla (ya es pública: va para que la lista diga todo lo permitido)
] as const satisfies readonly ExactRoute[]
