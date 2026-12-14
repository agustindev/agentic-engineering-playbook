# Costos: guía para calcular cuánto sale un proyecto

> Guía para estimar el costo mensual de un proyecto hecho con este playbook, según su arquitectura y su cantidad de usuarios. La lógica es **arrancar en cero** y escalar **pagando por uso**, no por planes fijos: siempre se parte de la opción más barata y se sube solo cuando un límite real lo pide.
>
> Precios tomados de las páginas oficiales de cada proveedor el **12/12/2026**, en USD. Cambian seguido: revisalos al armar el presupuesto. Los totales son estimaciones con los supuestos de abajo, no presupuestos cerrados.

![Costo mensual por cantidad de usuarios](../assets/costos-por-volumen.svg)

**En corto:** el arranque y dev cuestan **0** en infraestructura, sin dominio (todo corre en `*.workers.dev`) y con los planes gratis de GitHub, Cloudflare, Neon, Linear y Sentry. Lo que sí se paga desde el día uno es **el agente**.

## 0. El costo principal: el agente (Claude Code)

Con este playbook trabaja un equipo de agentes, y el agente es Claude Code. Al arrancar, es el **único costo fijo** y casi siempre el más alto, por encima de toda la infraestructura hasta varios miles de usuarios.

| Cómo se paga | Orden de magnitud | Para quién |
|---|---|---|
| **Plan Pro de Claude** | del orden de 20 USD/mes **(verificar precio actual en claude.com/pricing)** | Probar el playbook y proyectos chicos, con sesiones cortas. Los límites de uso se sienten en el nivel Máximo. |
| **Plan Max de Claude** | del orden de 100 a 200 USD/mes, según el nivel **(verificar precio actual en claude.com/pricing)** | Trabajo diario con varios roles y el nivel Máximo para definir y revisar. |
| **Créditos de API** | por token: depende del modelo y del uso **(verificar precio actual en claude.com/pricing)** | Equipos que quieren pagar exactamente lo que usan o poner topes por clave. |

Los límites de uso de cada plan cambian con el tiempo: revisalos antes de elegir.

**Cómo bajarlo**
- **Nivel de modelo por rol y fase** (guidelines, sección 17): el nivel Máximo solo para entender un pedido grande, arquitectura, seguridad y bugs difíciles; el resto en Estándar o Liviano. El nivel Máximo consume los límites del plan mucho más rápido.
- **Piezas chicas:** el que planifica corta el trabajo en tareas acotadas, con contexto y archivos, para que las implemente un modelo liviano. Se escala solo si falla dos veces o aparece ambigüedad.
- **Probar con el modo rápido** antes del arranque completo: despliega el starter en `workers.dev` sin Linear, Sentry, Neon ni dominio, y muestra cómo trabaja el agente con poco consumo.
- **Contexto corto:** una sesión por issue, y el estado del arranque en `SETUP_STATUS.md` en lugar de en la conversación.

Esto es el costo de **construir** el producto. La IA que usa el producto mismo (por ejemplo, un chat para sus usuarios) es aparte: sección 10.

## 1. Fases: dev cuesta 0, prod suma de a poco

| Fase | Qué se suma | Costo fijo |
|---|---|---|
| **Dev** (incluye staging y previews) | Nada: subdominio gratis `*.workers.dev`, Neon Free, y Sentry, Linear y GitHub en sus planes gratis | **0, siempre.** Sin backups ni planes pagos. |
| **Prod fase 1:** salir a producción | Dominio propio | Unos 10 USD por año en Cloudflare Registrar (a precio de costo, según la extensión **(verificar)**), alrededor de 1 USD por mes |
| **Prod fase 2:** el producto ya creció | Backups diarios de la base (Workers Paid, sección 6) | 5 USD por mes |

Lo demás no es fijo: es uso, y aparece solo cuando un límite real se pasa (secciones 3 y 4). Workers Paid es por cuenta, así que dev no suma nada aunque prod lo tenga. Si prod pasa a Neon Launch, dev queda en una organización de Neon aparte, en Free, para seguir en 0 **(verificar)**.

## 2. Qué cobra cada servicio (arquitectura base)

