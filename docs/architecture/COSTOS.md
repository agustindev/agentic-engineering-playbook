# Costos: arrancar gratis y pagar por uso

> La arquitectura del playbook está pensada para **arrancar en cero** y escalar **pagando por lo que se usa**, no por planes fijos caros. Casi todo tiene un plan gratis que alcanza para desarrollar y para los primeros usuarios, y después se cobra por request, por GB o por hora de cómputo.
>
> Precios tomados de las páginas oficiales de cada proveedor el **12/12/2026**, en USD. Cambian seguido: revisalos al armar el presupuesto de un proyecto.

![Costo mensual por volumen](../assets/costos-por-volumen.svg)

## Precios por servicio (arquitectura base)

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
| **Sentry** | 1 usuario, 5.000 errores/mes | Team: 26/mes (anual) o 29/mes (mensual), 50.000 errores; excedente desde 0,000363 por error. |
| **GitHub Actions** | Unos 2.000 minutos/mes en repos privados | 0,006 por minuto (Linux, 2 núcleos). Repos públicos gratis. |
| **Linear** | Miembros sin límite, 2 teams, 250 issues | Basic: 10 por usuario/mes; Business: 16 (precios con pago anual). |

**Proveedores opcionales** ([`PROVEEDORES.md`](PROVEEDORES.md)), fuera de los totales: Resend gratis hasta 3.000 mails/mes (100/día), Pro 20/mes por 50.000; FCM sin costo; APNs requiere Apple Developer, 99 por año.

## Costo mensual estimado por volumen

Supuestos (orientativos, para un producto web con API y base):
- **Cero:** desarrollo y pruebas, sin usuarios. Todo entra en los planes gratis.
- **Chico:** unos 1.000 usuarios activos, 1 M requests/mes, base de 5 GB, 20 GB en R2. Se activa Workers Paid en prod para no depender de cupos diarios y Linear Basic para una persona.
- **Mediano:** unos 20.000 usuarios activos, 30 M requests y 50 M ms de CPU, 5 M operaciones de cola, base de 50 GB con 1 CU casi siempre encendido, 200 GB en R2, Sentry Team y 4.000 minutos de CI.
- **Grande:** unos 200.000 usuarios activos, 300 M requests y 600 M ms de CPU, 50 M operaciones de cola, base de 300 GB con 2 CU promedio en Scale, 2 TB en R2, 200 GB de logs, 200.000 errores en Sentry, 10.000 minutos de CI y 3 usuarios de Linear.

| Servicio | Cero | Chico | Mediano | Grande |
|---|---:|---:|---:|---:|
| Cloudflare | 0 | 5 | 22 | 320 |
| Neon | 0 | 18 | 95 | 430 |
| Sentry | 0 | 0 | 29 | 83 |
| GitHub Actions | 0 | 0 | 12 | 48 |
| Linear | 0 | 10 | 10 | 30 |
| **Total aprox. (USD/mes)** | **0** | **~35** | **~170** | **~910** |

La base de datos y el almacenamiento son lo que más crece. Bajar CU con autoscaling y escala a cero, y mover archivos viejos a R2 Infrequent Access, son las palancas principales.

## Costo de IA (aparte)

La IA se cobra **por token** (o por minuto de audio) y puede ser **el costo más alto de todos**, mucho más que la infraestructura. Por eso no entra en el gráfico ni en los totales: se presupuesta por proyecto.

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
