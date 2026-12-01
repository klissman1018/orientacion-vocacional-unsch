# Migraciones · expandir y luego contraer

Cómo escribir migraciones de Prisma que se pueden desplegar sin corte y revertir sin tocar el esquema. Desarrolla [research R-07](../../specs/002-infra-despliegue/research.md#r-07--migraciones-en-el-despliegue) (FR-012, T049).

## Por qué hace falta una regla

En cada despliegue (`deploy.yml`):

1. El comando previo de `api` (`node dist/scripts/migrar.js`) aplica las migraciones **antes** de que arranque el código nuevo: primero en staging y, si pasa el humo, en producción.
2. Mientras tanto, el código **anterior** sigue atendiendo con el esquema ya migrado: las réplicas viejas de producción (2) hasta que terminan las nuevas, y el worker hasta que se despliega después de la API.
3. Si la comprobación de producción falla, `deploy.yml` revierte **el código, nunca el esquema**: la versión anterior vuelve a correr sobre el esquema nuevo.

Por tanto, **cada migración debe funcionar con la versión anterior del código y con la nueva**. Si no, el despliegue o la reversión rompen producción.

## La regla

Un cambio incompatible se reparte en dos versiones (dos PR, dos despliegues):

| Versión | Esquema | Código |
|---|---|---|
| N (**expandir**) | Solo **añade**: columnas opcionales o con valor por defecto, tablas, índices | Empieza a usar lo nuevo y sigue tolerando lo viejo |
| N+1 (**contraer**) | **Quita** lo que ya nadie usa | Ya no lo menciona |

La versión N+1 solo se fusiona cuando la N lleva desplegada en producción sin revertirse (por lo menos un despliegue correcto posterior, o un día).

## Cambios seguros (una sola versión)

- Añadir una tabla nueva.
- Añadir una columna **opcional** (`String?`) o con **valor por defecto** (`@default(...)`), incluso `NOT NULL` con valor por defecto.
- Añadir un índice. Con las tablas de este proyecto (miles de filas) basta el `CREATE INDEX` que genera Prisma; en una tabla grande, el índice bloquea las escrituras mientras se crea: consúltalo antes.
- Añadir un valor nuevo a un `enum`, siempre que el código anterior no falle al leerlo (si hace un `switch` exhaustivo, primero se publica el código que lo tolera).
- Ampliar una restricción: `VARCHAR(50)` → `VARCHAR(100)`, quitar un `NOT NULL`.

## Cambios inseguros (necesitan dos versiones)

| Cambio | Por qué rompe | Cómo hacerlo |
|---|---|---|
| **Renombrar** una columna o tabla | El código anterior sigue usando el nombre viejo | N: añadir la columna nueva, escribir en las dos y rellenarla (*backfill*), leer la nueva. N+1: borrar la vieja |
| **Borrar** una columna o tabla que el código anterior usa | Sus consultas fallan, y la reversión también | N: dejar de usarla en el código. N+1: borrarla |
| Añadir una columna `NOT NULL` **sin** valor por defecto | Los `INSERT` del código anterior fallan | N: columna opcional (o con valor por defecto) y *backfill*. N+1: `NOT NULL` |
| Cambiar el **tipo** de una columna | Lecturas o escrituras con el tipo viejo fallan | Como un renombrado: columna nueva, doble escritura y *backfill*, luego borrar la vieja |
| Quitar un valor de un `enum` | Filas existentes o código anterior lo usan | N: dejar de escribirlo y migrar las filas. N+1: quitarlo |
| Añadir un `@unique` o una clave foránea sobre datos existentes | Falla si hay duplicados o huérfanos | N: limpiar los datos (y que el código ya no los genere). N+1: la restricción |

**Prisma y los renombrados**: si cambias el nombre de un campo en `schema.prisma`, `prisma migrate dev` genera un `DROP` + `ADD` (se pierden los datos). Revisa siempre el SQL generado en `backend/prisma/migrations/<fecha>_<nombre>/migration.sql` antes de abrir el PR.

## Antes de abrir el PR

- [ ] El SQL de la migración solo añade, o lo que quita ya no lo usa la versión desplegada en producción.
- [ ] El código nuevo funciona con el esquema anterior **y** el código anterior funciona con el esquema nuevo.
- [ ] Los *backfill* de datos son idempotentes y caben en el tiempo del comando previo (el despliegue espera hasta 10 minutos).
- [ ] La migración no lleva datos personales ni secretos (el repositorio es público).

La plantilla de PR ([.github/pull_request_template.md](../../.github/pull_request_template.md)) incluye esta comprobación.

## Si una migración falla en producción

Prisma aplica cada migración en una transacción. Lo normal es que falle **en staging** y que producción no se toque (`fallo-staging`). Si falla en producción:

1. **Qué queda en marcha**: el comando previo falla, el despliegue de `api` termina en `FAILED` y Railway mantiene las réplicas anteriores. `deploy.yml` revierte y abre el issue `despliegue-fallido`. La aplicación sigue funcionando con el código anterior.
2. **Diagnóstico**, desde la sesión de `railway login` (sin `RAILWAY_TOKEN` en la ventana, ver el [runbook](./runbook.md) §2):
   ```powershell
   railway ssh --service api --environment production -- npx prisma migrate status
   ```
   Indica qué migración quedó como fallida. El log del comando previo, en el despliegue `FAILED` de Railway, muestra el error de PostgreSQL. No copies valores de filas al issue.
3. **Si la migración no llegó a aplicarse** (la transacción se deshizo, el caso normal): márcala como revertida, corrige la migración en un PR nuevo y despliega.
   ```powershell
   railway ssh --service api --environment production -- npx prisma migrate resolve --rolled-back <carpeta_de_la_migracion>
   ```
   Si el error fue de datos (por ejemplo, duplicados al crear un `@unique`), la corrección es una migración que limpie antes los datos, siguiendo la regla de dos versiones.
4. **Si se aplicó a mano** para resolver una emergencia (solo con la aprobación del dueño): márcala como aplicada para que Prisma no la repita.
   ```powershell
   railway ssh --service api --environment production -- npx prisma migrate resolve --applied <carpeta_de_la_migracion>
   ```
5. **Nunca** edites una migración que ya se aplicó en algún entorno: Prisma compara su suma y la siguiente ejecución falla. Corrige con una migración nueva.
6. Con un lote de varias migraciones, las anteriores a la que falló quedan aplicadas. Como cumplen la regla, la versión anterior sigue funcionando; solo hay que resolver la que falló.

Registra lo ocurrido en el issue `despliegue-fallido` (causa, comandos y resultado, sin datos) y ciérralo cuando un despliegue posterior termine en `promovida`.
