# Costos: guía para calcular cuánto sale un proyecto

> Guía para estimar el costo mensual de un proyecto hecho con este playbook, según su arquitectura y su cantidad de usuarios. La lógica es **arrancar en cero** y escalar **pagando por uso**, no por planes fijos: siempre se parte de la opción más barata y se sube solo cuando un límite real lo pide.
>
> Precios tomados de las páginas oficiales de cada proveedor el **12/12/2026**, en USD. Cambian seguido: revisalos al armar el presupuesto. Los totales son estimaciones con los supuestos de abajo, no presupuestos cerrados.

![Costo mensual por cantidad de usuarios](../assets/costos-por-volumen.svg)

## 1. Desarrollo y staging: 0 USD

- Subdominios gratis de Cloudflare (`*.workers.dev` y `*.pages.dev`) y un preview por cada rama.
- Neon Free permite varios proyectos: staging va como una base aparte, también gratis.
- Sentry, Linear y GitHub arrancan en sus planes gratis.
- **El primer gasto suele ser el dominio propio:** unos 10 USD por año en Cloudflare Registrar (a precio de costo, según la extensión **(verificar)**), o sea, alrededor de 1 USD por mes.

## 2. Qué cobra cada servicio (arquitectura base)

| Servicio | Gratis | Pago, por uso |
|---|---|---|
| **Cloudflare Workers** | 100.000 requests/día, 10 ms de CPU por request | **Workers Paid: mínimo 5 USD/mes por cuenta**, con 10 M requests y 30 M ms de CPU incluidos; después 0,30 por millón de requests y 0,02 por millón de ms de CPU. Sin cargo por egress. |
| **Cloudflare Pages** | Requests a archivos estáticos sin límite; 500 builds/mes | Las Functions se cobran como Workers. |
| **Queues** | 10.000 operaciones/día | 1 M operaciones/mes incluidas en Workers Paid; después 0,40 por millón (un mensaje son unas 3 operaciones). |
| **Cron Triggers** | Sin costo propio | Cada ejecución cuenta como request de Worker. |
| **R2** | 10 GB, 1 M operaciones clase A y 10 M clase B por mes; egress gratis | 0,0185 por GB-mes (las cuentas existentes siguen en 0,015 hasta el 15/03/2027); 4,50 por millón de clase A y 0,36 por millón de clase B. |
| **Hyperdrive** | 100.000 queries/día | Sin límite con Workers Paid, sin costo extra. |
| **Workers Logs** | 0,5 GB/día, 7 días de retención | 50 GB/mes incluidos en Workers Paid; después 0,25 por GB. |
| **Seguridad perimetral** | DDoS sin límite, 5 reglas de WAF, reglas administradas gratuitas, 1 regla de rate limiting, Bot Fight Mode, Turnstile, Access hasta 50 usuarios | Lo avanzado (WAF completo, bots avanzado, más reglas) viene con planes de zona pagos: opcional. Access: 7 por usuario/mes después de 50. |
| **Neon (Postgres + Auth)** | 100 CU-hora y 1 GB por proyecto; escala a cero; Auth hasta 60.000 MAU | Sin mínimo mensual. Launch: 0,106 por CU-hora; Scale: 0,222 por CU-hora; almacenamiento 0,35 por GB-mes. Auth sin cargo aparte (hasta 1 M MAU). |

**Proveedores opcionales** ([`PROVEEDORES.md`](PROVEEDORES.md)), fuera de los totales: Resend gratis hasta 3.000 mails/mes (100/día), Pro 20/mes por 50.000; FCM sin costo; APNs requiere Apple Developer, 99 por año.

## 3. Cuándo se empieza a pagar (triggers, en orden)

1. **Dominio propio:** unos 10 USD/año. Es opcional mientras se usan los subdominios gratis.
2. **Neon por uso:** al pasar 1 GB de base o 100 CU-hora en el mes. Pasa a Launch, sin mínimo: se paga solo lo usado.
3. **Workers Paid (5 USD/mes):** al pasar 100.000 requests por día, al necesitar más de 10 ms de CPU por request, o para no depender de los cupos diarios de Queues, Hyperdrive y Logs en producción.
4. **R2:** al pasar 10 GB guardados; después por GB-mes, sin costo por descarga.
5. **Excedentes de Workers, Queues y Logs:** al pasar lo incluido en Workers Paid.
6. **Neon Scale:** cuando la base necesita más cómputo o funciones de producción grande.

## 4. Costo por cantidad de usuarios

