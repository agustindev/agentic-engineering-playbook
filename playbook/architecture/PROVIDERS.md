# Catálogo de proveedores opcionales

> Opciones ya probadas para elegir **cuando el producto las necesite**. Ninguna es obligatoria y puede que un proyecto no use ninguna. Se eligen en el paso 2 de la guía de arranque (arquitectura), quedan en `playbook/architecture/README.md` y cada clave va como secreto (guidelines, sección 9). Precios, límites y planes se revisan en la página de cada proveedor al elegir.

Las cuentas base de todo proyecto (GitHub, Linear, Cloudflare, Neon y Sentry) no están acá: se crean en el paso 0.

## Notificaciones

| Proveedor | Para qué | Notas |
|---|---|---|
| Resend | Email transaccional | El envío sale de una cola, no del request. |
| Firebase Cloud Messaging (FCM) | Push en Android y web | También puede enviar a iOS a través de APNs. |
| Apple Push Notification service (APNs) | Push en iOS | Requiere cuenta de Apple Developer. |

## Gateway de IA / modelos de lenguaje

| Proveedor | Para qué | Notas |
|---|---|---|
| Cloudflare AI Gateway | Caché, logs, costos y límites de las llamadas a modelos | Va delante de cualquier proveedor (guidelines, sección 13). |
| OpenRouter | Una sola API para modelos de muchos proveedores | Permite cambiar de modelo sin cambiar de integración. Usarlo detrás de AI Gateway **(verificar)**. |

## Transcripción de audio

| Proveedor | Para qué | Notas |
|---|---|---|
| Groq (Whisper) | Pasar audio a texto, rápido | Por API; el audio se procesa por cola. |
| Cloudflare Workers AI (Whisper) | Pasar audio a texto sin salir de Cloudflare | Se llama desde un Worker. |

Si un proyecto suma un proveedor nuevo que funcionó bien, se agrega acá con un ADR.
