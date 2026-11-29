# Contrato: respaldos y restauración

## 1. Respaldo diario (`docker/respaldo/respaldar.sh`, servicio cron `respaldo` en production)

**Entradas**: las variables de [variables-y-secretos.md §4](./variables-y-secretos.md).

**Pasos**:
1. `T=$(date -u +%Y%m%dT%H%M%SZ)`; `OBJ=produccion/AAAA/MM/DD/orientacion-$T.dump.age`.
2. `pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" | age -r "$AGE_RECIPIENT" > /tmp/r.age`.
   - `set -o pipefail`: si `pg_dump` falla, el script falla.
   - El volcado nunca se escribe sin cifrar.
3. `sha256sum /tmp/r.age > /tmp/r.age.sha256`.
4. `rclone copyto` de ambos archivos a `r2:$R2_BUCKET/$OBJ` y `…/$OBJ.sha256` (backend S3 de rclone, proveedor `Cloudflare`, `no_check_bucket=true`).
5. Comprobación: `rclone lsjson` del objeto, con un tamaño mayor que 0 e igual al local.
6. `curl -fsS "$HEARTBEAT_URL"` (éxito). Si falla cualquier paso: `curl -fsS "$HEARTBEAT_URL/fail"` y salida con código ≠ 0.
7. Borrado de `/tmp/r.age*`.

**Salidas en el log** (los logs de Railway son privados, pero igual se minimiza): nombre del objeto, tamaño en bytes, duración y resultado. Nunca el contenido ni la URL de la base.

**Errores**:

| Situación | Efecto |
|---|---|
| Base dormida o no disponible | `pg_dump` falla → ping a `/fail` → aviso |
| R2 rechaza la subida | Falla → aviso |
| El cron no se ejecuta (por ejemplo, la cuenta quedó suspendida por el límite duro de gasto) | Sin ping en 26 h → aviso de Better Stack |

## 2. Almacenamiento (R2)

| Aspecto | Valor |
|---|---|
| Bucket | `impulsov-respaldos` |
| Acceso público | ninguno (sin `r2.dev` ni dominio propio) |
| Ciclo de vida | Borrar los objetos con prefijo `produccion/` a los **30 días** de creados |
| Bloqueo de objetos | No (el ciclo de vida debe poder borrar) |
| Cifrado | `age` (X25519) + cifrado en reposo de R2 |
| Tokens | Escritura: lectura y escritura de objetos en este bucket (Railway). Restauración: solo lectura de objetos en este bucket (GitHub `restauracion`) |
| Tamaño esperado | Pocos MB con F01; la alerta del plan gratuito de R2 está en 10 GB |

## 3. Ensayo de restauración (`restauracion.yml`)

**Entradas**: `objeto` (opcional; por defecto, el más reciente de `produccion/`).

**Etapas y tiempos medidos** (resumen del job):

| Etapa | Criterio de éxito |
|---|---|
| 1. Descarga (`rclone copy`) + `sha256sum -c` | Coincide |
| 2. Descifrado (`age -d -i <clave>`) | Código 0 |
| 3. `pg_restore --no-owner --exit-on-error -d postgres://…@localhost/restaurada` | Código 0 |
| 4. `prisma migrate status` | "Database schema is up to date" con las migraciones de `main` (o solo las posteriores pendientes, informadas) |
| 5. `psql -f tests/validacion/restauracion.sql` | Todas las comprobaciones en `true`; solo se imprimen conteos y booleanos |
| 6. API en `127.0.0.1:3700` → `GET /health` y `GET /api/v1/carreras/opciones` | 200 |
| 7. `node dist/scripts/reconciliar-eliminaciones.js --vencidas [--ids archivo]` (compilado en el runner) | Anonimiza las vencidas; en el ensayo `--ids` va vacío y se informa "0 reconciliadas" |
| 8. Limpieza | El volcado descifrado se borra (`shred`) y el runner es efímero |

**Salidas**: objeto usado, antigüedad del respaldo (RPO observado), duración por etapa y total (RTO del ensayo), y resultado. El dueño copia la fila a `docs/operacion/restauraciones.md`.

**Prohibido**: `actions/upload-artifact` con el volcado o con filas, `SELECT *` en el log y restaurar en Railway.

## 4. Comprobaciones de `tests/validacion/restauracion.sql`

Solo devuelven conteos o booleanos.

- Número de universidades ≥ 1; número de carreras activas ≥ 1.
- Usuarios por estado (`activa`, `suspendida`, `pendiente_eliminacion`, `anonimizada`): conteos.
- `anonimizada` con `email` no nulo = 0.
- Consentimientos sin usuario = 0; perfiles sin usuario = 0.
- Al menos un administrador `activa`.
- `_prisma_migrations`: ninguna con `finished_at` nulo.

## 5. Restauración real en producción (resumen del runbook)

1. **[DUEÑO]** Crear un servicio PostgreSQL 16 nuevo (`postgres-restaurada`) en el entorno `production`. La base en uso **nunca** se sobrescribe.
2. Restaurar el respaldo elegido **dentro de Railway** (red privada; la base no tiene acceso público):
   - crear un **servicio temporal** `restauracion` en `production` con la imagen `respaldo` y el comando de inicio `restaurar.sh <objeto>`;
   - la clave privada de age y el token de lectura de R2 van como variables selladas temporales;
   - `restaurar.sh` descarga, verifica el `.sha256`, descifra y ejecuta `pg_restore` en `postgres-restaurada`;
   - al terminar se borran el servicio y sus variables.
3. Ejecutar las comprobaciones de §4.
4. Preparar la lista de ids que pidieron su eliminación o fueron anonimizados después del respaldo:
   - leerla de la base dañada, si todavía se puede;
   - o sacarla de los eventos `cuenta.eliminacion_solicitada` y `cuenta.anonimizada` de los logs de Railway (7 días), que F02 añade a la API y al worker con solo el `usuarioId`.
5. Ejecutar `node dist/scripts/reconciliar-eliminaciones.js --vencidas --ids <lista>` dentro del contenedor `api` apuntado a `postgres-restaurada` (`railway ssh`, o el comando puntual de R-04), antes de cambiar el tráfico.
6. Cambiar la referencia `DATABASE_URL` de `api`, `worker` y `respaldo` a `postgres-restaurada` y redesplegar. Comprobar el humo en modo lectura.
7. Registrar el incidente y los tiempos. Objetivo: ≤ 4 h (RTO).