Supuestos por usuario activo en el mes (ajustalos a tu producto): unas 20 llamadas a la API por día (unas 600 al mes) con 5 ms de CPU promedio, 2 MB de datos en la base, 10 MB de archivos en R2 y algo de trabajo en colas. Se parte siempre de lo más barato: Neon con 0,25 CU y escala a cero mientras alcance. Sin IA y sin herramientas de gestión (sección 7).

| Usuarios activos | Cloudflare | Neon | Total aprox. (USD/mes) |
|---:|---:|---:|---:|
| 10 | 0 | 0 | **0** |
| 50 | 0 | 0 | **0** |
| 100 | 0 | 0 | **0** |
| 500 | 0 | 0 | **0** |
| 1.000 | 0 | 5 a 10 | **5 a 10** |
| 5.000 | 5 a 6 | 15 a 25 | **20 a 30** |
| 10.000 | ~7 | 25 a 45 | **35 a 50** |
| 100.000 | ~80 | 225 a 395 | **300 a 470** |
| 1.000.000 | ~1.100 | 1.300 a 2.000 | **2.400 a 3.100** (proyección, la menos firme) |

Hasta unos 500 usuarios todo entra en los planes gratis. En 1.000 aparece Neon por la base de más de 1 GB; en 5.000 se activa Workers Paid. Desde 100.000 la base pasa a 2 CU todo el día (Launch o Scale), y en 1 millón el costo lo arman la base (unos 8 CU y 2 TB), R2 (unos 10 TB) y los logs.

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

## 6. Cómo calcular el costo de tu proyecto

1. Estimá los **usuarios activos por mes** en cada etapa (lanzamiento, 6 meses, 1 año).
2. Estimá por usuario: llamadas a la API por día, CPU por llamada, MB en la base, MB en archivos y mensajes de cola.
3. Multiplicá y compará con los gratis de la sección 2: si todo entra, el costo es 0.
4. Para lo que se pasa, aplicá el precio por uso:
   - Workers: 5 + (requests del mes − 10 M) × 0,30 por millón + (ms de CPU − 30 M) × 0,02 por millón.
   - Neon: CU × horas por día × 30 × precio por CU-hora + GB × 0,35.
   - R2: (GB − 10) × 0,0185 + operaciones fuera de lo incluido.
   - Queues: (operaciones − 1 M) × 0,40 por millón.
5. Sumá aparte la IA (sección 9) y, si aplica, la gestión (sección 7) y los proveedores opcionales.
6. Dejá el cálculo y los supuestos en `docs/architecture/README.md` del proyecto, y revisalo cuando cambie la etapa.

## 7. Gestión y actividad ultra alta (lo menos prioritario)

Linear, Sentry y GitHub Actions quedan **fuera del costo base**: son herramientas de gestión que solo empiezan a cobrar con mucha actividad, quizás recién entre 10.000 y 100.000 usuarios.

| Herramienta | Gratis | Cuándo paga |
|---|---|---|
| **Linear** | Miembros sin límite, 2 teams, 250 issues | Basic: 10 por usuario/mes; Business: 16 (pago anual). Con archivado automático los issues abiertos no llegan al límite **(verificar)**, y cada proyecto usa su propio workspace. |
| **Sentry** | 1 usuario, 5.000 errores/mes | Team: 26/mes (anual) o 29/mes (mensual), 50.000 errores; excedente desde 0,000363 por error. |
| **GitHub Actions** | Unos 2.000 minutos/mes en repos privados | 0,006 por minuto (Linux, 2 núcleos). Repos públicos gratis. |

## 8. Estrategias para no gastar de más

- **Arrancar por lo más barato:** plan gratis en todo, Neon con 0,25 CU y escala a cero, subdominios gratis hasta tener dominio.
- **Staging gratis:** una base de Neon aparte en el plan Free, previews de Cloudflare por rama.
- **Pagar Workers Paid recién cuando haga falta**, por requests, CPU o cupos diarios en producción.
- **Base chica:** borrar o archivar lo que no se usa, guardar archivos en R2 y no en la base, y revisar índices antes de subir CU.
- **Archivos viejos a R2 Infrequent Access** y descarga sin costo por estar en R2.
- **Trabajo pesado por colas**, sin reintentos infinitos y con dead letter queue.
- **Logs con medida:** nada de logs de debug en producción.
- **CI liviana:** correr solo lo que cambió (Turborepo) para no gastar minutos.
- **Linear y Sentry:** archivado automático en Linear, un workspace por proyecto, y en Sentry agrupar y filtrar errores repetidos.
- **IA con topes desde el día uno** (sección 9).

## 9. Costo de IA (aparte)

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
