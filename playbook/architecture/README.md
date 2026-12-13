# Arquitectura del producto: `<producto>`

> Plantilla. La completa el Arquitecto al arrancar el proyecto (paso 2, arquitectura, de `playbook/setup/PRIMEROS_PASOS.md`, a partir del relevamiento aprobado y de las propuestas de [`PLANTILLAS.md`](PLANTILLAS.md)) y la mantiene al día. Describe **este** producto; cómo se construye en general está en `playbook/guidelines/`. Si algo de acá contradice las guidelines, hace falta un ADR que lo justifique.
> Se completa con lo estable. Lo que se construye en cada feature va en los specs de Linear; las decisiones, en `playbook/adr/`.

- Última actualización: AAAA-MM-DD
- ADRs relacionados: `playbook/adr/0001-stack-inicial.md`, …

## 1. Resumen
Qué es el producto en dos o tres frases y para quién es.

## 2. Repositorios
- Monorepo o repos separados (guidelines, sección 1.3), y por qué.
- Lista de repos: `<org>/<repo>`.

## 3. Componentes
| Componente | Tipo | Qué hace | Carpeta |
|---|---|---|---|
| `site` | Web institucional (Worker de estáticos) | … | `apps/site` |
| `backoffice` | Web de gestión (Worker de estáticos) | … | `apps/backoffice` |
| `api` | Worker HTTP (Hono), un router por recurso | … | `apps/api` |
| `crons`, `consumers`, … | Workers de la API | … | `apps/api/src/workers/<worker>` |
| `db` | Paquete de la base (no se despliega): cliente, esquema, migraciones, seeds, config de Drizzle y de Neon | … | `packages/db` |
| Neon Auth | Servicio de Neon | … | — |

## 4. Diagrama
Un diagrama de componentes y de cómo se comunican (Mermaid o imagen en `playbook/architecture/`). Se parte del diagrama Mermaid de infraestructura del README del playbook (sección “La infraestructura”) y se dejan solo las piezas que lleva el producto.

### 4.1 Plataformas y frontend
- Framework del frontend web (React o Vue) y por qué: qué módulos o casos de uso del funcional lo decidieron (`PLANTILLAS.md`, sección 6).
- Si hay, app móvil o de escritorio con la tecnología elegida (`PLANTILLAS.md`, sección 7) y su ADR.

## 5. Datos
- Base: Neon, con los esquemas principales y qué guarda cada uno. Todo vive en `packages/db` con la estructura estándar (guidelines, sección 14.8); si este producto se aparta, va un ADR.
- Tablas con datos de usuario y su política de RLS (guidelines, sección 7).
- Archivos en R2: qué buckets y para qué. En la base va solo la ruta del archivo y sus metadatos, nunca el archivo (ver `PLANTILLAS.md`, “archivos en R2, datos en Neon”).

## 6. Autenticación y permisos
Proveedor elegido (guidelines, sección 5), roles y qué puede hacer cada uno.

## 7. Integraciones externas
Proveedores opcionales elegidos de [`PROVEEDORES.md`](PROVEEDORES.md) y cualquier otro servicio.

| Servicio | Para qué | Cómo se conecta | Secretos que usa (solo el nombre) |
|---|---|---|---|

## 8. Asincronía
Colas, crons y webhooks: qué hace cada uno y qué pasa si falla.

## 9. IA (si aplica)
Proveedor, modelos, cuotas y presupuesto (guidelines, sección 13).

## 10. Entornos
Dominios de dev y prod, y lo que difiere entre entornos.

## 11. Riesgos y deuda conocida
Lo que se sabe que hay que mejorar, con su issue de Linear.
