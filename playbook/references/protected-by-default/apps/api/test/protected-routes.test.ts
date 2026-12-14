// Implementación de referencia del test del patrón 5.6 (Vitest con @cloudflare/vitest-pool-workers).
import { env } from "cloudflare:test";
import app from "../src/index";
import { PUBLIC_ROUTES } from "../src/public-routes";

const publicas = new Set<string>(PUBLIC_ROUTES);
const rutas = [...new Set(app.routes
  .filter((r) => r.method !== "ALL" && r.path.startsWith("/v1/"))
  .map((r) => `${r.method} ${r.path}`))];

it.each(rutas.filter((r) => !publicas.has(r)))("%s exige sesión", async (ruta) => {
  const [method, path] = ruta.split(" ");
  const res = await app.request(path.replace(/:\w+/g, "00000000-0000-7000-8000-000000000000"), { method }, env);
  expect(res.status).toBe(401);
});

it("toda ruta pública existe", () => {
  for (const r of PUBLIC_ROUTES) expect(rutas).toContain(r);
});
