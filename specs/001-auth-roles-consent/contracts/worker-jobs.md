# Contrato del worker · Cola `cuentas` (BullMQ)

| Trabajo | Disparador | Payload | Comportamiento | Reintentos |
|---|---|---|---|---|
| `anonimizar-cuentas-vencidas` | *Job scheduler* `0 3 * * *` (`America/Lima`), registrado de forma idempotente al arrancar la API | `{}` | Lotes de 100: `SELECT id FROM usuarios WHERE estado='pendiente_eliminacion' AND anonimizar_desde <= now() FOR UPDATE SKIP LOCKED`, y anonimiza cada cuenta en su propia transacción (research R-11). Después borra los `refresh_tokens` vencidos hace más de 1 día. Registra en el log el número de cuentas procesadas | 5, *backoff* exponencial desde 30 s |
| `anonimizar-cuenta` | `POST /cuenta/eliminacion`, con `delay` = periodo de gracia y `jobId = anonimizar-{usuarioId}` (BullMQ 5 no admite un `:` suelto en un id propio) | `{ usuarioId }` | Vuelve a leer la cuenta con lock; si ya no está `pendiente_eliminacion` o `anonimizar_desde > now()`, termina sin hacer nada. `POST /cuenta/eliminacion/cancelar` elimina el trabajo por `jobId` | 5, *backoff* exponencial |

**Garantías**: los trabajos son idempotentes; `removeOnComplete: 1000` y `removeOnFail: 5000`; los errores van a Sentry y al log JSON con `jobId`. El worker expone `GET /health` en `WORKER_HEALTH_PORT` (servidor HTTP mínimo) para Railway.