| Servicio | Gratis | Pago, por uso |
|---|---|---|
| **Cloudflare Workers** | 100.000 requests/día, 10 ms de CPU por request | **Workers Paid: mínimo 5 USD/mes por cuenta**, con 10 M requests y 30 M ms de CPU incluidos; después 0,30 por millón de requests y 0,02 por millón de ms de CPU. Sin cargo por egress. |
| **Workers con archivos estáticos** (frontends) | Requests a archivos estáticos sin límite; builds de Workers Builds con cupo mensual **(verificar)** | Si el Worker corre código (`main`), esos requests se cobran como Workers. |
| **Queues** | 10.000 operaciones/día | 1 M operaciones/mes incluidas en Workers Paid; después 0,40 por millón (un mensaje son unas 3 operaciones). |
| **Cron Triggers** | Sin costo propio | Cada ejecución cuenta como request de Worker. |
| **R2** | 10 GB, 1 M operaciones clase A y 10 M clase B por mes; egress gratis | 0,0185 por GB-mes (las cuentas existentes siguen en 0,015 hasta el 15/03/2027); 4,50 por millón de clase A y 0,36 por millón de clase B. |
| **Hyperdrive** | 100.000 queries/día | Sin límite con Workers Paid, sin costo extra. |
| **Workers Logs** | 0,5 GB/día, 7 días de retención | 50 GB/mes incluidos en Workers Paid; después 0,25 por GB. |
| **Seguridad perimetral** | DDoS sin límite, 5 reglas de WAF, reglas administradas gratuitas, 1 regla de rate limiting, Bot Fight Mode, Turnstile | Lo avanzado (WAF completo, bots avanzado, más reglas) viene con planes de zona pagos: opcional. |
| **Neon (Postgres + Auth)** | 100 CU-hora y 1 GB por proyecto; escala a cero; Auth hasta 60.000 MAU | Sin mínimo mensual. Launch: 0,106 por CU-hora; Scale: 0,222 por CU-hora; almacenamiento 0,35 por GB-mes. Auth sin cargo aparte (hasta 1 M MAU). |

**Proveedores opcionales** ([`PROVEEDORES.md`](PROVEEDORES.md)), fuera de los totales: Resend gratis hasta 3.000 mails/mes (100/día), Pro 20/mes por 50.000; FCM sin costo; APNs requiere Apple Developer, 99 por año.

## 3. Cuándo se empieza a pagar (triggers, en orden)

1. **Dominio propio (prod fase 1):** unos 10 USD/año, al salir a producción. Antes se usan los subdominios gratis.
2. **Backups diarios (prod fase 2, 5 USD/mes):** comprimir y cifrar la copia pasa los 10 ms de CPU del plan gratis, así que el Worker de backup necesita Workers Paid. Se activa cuando el producto ya creció, no en el arranque ni en dev (sección 6).
3. **Neon por uso:** al pasar 1 GB de base o 100 CU-hora en el mes. Pasa a Launch, sin mínimo: se paga solo lo usado.
4. **Workers Paid (5 USD/mes):** al pasar 100.000 requests por día, al necesitar más de 10 ms de CPU por request, para no depender de los cupos diarios de Queues, Hyperdrive y Logs en producción, o para los backups diarios.
5. **R2:** al pasar 10 GB guardados; después por GB-mes, sin costo por descarga.
6. **Excedentes de Workers, Queues y Logs:** al pasar lo incluido en Workers Paid.
7. **Neon Scale:** cuando la base necesita más cómputo o funciones de producción grande.

### 3.1 Cuándo pasar a pago, servicio por servicio

