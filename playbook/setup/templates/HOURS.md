# Registro de horas

Cómo se registran y se reportan las horas del proyecto. Vale para las personas y para cualquier agente, en cualquier sesión. La regla corta está en `AGENTS.md` (reglas de oro, "Registro de tiempo") y en las guidelines, sección 18.3. Acá está el detalle.

## Las cifras

| Cifra | Qué es | De dónde sale |
|---|---|---|
| **Presencia** | El tiempo de la persona: cuánto estuvo trabajando con las sesiones. | Los mensajes que escribe en las sesiones (`npm run hours`). |
| **Neto** | El tiempo de reloj con alguna sesión trabajando. Lo que corre en paralelo cuenta una vez. | La actividad de todas las sesiones (`npm run hours`). |
| **Bruto** | El trabajo de cada sesión, sumado. Con tres sesiones en paralelo durante una hora, son 3h. | La misma actividad, sesión por sesión (`npm run hours`). |
| **Suma de ⏱** | Lo que se cargó a mano en los issues de Linear. | Los comentarios `⏱ Tiempo` de cada issue. |

La presencia, el neto y el bruto se calculan solos desde los registros locales de Claude Code. Los ⏱ dicen además **en qué issue** se fue el tiempo, que los registros no saben. Si se facturan horas, se acuerda con el cliente cuál de las cifras se factura.

## 1. Durante el trabajo: un ⏱ por tramo

Cada sesión deja un comentario en el issue de Linear **cada vez que cierra un avance** (un commit, un paso) o pasó más o menos una hora. No se espera al final: si la sesión se corta, lo hecho ya quedó.

```
⏱ Tiempo: 40m · 14:10–14:50 · presencia: 12m · sesión del AAAA-MM-DD · sesión: <nombre corto> · rol: <rol> · <qué se hizo en ese tramo>
```

- **Horario:** inicio y fin del tramo, en la hora del proyecto, **tomado del reloj** (`date +%H:%M`), nunca estimado. El inicio es el ⏱ anterior de esa sesión o el mensaje que pidió el trabajo.
- **Sin tiempos muertos:** no se cuentan la máquina suspendida o con la tapa cerrada ni las esperas sin trabajo (un test colgado, esperar el CI o el deploy). Si hubo un corte, van varios horarios: `· 17:14–17:18, 17:44–17:57 ·`. El tiempo del ⏱ es la suma de esos horarios.
- **Presencia:** sale de `npm run hours -- --tramo 14:10-14:50` (con el horario del tramo). Mide los mensajes de la persona en **esta** sesión, así que un tramo donde el agente trabajó solo da poco o nada, y está bien.
- **Sesión:** un nombre corto y fijo (`agenda`, `login`, `pagos`), el mismo en todos sus ⏱. Con varias sesiones en paralelo, cada una registra su propio tramo.
- **Un tramo va en un solo issue.** Si tocó varios, va en el principal y los otros lo nombran sin ⏱.
- **Qué issue:** el del trabajo. Un ajuste rápido sin issue va en el issue semanal de ajustes rápidos. Un sub-issue archivado no acepta comentarios: el ⏱ va en su issue padre.
- **Antes de escribir en Linear**, confirmá con `get_workspace` que es el workspace del proyecto (`linear.workspace` en `infra.properties`).

## 2. Cargar lo que faltó

Si una sesión trabajó y no dejó ⏱, se carga después desde los registros locales:

1. Mirá la actividad de cada sesión del día en `~/.claude/projects/*<proyecto>*/*.jsonl`: cada archivo es una sesión y cada línea tiene `timestamp`. Los cortes de más de 15 min son pausas.
2. Compará con los ⏱ que ya tiene Linear (los horarios de cada comentario).
3. Lo que falta, cargalo en el issue de los commits de ese rato (`git log --since … --format='%h %ad %s'`), con el horario real y la presencia (`npm run hours -- --tramo HH:MM-HH:MM --date AAAA-MM-DD --session <primeros caracteres del archivo>`). Aclará en el comentario quién lo cargó y de dónde.
4. Si la sesión sigue abierta, avisale hasta qué hora le cargaste, para que no lo repita.

## 3. El reporte

El reporte vive en un documento de Linear del team, **Reporte de horas**: los totales, y presencia, neto y bruto por semana y por mes, con el detalle por día en una sección plegable.

**Para actualizarlo**, se reemplaza todo su contenido con la salida de:

```
npm run hours -- --md --person <nombre>
```

No se actualiza solo: los datos están en los registros de la máquina de la persona. Se actualiza cuando lo pide o al cerrar la semana. Si trabajan varias personas, cada una corre el reporte con sus registros y se juntan por persona.

## 4. Cómo se calcula

Todo sale de `scripts/hours.mjs`, que lee los registros locales de las sesiones de Claude Code del proyecto (`~/.claude/projects/*<proyecto>*/*.jsonl`; Claude Code nombra cada carpeta con la ruta del repo, y el script busca el nombre de la carpeta del repo, o el de `--project`).

- **Presencia:** cada mensaje que escribe la persona (texto propio, texto pegado, un comando `/`, o su respuesta a una pregunta con opciones) cuenta desde **2 minutos antes**. Los mensajes a **15 minutos o menos** uno del otro, aunque sean de sesiones distintas, se unen como tiempo seguido. No cuentan los avisos del sistema, los resúmenes al compactar ni los mensajes entre sesiones.
- **Neto:** toda la actividad de todas las sesiones (mensajes de la persona y del agente, resultados de herramientas), uniendo lo que está a 15 minutos o menos. Lo que se pisa cuenta una vez.
- **Bruto:** la misma actividad, sesión por sesión, sumada.
- **Semanas** de lunes a domingo, nombradas por su lunes. **Días** en la zona de la máquina (o la de `--tz`).

Los parámetros quedan fijos para que los números se puedan comparar en el tiempo: `--gap 15` (pausa máxima en minutos), `--lead 2` (minutos antes de cada mensaje) y la zona. Cambiarlos cambia todas las cifras, también las pasadas.

**Lo que no deja registro local** (por ejemplo, las sesiones de claude.ai) se anota a mano en `scripts/hours-extra.json`, un día por línea, con lo que dice la persona:

```json
[{ "date": "AAAA-MM-DD", "minutes": 180, "note": "claude.ai: relevamiento (ABC-123)" }]
```

Se suma a las tres cifras, y además lleva su ⏱ en el issue.

**Límites:** si la persona prueba algo en el navegador más de 15 minutos sin escribirle a ninguna sesión, ese rato no entra en la presencia. Los registros locales viven en la máquina: si se borran, las cifras viejas ya no se pueden recalcular (quedan en el documento de Linear).

## Comandos

| Comando | Qué da |
|---|---|
| `npm run hours` | Presencia, neto y bruto por día, con el total. |
| `npm run hours -- --by week` | Lo mismo por semana. `--by month`, por mes. |
| `npm run hours -- --from AAAA-MM-DD --to AAAA-MM-DD` | Solo ese rango de días. |
| `npm run hours -- --tramo 14:10-14:50` | La presencia de un tramo de esta sesión, para el ⏱. Con `--date` y `--session`, de otro día u otra sesión. |
| `npm run hours -- --md --person <nombre>` | El documento "Reporte de horas" entero, para pegar en Linear. |
| `npm run hours -- --json` | Las tres cifras en minutos, por día, semana y mes. |
