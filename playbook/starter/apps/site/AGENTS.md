# apps/site: AGENTS.md

Web institucional: HTML estático construido con Vite y servido por un Worker de archivos estáticos (`starter-site`).

- Es una página genérica de ejemplo: se reemplaza por la del producto (con el framework que defina la arquitectura).
- `404.html` es la página que sirve el Worker para lo que no existe (`not_found_handling: "404-page"`).
- Headers de seguridad en `public/_headers`. El link al backoffice sale de `vite.config.js` según el entorno.

Comandos: `npm run dev:site` (raíz), `npm run build -w @starter/site`.