| Servicio | El plan gratis alcanza mientras… | Pasá a pago cuando… | A qué plan |
|---|---|---|---|
| **Claude Code** | — (no tiene plan gratis) | Desde el día uno. Subí de Pro a Max cuando los límites de uso te frenan seguido. | Pro, Max o créditos de API (sección 0) |
| **Dominio** | Usás `*.workers.dev` en dev y en prod | Salís a producción con marca propia | Cloudflare Registrar, unos 10 USD/año según la extensión **(verificar)** |
| **Cloudflare Workers** | Menos de 100.000 requests/día, hasta 10 ms de CPU por request, dentro de los cupos diarios de Queues (10.000 operaciones), Hyperdrive (100.000 queries) y Logs (0,5 GB) | Pasás el límite diario de requests, necesitás más CPU por request, no querés depender de los cupos diarios en prod, o activás los backups diarios | Workers Paid, 5 USD/mes por cuenta. Límites de Cron Triggers por plan **(verificar)** |
| **R2** | Menos de 10 GB guardados y dentro de las operaciones incluidas | Pasás los 10 GB | Por uso: 0,0185 por GB-mes |
| **Neon** | La base entra en 1 GB y usa menos de 100 CU-hora por mes, por proyecto | Pasás el storage o las horas de cómputo del plan gratis, o necesitás más de 6 horas de restauración | Launch, por uso y sin mínimo (sección 5) |
| **Sentry** | Una sola persona mira los errores y hay menos de 5.000 errores por mes | Sumás otro usuario o pasás la cuota de errores | Team: 26/mes (anual) o 29/mes (mensual) |
| **Linear** | Menos de 250 issues (si los archivados cuentan **(verificar)**). Los miembros no tienen límite en Free | Te acercás a los 250 issues | Basic: 10 por usuario/mes; Business: 16 (pago anual) |
| **GitHub** | Repo público, o repo privado sin reglas de rama que bloqueen, y menos de unos 2.000 minutos de Actions por mes | Querés reglas de rama que bloqueen en un repo privado, sumás gente, o pasás los minutos de Actions | GitHub Team, precio por usuario **(verificar)**; Actions a 0,006 por minuto |

## 4. Costo por cantidad de usuarios

Supuestos por usuario activo en el mes (ajustalos a tu producto): unas 20 llamadas a la API por día (unas 600 al mes) con 5 ms de CPU promedio, 2 MB de datos en la base, 10 MB de archivos en R2 y algo de trabajo en colas. Se parte siempre de lo más barato: Neon con 0,25 CU y escala a cero mientras alcance. Sin IA y sin herramientas de gestión (sección 8). Es el costo de prod; dev sigue en 0. La última columna es prod fase 2, con backups diarios (sección 6): 5 USD de Workers Paid mientras no lo pida el uso, y después casi nada hasta bases grandes.

| Usuarios activos | Cloudflare | Neon | Total aprox. (USD/mes) | Prod fase 2, con backups diarios |
|---:|---:|---:|---:|---:|
| 10 | 0 | 0 | **0** | 5 |
| 50 | 0 | 0 | **0** | 5 |
| 100 | 0 | 0 | **0** | 5 |
| 500 | 0 | 0 | **0** | 5 |
| 1.000 | 0 | 5 a 10 | **5 a 10** | 10 a 15 |
| 5.000 | 5 a 6 | 15 a 25 | **20 a 30** | 21 a 31 |
| 10.000 | ~7 | 25 a 45 | **35 a 50** | 36 a 51 |
| 100.000 | ~50 | 225 a 395 | **275 a 445** | 280 a 450 |
| 1.000.000 | ~630 | 1.370 a 2.040 | **2.000 a 2.700** (proyección, la menos firme: ver 4.1) | 2.300 a 3.000 |

Hasta unos 500 usuarios todo entra en los planes gratis, más el dominio de la fase 1. En 1.000 aparece Neon por la base de más de 1 GB; en 5.000 se activa Workers Paid. Desde 100.000 la base pasa a 2 CU todo el día (Launch o Scale), y en 1 millón el costo lo arman la base (unos 8 CU y 2 TB), R2 (unos 10 TB) y los logs.

### 4.1 Cómo se calculan 100.000 y 1 millón

Con los supuestos de arriba y los precios de la sección 2, más tres supuestos que pesan solo a esta escala: 5 subidas y 50 lecturas de archivos por usuario por mes, 1 mensaje de cola por usuario por día y 1 KB de log por request. Cada línea es la cuenta, así se rehace con los números de tu producto.

| Concepto | Cuenta | 100.000 usuarios | 1 millón |
|---|---|---:|---:|
| Workers Paid (base) | fijo | 5 | 5 |
| Requests | 600 por usuario: (requests − 10 M) × 0,30 por millón | 60 M → 15 | 600 M → 177 |
| CPU | 5 ms por request: (ms − 30 M) × 0,02 por millón | 300 M ms → 5 | 3.000 M ms → 59 |
| R2, almacenamiento | 10 MB por usuario: (GB − 10) × 0,0185 | 1 TB → 18 | 10 TB → 185 |
| R2, operaciones | 5 subidas y 50 lecturas por usuario por mes, después del cupo gratis | 0 | ~32 |
| Workers Logs | 1 KB por request: (GB − 50) × 0,25 | 60 GB → 3 | 600 GB → 138 |
| Queues | 1 mensaje por usuario por día, 3 operaciones cada uno: (ops − 1 M) × 0,40 por millón | 9 M → 3 | 90 M → 36 |
| **Cloudflare** | | **~50** | **~630** |
| Neon, almacenamiento | 2 MB por usuario × 0,35 por GB-mes | 200 GB → 70 | 2 TB → 700 |
| Neon, historial de restauración | 2 % de cambios por día, 7 días × 0,20 por GB-mes | ~6 | ~56 |
| Neon, cómputo | 2 CU (100.000) u 8 CU (1 millón) todo el día, 720 h × 0,106 (Launch) a 0,222 (Scale) | 150 a 320 | 610 a 1.280 |
| **Neon** | | **225 a 395** | **1.370 a 2.040** |
| **Total** | | **275 a 445** | **2.000 a 2.700** |

**Por qué la fila de 1 millón es la menos firme:** casi todo depende de supuestos que a esa escala pesan mucho. Los logs, guardando solo el 10 % (sampling), bajan de 138 a 0. Las CU reales pueden quedar entre 4 y 12 según las consultas. Los archivos por usuario pueden ser 1 MB o 100 MB. Medí los tuyos en prod antes de proyectar.

## 5. Neon según las horas de uso intenso por día

Neon cobra por CU-hora: cuánto cómputo está prendido y cuánto tiempo. Con escala a cero, la base se apaga sola sin tráfico. Cálculo con 30 días y 0,106 USD por CU-hora (Launch). Las 100 CU-hora gratis valen mientras la base entra en el plan Free (hasta 1 GB); en Launch se paga cada CU-hora, sin mínimo.

| Horas de uso por día | Con 1 CU | Con 0,25 CU |
|---:|---:|---:|
| 2 h | 0 (60 CU-hora, entra en el gratis) | 0 |
| 4 h | ~13 | 0 |
| 8 h | ~25 | 0 |
| 12 h | ~38 | 0 (90 CU-hora) |
| 24 h | ~76 | ~19 |

Con 0,25 CU, las 100 CU-hora gratis rinden 400 horas reales: hasta unas 12 horas por día sin pagar mientras la base esté en el plan Free. **Se arranca siempre con 0,25 CU y escala a cero**, y se sube solo cuando las consultas se ponen lentas.

## 6. Backups de la base

El backup del framework es un **Cron que dispara el Worker de backup**, la pareja del health check. Se activa en **prod fase 2**, cuando el producto ya creció; dev no tiene backup y sigue en 0. Una vez activo, cada noche copia la base, comprimida y cifrada, a un bucket R2 privado, con retención. El historial de Neon queda solo como complemento, porque en el plan gratis cubre 6 horas.

**Los backups diarios cuestan unos 5 USD por mes:** comprimir y cifrar pasa los 10 ms de CPU del plan gratis de Workers, así que el Worker de backup necesita Workers Paid (hasta 5 minutos de CPU por invocación). A partir de unos 5.000 usuarios Workers Paid ya está en el costo base y el backup suma casi nada.

| Capa | Para qué | Free | Launch | Scale | Precio |
|---|---|---|---|---|---|
| **Worker de backup → R2** (la principal) | Copia fuera de Neon, con retención de meses | sí | sí | sí | Workers Paid (5 USD) + R2 + egress de Neon |
| Restauración instantánea de Neon | Deshacer un error reciente, volviendo a un momento exacto | 6 horas (hasta 1 GB de historial) | hasta 7 días | hasta 30 días | 0,20 USD por GB-mes de historial; gratis en Free |
| Snapshots de Neon (opcional) | Fotos de la base, manuales o programadas | 1 manual | 100 manuales + programadas | 100 manuales + programadas | 0,09 USD por GB-mes |

Precios, ventanas y límites leídos en las páginas oficiales de Neon el 12/12/2026. El historial cuesta según cuánto se escribe, no según el tamaño: una base de 200 GB que cambia un 2 % por día junta unos 28 GB en 7 días, unos 6 USD por mes. Cómo se mide el tamaño de un snapshot **(verificar)**.

**Cómo funciona el Worker de backup** (guidelines, sección 3.8):
1. El Cron crea una rama de Neon del momento, para que todas las tablas salgan del mismo instante, y encola un mensaje por tabla.
2. El consumidor de la cola lee cada tabla en bloques desde esa rama, la comprime, la cifra y la sube a `<app>-backups`. El esquema no se copia: sale de las migraciones del repo.
3. Al terminar borra la rama y deja un manifiesto (tablas, filas, tamaño). Si algo falla, el error va a Sentry.
4. Copia **completa** cada semana o cada mes, e **incremental** cada noche (las filas con `updated_at` posterior a la última copia; las bajas se ven con borrado lógico).
5. Las reglas de ciclo de vida de R2 borran lo viejo por prefijo: `incremental/` a los 7 días, `semanal/` a las 4 semanas, `mensual/` a los 3 meses.

**En bases grandes, lo que más cuesta es el egress de Neon.** Cada copia sale de Neon por red pública: Free incluye 5 GB por mes y al pasarlos suspende la base; Launch y Scale incluyen 500 GB y después cobran 0,09 USD por GB. Por eso la copia completa es mensual en Free y en bases grandes.

Costo del backup en prod fase 2, con esos supuestos (la copia comprimida ocupa un tercio de la base y cambia un 2 % por día; medí los tuyos). El backup en sí (R2 y egress de Neon) crece con la base. Workers Paid se cuenta acá solo mientras el uso no lo pide: desde unos 5.000 usuarios ya se paga por los requests (sección 4) y el backup no le suma nada.

| Usuarios | Base | Copia completa | R2 + egress de Neon | Workers Paid | Lo que suma el backup (USD por mes) |
|---|---|---|---|---|---|
| hasta 500 | hasta 1 GB | mensual (Neon Free) | 0 | 5, solo por el backup | 5 |
| 1.000 | 2 GB | semanal | ~0,1 | 5, solo por el backup | ~5,1 |
| 5.000 | 10 GB | semanal | ~0,5 | ya incluido (lo pide el uso) | ~0,5 |
| 10.000 | 20 GB | semanal | ~1 | ya incluido | ~1 |
| 100.000 | 200 GB | mensual | ~5 | ya incluido | ~5 |
| 1.000.000 | 2 TB | mensual | ~285 (unos 245 de egress de Neon y 40 de R2) | ya incluido | ~285 |

El egress de Neon se cuenta sin comprimir: el Worker lee las filas de Neon y comprime después, así que de Neon sale la base entera (2 TB de la copia mensual más 1,2 TB de incrementales: (3.200 − 500) × 0,09 ≈ 245). La compresión ahorra en R2, no en egress.

Ya está sumado en la última columna de la sección 4. La CPU extra del Worker, las operaciones de cola y las CU-hora de la rama mientras se exporta suman centavos hasta bases grandes. Si la base crece mucho o hace falta un `pg_dump` completo, la alternativa es un workflow programado de GitHub Actions que corre `pg_dump` y sube al mismo bucket (es el camino que documenta Neon).

**Probar la restauración (una vez por mes, y siempre antes de una migración riesgosa):**
1. Crear una rama o base vacía en Neon y aplicar las migraciones del repo.
2. Cargar la última copia completa y después los incrementales, en orden, con el script de restauración.
3. Comparar la cantidad de filas con el manifiesto y correr los tests `@smoke` contra esa base.
4. Probar también volver a un momento de la ventana de Neon en otra rama.
5. Borrar las ramas y anotar en el issue semanal de ajustes rápidos la fecha, cuánto tardó y el resultado.

Un backup que nunca se restauró no cuenta como backup.

## 7. Cómo calcular el costo de tu proyecto

1. Estimá los **usuarios activos por mes** en cada etapa (lanzamiento, 6 meses, 1 año).
2. Estimá por usuario: llamadas a la API por día, CPU por llamada, MB en la base, MB en archivos y mensajes de cola.
3. Multiplicá y compará con los gratis de la sección 2: si todo entra, el costo es 0.
4. Para lo que se pasa, aplicá el precio por uso:
   - Workers: 5 + (requests del mes − 10 M) × 0,30 por millón + (ms de CPU − 30 M) × 0,02 por millón.
   - Neon: CU × horas por día × 30 × precio por CU-hora + GB × 0,35.
   - R2: (GB − 10) × 0,0185 + operaciones fuera de lo incluido.
   - Queues: (operaciones − 1 M) × 0,40 por millón.
   - Backups diarios: 5 de Workers Paid si todavía no lo tenías + GB guardados en R2 × 0,0185 + (GB exportados por mes − 500) × 0,09 de egress de Neon (sección 6).
5. Sumá aparte la IA (sección 10) y, si aplica, la gestión (sección 8) y los proveedores opcionales.
6. Dejá el cálculo y los supuestos en `playbook/architecture/README.md` del proyecto, y revisalo cuando cambie la etapa.

## 8. Gestión y actividad ultra alta (lo menos prioritario)

Linear, Sentry y GitHub Actions quedan **fuera del costo base**: son herramientas de gestión que solo empiezan a cobrar con mucha actividad, quizás recién entre 10.000 y 100.000 usuarios.

| Herramienta | Gratis | Cuándo paga |
|---|---|---|
| **Linear** | Miembros sin límite, 2 teams, 250 issues | Basic: 10 por usuario/mes; Business: 16 (pago anual). Con archivado automático los issues abiertos no llegan al límite **(verificar)**, y cada proyecto usa su propio workspace. |
| **Sentry** | 1 usuario, 5.000 errores/mes | Team: 26/mes (anual) o 29/mes (mensual), 50.000 errores; excedente desde 0,000363 por error. |
| **GitHub Actions** | Unos 2.000 minutos/mes en repos privados | 0,006 por minuto (Linux, 2 núcleos). Repos públicos gratis. |

## 9. Estrategias para no gastar de más

- **Arrancar por lo más barato:** plan gratis en todo, Neon con 0,25 CU y escala a cero, subdominios gratis hasta tener dominio.
- **Staging gratis:** una base de Neon aparte en el plan Free, previews de Cloudflare por rama.
- **Pagar Workers Paid recién cuando haga falta**, por requests, CPU, cupos diarios en producción o backups diarios.
- **Base chica:** borrar o archivar lo que no se usa, guardar archivos en R2 y no en la base, y revisar índices antes de subir CU.
- **Archivos viejos a R2 Infrequent Access** y descarga sin costo por estar en R2.
- **Trabajo pesado por colas**, sin reintentos infinitos y con dead letter queue.
- **Logs con medida:** nada de logs de debug en producción.
- **CI liviana:** correr solo lo que cambió (Turborepo) para no gastar minutos.
- **Linear y Sentry:** archivado automático en Linear, un workspace por proyecto, y en Sentry agrupar y filtrar errores repetidos.
- **IA con topes desde el día uno** (sección 10).

## 10. Costo de IA (aparte)

La IA se cobra **por token** (o por minuto de audio) y puede ser **el costo más alto de todos**, mucho más que la infraestructura. Por eso no entra en el gráfico ni en los totales: se presupuesta por proyecto, con los usuarios, las llamadas por usuario y los tokens por llamada.

| Proveedor | Modelo de referencia | Entrada / salida por millón de tokens |
|---|---|---|
| OpenRouter | Llama 3.1 8B Instruct (barato) | 0,02 / 0,04 (varía según el proveedor que lo sirve) |
| OpenRouter | Gemini 3.8 Flash (medio) | 1,50 / 7,50 de lista (había una promo al 50%) |
| OpenRouter | Modelos de gama alta | del orden de 2 a 4 / 10 a 20 |
| Cloudflare Workers AI | Llama 3.1 8B / Llama 3.3 70B | 0,045 / 0,384 y 0,293 / 2,253. Gratis 10.000 *neurons* por día; después 0,011 por cada 1.000. |
| Groq (transcripción) | Whisper large v3 turbo / large v3 | 0,04 y 0,111 por hora de audio |
| Workers AI (transcripción) | Whisper | unos 0,03 por hora de audio |

OpenRouter suma una comisión de 5,5% al comprar créditos con tarjeta.

**Cómo ponerle límites al gasto**
- **Topes en el proveedor:** créditos prepagos y límites por clave en OpenRouter; nada de recarga automática sin tope.
- **AI Gateway:** caché de respuestas y rate limiting por gateway (gratis). Sus límites de gasto propios figuran como discontinuados, así que el tope se pone en el proveedor.
- **Límites por usuario y por workspace** en la API (guidelines, sección 13.2): cuota diaria de llamadas o de tokens, y modelos baratos por defecto.
- **Colas e idempotencia:** lo que no es en vivo va por cola y no se paga dos veces el mismo pedido (sección 13.1).
