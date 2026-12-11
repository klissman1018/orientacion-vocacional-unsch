# Research: F02 · Infraestructura y despliegue

**Fecha**: 2026-11-29 · **Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)

Cada decisión indica qué se eligió, por qué y qué se descartó. Donde la documentación oficial contradice la propuesta base del usuario, se dice explícitamente. Las fuentes consultadas están al final.

**Afirmaciones que no se pudieron confirmar en la documentación** (se verifican en la primera tarea de implementación, con el esquema vivo de la API de Railway, y tienen alternativa prevista):
- que `serviceInstanceUpdate` acepte `source.image` y `preDeployCommand` (R-05);
- que un *project token* pueda cambiar la configuración de un servicio y no solo desplegar (R-05);
- que el comando previo al despliegue se ejecute una sola vez con varias réplicas (R-07; las migraciones de Prisma toman de todos modos un *advisory lock*);
- que los campos de cabecera estén disponibles en las reglas personalizadas del WAF del plan gratuito (R-12).

---

## R-01 · Frontend: Workers con archivos estáticos, no Pages

- **Decisión**: el frontend se publica como un **Worker solo de archivos estáticos** (sin script), con `assets.directory = "frontend/dist"` y `not_found_handling = "single-page-application"`. Hay dos Workers: `impulsov` (dominio propio `impulsov.com`) e `impulsov-staging` (`staging.impulsov.com`). Se configuran en un único `frontend/wrangler.jsonc` con `env.staging`.
- **Por qué**:
  - Cloudflare indica hoy que *Workers Static Assets* es la forma recomendada de desplegar sitios estáticos y SPA. Pages sigue funcionando, pero las novedades se concentran en Workers.
  - Las peticiones a archivos estáticos no consumen invocaciones de Workers (gratuitas e ilimitadas).
  - Admite `_headers` para las cabeceras de caché y seguridad.
  - Tiene versiones y `wrangler rollback`, que necesitamos para la reversión automática (FR-010a).
  - El modo SPA devuelve `index.html` en las rutas internas (FR-005).
- **Diferencias con Pages a tener en cuenta**:
  - El modo SPA es explícito (`not_found_handling`), no automático.
  - Solo se sirven los archivos de la versión activa (ver R-16 para las pestañas abiertas durante un despliegue).
  - Workers exige que el DNS esté en Cloudflare, lo que ya ocurre.
- **Alternativas**:
  - Cloudflare Pages: sigue en la constitución, pero ya no es la opción recomendada.
  - Servir el frontend desde la API: lo descarta ADR-002.
- **Consecuencia**: la constitución (principio IV y Restricciones Tecnológicas) y docs/02 (ADR-002, §5, §8) mencionan "Cloudflare Pages". Se propone la enmienda de R-20 y se actualiza docs/02.

## R-02 · Una sola compilación del frontend para los dos entornos

- **Decisión**: el bundle **no** lleva la URL de la API fija en la compilación. Un módulo `frontend/src/shared/config/entorno.ts` la resuelve en tiempo de ejecución a partir de `location.hostname`:
  - `impulsov.com` → `https://api.impulsov.com/api/v1`, entorno `produccion`;
  - `staging.impulsov.com` → `https://api-staging.impulsov.com/api/v1`, entorno `staging`, con aviso visible;
  - cualquier otro host (localhost, `vite preview`, E2E) → `/api/v1` mediante el proxy de Vite, entorno `local`.
  
  `VITE_API_URL` se mantiene solo como sobrescritura para desarrollo. La versión (`VITE_APP_VERSION` = SHA del commit) y el DSN público de Sentry se fijan en la compilación, porque son iguales en los dos entornos.
- **Por qué**: FR-008 exige promover a producción exactamente lo que se probó en staging. Con la URL fija en la compilación habría que compilar dos veces.
- **Alternativas**:
  - Un `config.json` servido por un Worker con script: añade un script y una petición más al cargar.
  - Dos compilaciones del mismo commit: viola FR-008.

## R-03 · API y worker: imagen Docker única en GHCR

- **Decisión**:
  - GitHub Actions construye **una** imagen por commit con `backend/Dockerfile` y la publica en `ghcr.io/klissman1018/orientacion-vocacional-unsch/api` con las etiquetas `<sha>` y `main`.
  - Railway despliega esa imagen **por digest** (`…/api@sha256:…`) en los servicios `api` y `worker` de staging y, tras la prueba de humo, de producción.
  - El paquete de GHCR es **público**.
- **Por qué**:
  - FR-008: misma versión en los dos entornos. El digest identifica la imagen exacta, y las reversiones de Railway restauran "la referencia de imagen y las variables" del despliegue anterior.
  - Railway solo admite credenciales de registros privados en el **plan Pro** (20 USD al mes), fuera del presupuesto. Las imágenes públicas funcionan en cualquier plan.
  - El repositorio ya es público y la imagen no contiene secretos (solo código compilado y dependencias; el `.env` lo excluye `Dockerfile.dockerignore`).
- **Cambios en la imagen**:
  - El CLI `prisma` pasa a `dependencies` del backend, para que el comando previo al despliegue pueda migrar con la misma imagen. Hoy solo está en la etapa `migraciones`.
  - Se añade el argumento de compilación `APP_VERSION` (SHA), expuesto como variable de entorno para Sentry y los logs.
- **Alternativas**:
  - `railway up` por entorno: Railway compilaría dos veces el mismo commit (viola FR-008) y sube el código fuente desde la CI.
  - Railway conectado al repositorio de GitHub: despliega cada push en cada entorno, pero no permite condicionar producción al humo de staging sin pasos manuales.
  - Plan Pro con registro privado: fuera del presupuesto.

## R-04 · Railway: proyecto, entornos y servicios

- **Decisión**: un proyecto `impulsov` en el plan **Hobby**, región **US East (Virginia)**, la más cercana al Perú entre las de Railway, con dos entornos:

| Servicio | production | staging |
|---|---|---|
| `api` | 2 réplicas · healthcheck `/health` · comando previo `node dist/scripts/migrar.js` · dominio `api.impulsov.com` | 1 réplica (2 durante la prueba de carga) · *Serverless* · dominio `api-staging.impulsov.com` |
| `worker` | 1 réplica · `node dist/worker.js` · healthcheck `/health` en `PORT` (`PORT=3001` declarado y `WORKER_HEALTH_PORT=${{PORT}}`) | 1 réplica · *Serverless* + salida por inactividad (R-08) |
| `postgres` | PostgreSQL **16** administrado (plantilla de Railway fijada en la imagen 16), con volumen | Igual · *Serverless* |
| `redis` | Redis 7 administrado, con volumen, `maxmemory-policy noeviction` (BullMQ) | Igual · *Serverless* |
| `respaldo` | *Cron* diario (R-13) | No existe |

- **Por qué**:
  - Hobby admite hasta 6 réplicas por servicio y 2 dominios propios por servicio.
  - Los precios por uso (10 USD por GB de RAM al mes y 20 USD por vCPU al mes) encajan en el presupuesto (R-18).
  - La red privada (`*.railway.internal`) conecta los servicios sin exponer la base ni Redis.
  - El reparto entre réplicas es aleatorio y sin sesiones pegajosas; la API ya no guarda estado (principio III).
  - El healthcheck se usa al desplegar: la versión nueva solo recibe tráfico tras un `2xx` y la anterior sigue activa hasta entonces (FR-010). Railway no vigila el healthcheck después; de eso se encarga el monitor externo (R-15).
- **Variables**:
  - Por entorno, con referencias entre servicios: `DATABASE_URL=${{postgres.DATABASE_URL}}?connection_limit=10` y `REDIS_URL=${{redis.REDIS_URL}}?family=0`.
  - Los secretos van como variables selladas (*sealed*) de Railway. Inventario en [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md).
- **Base de datos sin acceso público**: se desactiva el *TCP proxy* público de PostgreSQL y Redis en los dos entornos. Las migraciones (comando previo), el worker y el respaldo usan la red privada.
- **Operaciones puntuales** (sin acceso público a la base, `railway run`, que ejecuta en la máquina local, no sirve):
  - Los scripts puntuales se compilan a `dist/scripts/*.js` **dentro de la imagen**, con `npm run build:scripts` (esbuild, un archivo por script con las dependencias externas), porque `tsx` es una dependencia de desarrollo y no está en la imagen. Se usa esbuild y no `tsc` porque los scripts importan `../src` y `tsc` no puede dejar la salida plana (`dist/scripts/seed.js`); la comprobación de tipos sigue en `npm run typecheck`. `crear-admin-e2e.ts` no entra en la imagen:
    - `seed.js` (desde `prisma/seed.ts`);
    - `publicar-documento-legal.js`;
    - `anonimizar-ahora.js`;
    - `limpiar-usuarios-prueba.js`;
    - `reconciliar-eliminaciones.js`.
  - Se ejecutan **dentro del contenedor `api`** del entorno, en la red privada, con sus variables:
    - `railway ssh --service api --environment <entorno> -- node dist/scripts/<script>.js …`;
    - o, si `railway ssh` no está disponible con el token del workflow, como comando puntual de Railway (un servicio temporal con la misma imagen y ese comando de inicio, que se borra al terminar).
    
    T007 verifica cuál de los dos funciona con un *project token*.
  - Para inspeccionar la base se usa el mismo camino (scripts de solo lectura). No se abre el TCP proxy.
  - Los scripts `npm run db:seed`, `legal:publicar` y demás siguen existiendo para desarrollo con `tsx`.
- **Red privada e IPv6**: en entornos antiguos de Railway la red privada era solo IPv6. ioredis necesita `family=0` (en la URL u opción) para resolver `redis.railway.internal` en ambos casos. Se añade a la configuración de Redis de la API y del worker.

## R-05 · Despliegue con la API GraphQL de Railway

- **Decisión**: el workflow usa la API pública (`https://backboard.railway.com/graphql/v2`) con un script propio `infra/railway/railway.mjs` (Node 22, `fetch`, sin dependencias):
  - **Cambiar la imagen de un servicio en un entorno**: `serviceInstanceUpdate(serviceId, environmentId, input: { source: { image } })` (por verificar, ver abajo).
  - **Desplegar**: `serviceInstanceDeployV2(serviceId, environmentId)`, que devuelve el id del despliegue.
  - **Esperar**: `deployment(id) { status }` hasta llegar a `SUCCESS`. Se falla con `FAILED`, `CRASHED`, `REMOVED`, o si se supera el tiempo límite.
  - **Despliegue vigente antes de cambiar**: `deployments(input: { serviceId, environmentId, status: { in: [SUCCESS, SLEEPING] } }, first: 1)` (corregido en T007).
  - **Revertir**: `deploymentRollback(id)` sobre el despliegue anterior (`canRollback: true`). Restaura la referencia de imagen y las variables.
- **Tokens**:
  - Un **project token** por entorno (`Project-Access-Token`); cada uno solo vale para su entorno.
  - Se guardan en los *GitHub Environments* `staging` y `production`.
- **Por verificar al implementar** (primera tarea, con `railway api describe ServiceInstanceUpdateInput` y una prueba en staging):
  - si `source.image` y `preDeployCommand` se pueden cambiar por la API;
  - si un *project token* puede ejecutar `serviceInstanceUpdate`.
- **Resultado de T007, parte 1: esquema vivo** (introspección pública de `backboard.railway.com/graphql/v2`, 2026-11-29):
  - `serviceInstanceUpdate(serviceId: String!, environmentId: String, input: ServiceInstanceUpdateInput!): Boolean!`. `input` acepta `source: { image, repo }`, `preDeployCommand: [String]` (**lista**, no texto), `startCommand`, `healthcheckPath`, `healthcheckTimeout`, `numReplicas`, `sleepApplication` (*serverless*), `region`, `drainingSeconds`, `overlapSeconds` y `restartPolicyType`. El camino principal es viable en el esquema.
  - `serviceInstanceDeployV2(serviceId: String!, environmentId: String!, commitSha: String): String!` devuelve el id del despliegue.
  - `deploymentRollback(id: String!): Boolean!` devuelve un booleano, no el despliegue nuevo, así que `revertir` espera con `deployments(first: 1)` el despliegue creado después.
  - `DeploymentStatus`: `BUILDING`, `CRASHED`, `DEPLOYING`, `FAILED`, `INITIALIZING`, `NEEDS_APPROVAL`, `QUEUED`, `REMOVED`, `REMOVING`, `SKIPPED`, `SLEEPING`, `SUCCESS` y `WAITING`. En staging, un despliegue sano y dormido queda en `SLEEPING`: `vigente` acepta `SUCCESS` y `SLEEPING`.
  - **Corrección**: el filtro no es `status: { successfulOnly: true }`, sino `deployments(first: 1, input: { serviceId, environmentId, status: { in: [SUCCESS, SLEEPING] } })`.
  - `serviceInstance(serviceId, environmentId)` expone los campos que contrasta `verificar`: `numReplicas`, `healthcheckPath`, `preDeployCommand`, `startCommand`, `sleepApplication`, `region` y `source`.
  - `serviceInstanceRedeploy(serviceId, environmentId)` existe; lo usa `despertar-staging.yml`.
- **Resultado de T007, parte 2: con el *project token* de staging** (sondeo del dueño, 2026-11-29):
  - `projectToken { projectId environmentId }` → ok. El token identifica su entorno, así que `railway.mjs` puede comprobar que `RAILWAY_ENVIRONMENT_ID` coincide antes de escribir.
  - Lectura de `serviceInstance` → ok. Sin despliegues, los campos de configuración vienen en `null`: `numReplicas`, `healthcheckPath`, `preDeployCommand`, `region`, `source` y `latestDeployment`. `region` es `null` aunque el panel muestre US East: el valor por defecto no se refleja en el campo. Por eso `verificar` no informa diferencias de región mientras sea `null` y lo vuelve a comprobar tras el primer despliegue (T031).
  - Escritura `serviceInstanceUpdate(input: { healthcheckPath: "/health" })` → `true`: un *project token* puede cambiar la configuración del servicio.
  - `deployments` con `status: { in: [SUCCESS, SLEEPING] }` → la consulta es válida, con 0 resultados.
  - **Decisión**: el **camino principal** de R-05 (`serviceInstanceUpdate` con `source.image` y `serviceInstanceDeployV2`). La alternativa con `crane` y etiquetas por entorno queda descartada mientras T031 no demuestre lo contrario. La primera llamada real con `source.image` se hace en T031; si falla, se aplica la alternativa y se registra en `checklists/validacion-f02.md`.
  - **Al implementar `railway.mjs` (T009)** se validaron todas sus consultas contra el esquema vivo. `multiRegionConfig` solo existe en el input de `serviceInstanceUpdate`: no se puede leer en `ServiceInstance`. Por eso `verificar` compara `numReplicas` y toma un valor vacío como 1, el valor por defecto de Railway. Antes de cualquier escritura (`desplegar`, `revertir`, `escalar`), el script comprueba con `projectToken` que el token pertenece a `RAILWAY_ENVIRONMENT_ID`.
  - `railway ssh` (R-04): todavía no se puede probar porque no hay despliegues. Se comprueba en T031. Hasta entonces, el camino documentado sigue siendo `railway ssh`, con el comando puntual como alternativa.
- **Resultado del primer despliegue (T031, 2026-11-30)**:
  - El camino principal funciona: `serviceInstanceUpdate` con `source.image` (por digest) y `preDeployCommand`, y después `serviceInstanceDeployV2`, llegan a `SUCCESS` en los dos entornos. La alternativa con `crane` queda descartada.
  - **Réplicas**: el panel guarda las réplicas en `Environment.config(decryptVariables: false)` → `services.<serviceId>.deploy.multiRegionConfig` (`{"us-east4-eqdc4a": {"numReplicas": 2}}`), y deja en null tanto `deploy.numReplicas` como `serviceInstance.numReplicas` y `serviceInstance.region`, antes y después de desplegar. `verificar` suma ahora las réplicas de `multiRegionConfig` (con `deploy.numReplicas`, `serviceInstance.numReplicas` y 1 como respaldo, en ese orden) y toma la región de sus claves si `serviceInstance.region` viene vacío. `escalar` escribe `multiRegionConfig` en la única región del servicio y se niega si hay más de una. La escritura de `multiRegionConfig` desde la API se prueba de verdad en la prueba de carga (T102), en staging.
  - `railway ssh` funciona con la sesión de `railway login` y una llave SSH registrada, pero **no** con `RAILWAY_TOKEN` definido (`Unauthorized`): la CLI prefiere el *project token*. El comando puntual queda como alternativa.
- **Alternativa si no se puede**:
  - Los servicios apuntan a una etiqueta por entorno (`:staging` y `:production`). La CI reetiqueta el digest probado con `crane tag` y ejecuta `serviceInstanceRedeploy`.
  - La reversión vuelve a etiquetar el digest anterior y redespliega.
  - La configuración fija (comando previo, healthcheck, réplicas y *serverless*) se hace una vez en el panel, como tarea del dueño, y `railway.mjs verificar` la contrasta con `serviceInstance(...)`.
- **Alternativas descartadas**:
  - El CLI `railway`: no tiene un comando para fijar la imagen ni para revertir.
  - Terraform para Railway: no hay proveedor oficial.

## R-06 · Workflow de despliegue y presupuesto de tiempo

- **Decisión**: `.github/workflows/deploy.yml` se ejecuta con `push` a `main`, con `concurrency: { group: deploy, cancel-in-progress: false }` (FR-011: despliegues en serie, sin cancelar uno a medias). Jobs:
  1. `construir`, en paralelo:
     - imagen Docker con `docker/build-push-action` y caché de capas `type=gha`, publicada en GHCR;
     - `vite build` con `VITE_APP_VERSION=${{ github.sha }}`, subido como artefacto.
  2. `staging` (environment `staging`):
     1. Despliega `api`: imagen, comando previo con las migraciones y healthcheck.
     2. Despliega `worker` y el frontend en paralelo (`wrangler deploy --env staging`).
     3. Ejecuta la prueba de humo (R-09).
  3. `produccion` (environment `production`, depende de `staging`):
     1. Guarda los despliegues vigentes (`api`, `worker` y la versión del Worker).
     2. Despliega `api`, luego `worker` y el frontend.
     3. Ejecuta la comprobación de solo lectura.
     4. Si falla, el paso `revertir` (con `if: failure()`) revierte los tres al estado guardado.
  4. `avisar` (`if: failure()`): abre o actualiza el issue "Despliegue fallido" con el paso, el SHA y el enlace a la ejecución. GitHub avisa por correo a quienes siguen el repositorio. A eso se suma el correo automático de Actions a quien hizo el merge.
- **Sin repetir la CI completa**:
  - La CI de F01 ya pasa en el PR, y `main` se protege con "Require status checks" y "Require branches to be up to date", así que el commit fusionado es el mismo que se probó.
  - Repetir lint, pruebas y E2E (unos 10 min) haría imposible el objetivo de 15 min (SC-001).
- **Presupuesto estimado** (se mide en el quickstart):

| Paso | Tiempo |
|---|---|
| Construcción (con caché) | ~3–4 min |
| Staging (despertar + migrar + healthcheck) | ~3 min |
| Prueba de humo | ~1,5 min |
| Producción | ~3 min |
| Comprobación | ~1 min |
| **Total** | **≈ 12 min** |

- **Alternativas**:
  - `workflow_run` tras una CI en `push` a `main`: duplica la CI y rompe los 15 min.
  - Aprobación manual de producción: el usuario la descartó (SC-001).

## R-07 · Migraciones en el despliegue

- **Decisión**: el comando previo al despliegue del servicio `api` es `node dist/scripts/migrar.js`, que ejecuta `prisma migrate deploy` (actualización de T031: antes era `npx prisma migrate deploy` directamente). Railway lo ejecuta en un contenedor aparte, entre la construcción y el despliegue, con la red privada y las variables del servicio. Si falla, el despliegue no continúa y las réplicas anteriores siguen atendiendo. El worker no tiene comando previo y se despliega después de `api`.
- **Compatibilidad hacia atrás (FR-012)**: regla de "expandir y luego contraer", que se documenta en `docs/operacion/migraciones.md` y en la plantilla del PR.
  - Agregar columnas como opcionales o con valor por defecto; nunca renombrar ni borrar en la misma versión que deja de usarlas.
  - Las eliminaciones van en una versión posterior.
- **Base dormida (T031)**: en el primer despliegue de staging, el comando previo falló con P1001 porque PostgreSQL (*Serverless*) estaba dormido; el reintento manual funcionó. `migrar.js` reintenta **solo P1001**, con esperas de 2, 4, 8, 15 y 30 s (la última se repite) y un tope de 3 minutos; cualquier otro error falla en el acto. Se prefirió a despertar la base desde `railway.mjs` antes de desplegar porque cubre también cualquier otro camino de despliegue (CI, redespliegue desde el panel).
- **Una sola ejecución**: aunque Railway lanzara el comando más de una vez, `prisma migrate deploy` toma un *advisory lock* de PostgreSQL. Además, el workflow es serial (R-06).
- **Migración que falla en producción tras pasar en staging**: Prisma aplica cada migración en una transacción. Si falla la k-ésima de un lote, las anteriores quedan aplicadas, y como son compatibles hacia atrás, la versión anterior sigue funcionando. El runbook explica cómo marcarla con `prisma migrate resolve`.

## R-08 · Staging que duerme

- **Decisión**:
  1. *Serverless* (App Sleeping) de Railway activado en los cuatro servicios de staging.
  2. El worker de staging se apaga solo: con `WORKER_REPOSO_MIN=15` (solo en staging), tras 15 minutos sin procesar trabajos cierra sus conexiones y sale con código 0. Con la política de reinicio `ON_FAILURE`, Railway no lo reinicia.
  3. Al dejar de haber tráfico de salida, la API, PostgreSQL y Redis se duermen solos. *(T035: solo PostgreSQL; la API y Redis quedan activos, desviación aceptada más abajo.)*
  4. Se despiertan:
     - la API, con la primera petición (Railway la despierta con tráfico público);
     - PostgreSQL y Redis, con el tráfico de la red privada;
     - el worker, con cada despliegue o con el workflow manual `despertar-staging.yml` (por ejemplo, antes de la sesión de usabilidad T166).
- **Por qué**:
  - Railway decide que un servicio está inactivo por su tráfico **de salida**, incluido el de la red privada.
  - Un worker BullMQ consulta Redis cada pocos segundos (`drainDelay`, comprobación de trabajos estancados), así que nunca dormiría, y tampoco Redis.
  - Los trabajos diferidos (la anonimización de F01) se procesan al volver a arrancar, porque BullMQ recoge los vencidos. FR-018a acepta ese retraso.
- **Riesgos**:
  - Que las conexiones inactivas del pool de Prisma o de ioredis mantengan despierta la API.
  - La primera petición tras dormir puede tardar o devolver 502 (el arranque en frío). El workflow despierta staging con reintentos sobre `/health` antes de migrar.
  - La verificación del quickstart comprueba que los servicios quedan en `SLEEPING` a los 30 minutos sin uso. Si la API no se duerme, se acorta el tiempo de inactividad del pool o se usa el workflow `dormir-staging.yml`, que detiene los despliegues (alternativa documentada).
- **Desviación aceptada (T035, 2026-12-01)**: en staging **solo PostgreSQL y el worker duermen**; la API y Redis quedan activos.
  - Observación: tras una noche sin uso, el worker salió solo y PostgreSQL pasó a *Sleeping*, pero la API y Redis siguieron *Online*.
  - Causa: Railway cuenta como actividad cualquier paquete saliente, incluida la red privada y las conexiones abiertas a bases de datos (documentación de *Serverless*). La API mantiene dos conexiones permanentes a Redis (`RedisService` y la cola de BullMQ, con la que encola), así que ninguno de los dos llega a estar inactivo. No es un pool con tiempo de inactividad, así que acortarlo no aplica. Hipótesis sin verificar: el `tcp-keepalive 300` por defecto de Redis sondea cada 5 min.
  - Decisión del dueño: se acepta por **costo y disponibilidad**. En Railway Usage, todo el proyecto lleva USD 0.17 en ~1.5 días (~USD 3–4/mes), y la API y Redis de staging despiertos cuestan menos de USD 1/mes, muy por debajo del límite de USD 15. A cambio, staging está siempre disponible, sin arranque en frío de la API, y no hacen falta más piezas.
  - Se descarta `dormir-staging.yml`: detener la API haría que staging no despertara con la primera petición y añadiría un workflow programado.
  - `despertar-staging.yml` sigue siendo útil para levantar el worker (y despertar PostgreSQL) antes de una sesión con usuarios.
- **Alternativas**:
  - Apagar y encender staging con workflows programados: no despierta solo con tráfico (la sesión de usabilidad necesita que despierte sin intervención).
  - Ajustar BullMQ para que no consulte: es frágil y depende de detalles internos de BullMQ.

## R-09 · Prueba de humo y comprobación posterior

- **Decisión**: dos piezas, con un modo de solo lectura para producción.
  - `tests/k6/humo.js` (k6, 1 usuario virtual, sin umbrales de carga):
    - En staging: `GET /health` (con `database` y `redis` en `up`), `GET /carreras/opciones`, `GET /documentos-legales/vigentes`, registro de `smoke-<sha>-<n>@prueba.local`, `GET /auth/sesion`, `POST /auth/logout`, `POST /auth/login` (inicio de sesión, FR-014), `GET /auth/sesion`, `POST /auth/refresh`, `POST /cuenta/eliminacion` (la cuenta queda pendiente de eliminación y se anonimiza a los 7 días) y `POST /auth/logout`.
    - En producción (`-e MODO=lectura`): solo los `GET` públicos y `/health`.
  - `frontend/e2e/humo.spec.ts` (Playwright, Pixel 7, `BASE_URL` externo):
    - la página principal carga con su `<h1>`, `/ingresar` carga, el primer paso del registro carga sin errores de consola y las llamadas a la API van al host correcto;
    - en staging, además, el aviso de entorno de pruebas es visible; en producción, no.
    - Solo lectura en los dos entornos.
  - Salud del worker: el despliegue de Railway terminó en `SUCCESS`, lo que exige superar el healthcheck. Su `/health` está en la red privada y no se expone.
- **Por qué**: cubre FR-014 y FR-010a, y la prueba de humo de producción nunca escribe (spec, casos borde).
- **Riesgo**: el humo y la carga salen desde las IP de los runners de GitHub. El *Security Level* o las protecciones contra bots de Cloudflare podrían desafiarlas (403 o páginas de *challenge*). Si ocurre, se añade una regla personalizada de *Skip* para la cabecera secreta del humo (`x-humo`, un secreto por entorno), igual que la de la carga. El runbook lo documenta.
- **Alternativas**: solo `curl`, que no detecta un bundle roto ni una CSP mal configurada.

## R-10 · Borde: Cloudflare, plan gratuito

- **Decisión**:
  - **DNS** (todo con proxy, nube naranja):

| Nombre | Tipo | Destino |
|---|---|---|
| `impulsov.com` | dominio propio del Worker `impulsov` | — |
| `staging` | dominio propio del Worker `impulsov-staging` | — |
| `www` | `AAAA 100::` | marcador; solo para la redirección |
| `api` | `CNAME` | destino de Railway del servicio `api` de production |
| `api-staging` | `CNAME` | destino de Railway del servicio `api` de staging |
| `_railway-verify…` | `TXT` | verificación de Railway, sin proxy |

  - **SSL/TLS**:
    - modo **Full (strict)** (R-11);
    - TLS mínimo 1.2 y TLS 1.3 activado;
    - *Always Use HTTPS*;
    - *Automatic HTTPS Rewrites*;
    - HSTS con `max-age=31536000` e `includeSubDomains`, sin `preload` por ahora (se evalúa tras 3 meses estables).
  - **Compresión**: Brotli/Zstandard, activada por defecto.
  - **Redirección** (*Single Redirect*): `www.impulsov.com/*` → `https://impulsov.com/${path}`, 301, conservando la consulta.
  - **Nada inyectado por Cloudflare en el HTML** (2026-12-11): *Web Analytics* con configuración automática (RUM) queda **desactivado**. Inyectaba `https://static.cloudflareinsights.com/beacon.min.js` en las páginas de los dos hosts, y la CSP `script-src 'self'` (T066) lo bloqueaba: el humo de staging falló en el despliegue #22. No se permite su dominio en la CSP porque esa analítica no está en el diseño ni en la política de privacidad (medía a visitantes, que pueden ser menores). Lo mismo vale para *Rocket Loader*, *Email Obfuscation*, *Zaraz* u otras inyecciones del panel. La fila 13 de `borde-f02.mjs` (también en `verificar-borde.yml`) falla si aparece un script ajeno.
  - **WAF**:
    - el *Cloudflare Free Managed Ruleset*, activo por defecto en el plan gratuito;
    - reglas personalizadas (el plan gratuito permite 5):
      1. bloquear `/metrics` y `/api/docs` en `api.impulsov.com` (defensa adicional a FR-040);
      2. la regla temporal de la prueba de carga (R-12).
  - **Límite de peticiones** (R-12).
  - **Reglas de caché** (R-14).
  - **Transform rules**:
    - en las peticiones a `api` y `api-staging`, la cabecera `X-Origen-Borde: <secreto del entorno>` (R-11);
    - en las respuestas de `staging` y `api-staging`, `X-Robots-Tag: noindex, nofollow` (FR-006);
    - en las respuestas de `api`, `X-Robots-Tag: noindex`.
- **Configuración como código** (lo que pidió evaluar el usuario):
  - **Elegido**: un **script Node idempotente** (`infra/cloudflare/borde.mjs`) que aplica un archivo declarativo `infra/cloudflare/borde.json` mediante la API de Cloudflare:
    - `PATCH` de los ajustes de zona;
    - `PUT` de cada *entrypoint* de las fases de rulesets (`http_request_firewall_custom`, `http_ratelimit`, `http_request_cache_settings`, `http_request_dynamic_redirect`, `http_request_late_transform`, `http_response_headers_transform`), que reemplaza la fase completa, así que es idempotente;
    - creación o actualización de los registros DNS.
    
    Tiene un modo `--verificar` (solo lectura) que compara lo vigente con el archivo y falla si hay diferencias. Los secretos (`X-Origen-Borde`) los toma de variables de entorno, nunca del archivo.
  - **Al implementarlo (T026)**:
    - `aplicar` escribe solo lo que difiere, así que una segunda ejecución no cambia nada.
    - `--sin-proxy=api.impulsov.com,api-staging.impulsov.com` deja esos `CNAME` en nube gris durante la primera emisión del certificado (T030).
    - Los destinos y los `TXT` de Railway quedan como `PENDIENTE_T022` hasta que el dueño los copie. Mientras haya alguno, el script no aplica nada.
    - En las diferencias de las reglas con secretos, los valores de las cabeceras se muestran como `[oculto]`.
    - **Bot Fight Mode** no lo gestiona el script: está desactivado por defecto y su API exige otro permiso que el token del borde no tiene. Se revisa a mano en T064.
  - **Descartado**: Terraform.
    - Necesita guardar el estado en algún lugar (R2 con *locking*) y un binario más en la CI.
    - El proveedor v5 de Cloudflare cambió de esquema hace poco.
    - Para unas 10 reglas y 6 registros, el script es más simple de mantener y no deja estado que pueda desincronizarse.
  - Los dominios propios de los Workers los crea `wrangler` (R-01); los dominios de Railway, Railway (R-11).

## R-11 · SSL Full (strict) con Railway detrás del proxy

- **Hallazgo**: la documentación de Railway dice que, con el proxy de Cloudflare, se use **Full, no Full (strict)**. El motivo: durante la emisión o renovación del certificado Let's Encrypt del dominio propio, Railway puede servir temporalmente su certificado `*.up.railway.app`, y el modo estricto lo rechaza (error 526). Railway no admite certificados externos (no sirve un certificado de origen de Cloudflare), y la sobrescritura de `Host`/SNI de las *Origin Rules* es solo para Enterprise.
- **Decisión**: se mantiene **Full (strict)**, que exigen la constitución (principio IX) y FR-022. Se compensa el riesgo así:
  1. **Primera emisión**:
     1. Se crea el `CNAME` de `api` en modo solo DNS (nube gris).
     2. Se espera la marca verde de Railway (certificado emitido).
     3. Se activa el proxy y luego el modo estricto.
     
     Es una tarea del dueño, en el runbook.
  2. **Renovaciones**: Railway renueva cuando faltan 30 días. Mientras el certificado vigente sigue siendo válido, la validación de Let's Encrypt atraviesa el borde sin problema (Let's Encrypt sigue la redirección a HTTPS y no valida el certificado).
  3. **Vigilancia**: el workflow semanal `verificar-borde.yml`:
     - se conecta directamente al destino de Railway con SNI `api.impulsov.com` y comprueba que el certificado sea válido para ese nombre y le queden más de 21 días;
     - ejecuta `borde.mjs --verificar`;
     - si falla, avisa con un issue y por correo.
     
     El monitor externo (R-15) detecta un 526 en menos de 5 minutos.
  4. **Plan de contingencia** (en el runbook): una *Configuration Rule* solo para el host afectado con SSL "Full" mientras Railway reemite, registrada como incidente, y retirada al volver la marca verde.
- **Por qué no Full a secas**: Full cifra, pero no valida la identidad del origen. Detrás del proxy, el argumento de Railway ("tu DNS apunta directo a Railway") no aplica. La constitución lo exige y el riesgo de 526 queda vigilado.
- **Protección del origen (FR-026)**:
  - Railway no documenta cómo quitar el dominio `*.up.railway.app`. No se genera ninguno para `api` (solo el propio), y aun así alguien podría llegar a Railway con `Host: api.impulsov.com` sin pasar por Cloudflare.
  - Por eso, el borde añade `X-Origen-Borde: <secreto>` (R-10) y la API, con `ORIGEN_BORDE_SECRETO` definido:
    - rechaza con 403 `origen_no_permitido` las peticiones sin esa cabecera o con un valor incorrecto (comparación en tiempo constante);
    - exceptúa `GET /health`, que usa el healthcheck de Railway (`healthcheck.railway.app`) y no revela nada.
  - Es un cambio pequeño en el backend (*middleware* global) con pruebas unitarias y de integración.
- **IP del cliente (FR-020)**:
  - Con la cabecera de origen válida, la API toma la IP de `CF-Connecting-IP` (variable `IP_CLIENTE_CABECERA=cf-connecting-ip`).
  - `TRUST_PROXY_HOPS` queda para el entorno local y el perfil `replicas`.
  - En el perfil `loadtest` se usa la primera IP de `X-Forwarded-For`: Cloudflare conserva la que envía k6 y añade la suya al final.

## R-12 · Límite de peticiones en el borde

- **Plan gratuito** (documentación actual):
  - 1 regla de límite de peticiones;
  - la expresión solo puede usar **Path** (y *Verified Bot*), así que no se puede filtrar por método ni por host;
  - el conteo es por IP;
  - periodo y mitigación de **10 s**.
- **Decisión**:
  - Una regla con la expresión `http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/registro" "/api/v1/auth/password"}`, que cubre FR-024 (solo inicio de sesión, registro y cambio de contraseña):
    - esas tres rutas solo aceptan `POST`/`PUT`;
    - `sesion`, `refresh` y `logout` quedan fuera.
  - **50 peticiones cada 10 s por IP** (≈ 300 por minuto), con acción *Block* y respuesta 429 durante 10 s.
  - Se aplica a los dos entornos, porque la expresión no puede filtrar por host.
  - **Precisión (2026-12-11, T069)**: el contador de cada centro de datos se actualiza con un retraso de "hasta unos segundos", y la regla "no está pensada para dejar pasar un número exacto de peticiones" (documentación de Cloudflare). En una ráfaga corta pueden pasar algunas decenas de peticiones por encima de 50 antes del bloqueo. Lo asumen los límites de la API (registro 60/min y login 20/min por IP), que son exactos.
- **Aula de 40 estudiantes**: unas 2 peticiones de estas rutas por persona en un minuto, muy por debajo de 50 cada 10 s.
  - **Límite de la API (ajuste de F01 dentro de F02)**: la API limitaba `POST /auth/registro` a 10 por minuto por IP. Con la IP real de cada cliente (R-11), un aula detrás de un solo wifi o un grupo detrás del CGNAT de una operadora tardaría unos 4 minutos en registrarse completa.
    - **Decisión**: el límite sube a **60 por minuto por IP** y pasa a ser configurable con `LIMITE_REGISTRO_IP_MIN` (valor por defecto 60, rango 1–1000).
    - Se actualizan el contrato de F01 (`contracts/api-v1.md`, `POST /auth/registro`) y sus pruebas (unitarias de `limites.ts` y de configuración; integración `registro.e2e-spec.ts`: la petición 61 devuelve 429).
    - La protección contra registros masivos sigue en dos capas: el borde (50 cada 10 s en las tres rutas) y la API (60 por minuto). Además, las cuentas falsas no obtienen nada sin un correo propio.
    - `login` (20 por minuto por IP) y el límite general (100 por minuto por IP) no cambian en F02. Se revisarán con los datos reales de la primera temporada de admisión (logs de 429 por IP).
  - **Mejora futura: Cloudflare Turnstile en el registro**. Es un CAPTCHA sin fricción, gratuito y no interactivo en la mayoría de los casos.
    - El widget va en el paso de datos del registro, y la API valida el token con `siteverify` antes de crear la cuenta.
    - Permitiría bajar de nuevo el límite por IP sin perjudicar a las aulas, y frenaría los registros automatizados que hoy solo limitan la tasa.
    - **Fuera del alcance de F02**, porque cambia la interfaz del registro (accesibilidad AA, textos, pruebas E2E y de usabilidad de F01) y añade una dependencia externa al flujo crítico. Se propone como funcionalidad posterior, con su propia especificación.
- **Prueba de carga**:
  - Durante la prueba, `carga.yml` crea por la API una regla personalizada de **Skip** (fase `http_ratelimit`) para `http.host eq "api-staging.impulsov.com" and any(http.request.headers["x-prueba-carga"][*] eq "<secreto efímero>")`, y la borra al terminar.
  - Si el campo de cabeceras no está disponible en el plan gratuito, se usa `ip.src eq <IP del runner>`.
  - Riesgo: la protección DDoS de capa 7 podría actuar con cientos de peticiones por segundo desde una sola IP. Alternativa documentada: repartir los 500 usuarios virtuales en 5 runners con una *matrix*.

## R-13 · Respaldos: cron en Railway hacia R2, cifrados con age

- **Cambio respecto a la propuesta base**: el respaldo **no** se ejecuta en GitHub Actions. Lo hace un **servicio cron de Railway** dentro de la red privada de producción.
- **Por qué**:
  - Desde GitHub Actions habría que exponer PostgreSQL de producción a Internet (el *TCP proxy* público) y guardar en GitHub una URL con su contraseña.
  - Con el cron dentro de Railway, la base sigue sin acceso público (R-04) y GitHub nunca ve credenciales de producción.
  - Además, los workflows programados de un repositorio público se desactivan tras 60 días sin actividad, y un respaldo no puede depender de eso.
- **Diseño**:
  - **Imagen** `docker/respaldo/` (`postgres:16-alpine` + `age` + `rclone`), publicada en GHCR como `…/respaldo`.
  - **Programación**: `0 8 * * *` (UTC, 03:00 en Lima). Railway omite una ejecución si la anterior sigue activa.
  - **Script** `respaldar.sh`:
    1. `pg_dump -Fc` por la red privada;
    2. cifrado con `age -r <clave pública>`;
    3. subida a `r2:impulsov-respaldos/produccion/AAAA/MM/DD/orientacion-<UTC>.dump.age` junto con su `.sha256`;
    4. *ping* de éxito al heartbeat de Better Stack (R-15), o a `/fail` si algo falla.
    
    Si el heartbeat no llega en 26 h, Better Stack avisa por correo (FR-030); también detecta que el cron no se ejecutó.
  - **R2**:
    - bucket privado `impulsov-respaldos`, sin dominio público;
    - regla de ciclo de vida que borra los objetos a los **30 días** (FR-029);
    - el token de API de R2 es de **lectura y escritura de objetos solo en ese bucket**; vive únicamente en Railway.
    - El ensayo usa otro token, **solo de lectura** del bucket, en el GitHub Environment `restauracion`.
  - **Cifrado**:
    - la clave **pública** está en `infra/respaldos/age-publica.txt`;
    - la clave **privada** la guarda el dueño fuera de línea (gestor de contraseñas) y como secreto del environment `restauracion` (solo rama `main`).
    - R2 cifra además en reposo.
  - **Costo**: R2 gratuito hasta 10 GB y sin cargos por salida; un volcado comprimido de F01 pesa pocos MB.
- **Alternativas**:
  - Workflow de GitHub Actions con `pg_dump` (la propuesta base): obliga a exponer la base.
  - Respaldos nativos de Railway: viven en el mismo proveedor (viola FR-028).
  - Plantilla `postgres-s3-backups` de Railway: no cifra con una clave propia.

## R-14 · Reglas de caché

- **API** (`http_request_cache_settings`):
  1. `http.host in {"api.impulsov.com" "api-staging.impulsov.com"} and http.request.method eq "GET" and (starts_with(http.request.uri.path, "/api/v1/carreras/opciones") or http.request.uri.path eq "/api/v1/documentos-legales/vigentes")`:
     - solo si la petición **no** trae `Authorization`: `and not any(lower(http.request.headers.names[*])[*] eq "authorization")` (FR-025). Si ese campo no está disponible en el plan gratuito, se usa `len(http.request.headers["authorization"]) eq 0`; se comprueba al aplicar;
     - **elegible para caché**;
     - TTL en el borde y en el navegador: "respetar el origen";
     - la clave incluye la consulta (paginación).
     
     La API ya responde `public, s-maxage=300|600, stale-while-revalidate=60` (F01, `@PoliticaCache`).
  2. Resto de `api*`: **bypass**. La API responde `no-store` por defecto y en todos los errores (filtro global), y Cloudflare no guarda en caché las respuestas con `Set-Cookie`.
- **Frontend** (Workers):
  - los archivos estáticos de los Workers no pasan por las *Cache Rules* de la zona; Cloudflare los sirve desde su almacenamiento en el borde, sin origen;
  - las cabeceras se fijan con `frontend/public/_headers`:
    - `/assets/*`: `public, max-age=31536000, immutable`;
    - `index.html` conserva el valor por defecto `public, max-age=0, must-revalidate` (siempre revalida).
  - Se añaden en `_headers` las cabeceras de seguridad de la SPA:
    - CSP con `connect-src` limitado a los dos hosts de la API y a la ingesta de Sentry;
    - `frame-ancestors 'none'`;
    - `Referrer-Policy`;
    - `Permissions-Policy`;
    - `X-Content-Type-Options`.
- **Medición (SC-004)**:
  - catálogo y documentos legales: `cf-cache-status: HIT` en peticiones repetidas;
  - estáticos: `cache-control: …immutable` y respuesta del borde (`cf-ray`, sin origen);
  - sesión, perfil, refresh y errores: nunca `HIT`;
  - el catálogo pedido **con** `Authorization`: nunca `HIT`.
- **Frontend**: `apiClient` no envía `Authorization` a las rutas públicas (catálogo y documentos legales), aunque haya sesión. Así esas peticiones siguen siendo aptas para la caché y el token no viaja donde no hace falta.
  
  `tests/validacion/borde-f02.mjs` lo comprueba.

## R-15 · Observabilidad

- **Errores**: **Sentry**, plan gratuito *Developer* (1 usuario, cuota mensual de errores), con dos proyectos:
  - `impulsov-api`: API y worker, ya integrados en F01 con `@sentry/nestjs` y la etiqueta `servicio`;
  - `impulsov-web`: frontend con `@sentry/react`, nuevo en F02.
  
  `environment` es `produccion` o `staging`, y `release` es el SHA (`APP_VERSION` / `VITE_APP_VERSION`). Se mantiene `sendDefaultPii: false` y el filtrado de F01, que se extiende al frontend: sin cuerpos de formularios, sin `Authorization`, sin correos en las URL.
  - Los *source maps* del frontend se generan como `hidden` y se suben con `@sentry/vite-plugin` en el job `construir` (token `SENTRY_AUTH_TOKEN`); no se publican.
- **Logs**:
  - los de Railway, en JSON con `requestId` (F01), filtrables por atributo y por servicio, con 7 días de retención en Hobby (FR-039);
  - el runbook incluye consultas de ejemplo.
- **Disponibilidad**: **Better Stack Uptime**, plan gratuito (10 monitores y heartbeats, comprobación cada 3 minutos, aviso por correo):
  - `https://impulsov.com`, que debe contener "Ruta Wari";
  - `https://api.impulsov.com/health`, que debe responder 200 con `"status":"ok"`;
  - el heartbeat del respaldo, con periodo de 24 h y 2 h de gracia;
  - el heartbeat del **worker** de producción: el worker hace un `GET` a `WORKER_HEARTBEAT_URL` cada 5 minutos mientras sus conexiones a Redis y PostgreSQL están sanas. Better Stack avisa si no llega en 10 minutos. En staging no se configura, porque duerme.
  
  Staging no se monitorea, porque duerme. El correo de aviso es el del equipo (configurado por el dueño). Con comprobaciones cada 3 minutos y confirmación desde varias regiones, el aviso llega en menos de 5 minutos (SC-008).
  - *Riesgo de términos*: el plan gratuito es para proyectos personales o no comerciales. Un proyecto académico de la UNSCH encaja, pero si la universidad lo adopta formalmente se pasaría a UptimeRobot (también gratuito y no comercial, con comprobaciones cada 5 minutos) o a un plan de pago.
- **Página de estado (US6, escenario 4)**: la página gratuita de Better Stack para producción. Muestra la aplicación, la API (cuya salud incluye la base y Redis) y el heartbeat del worker.
- **Métricas** (principio X: latencia, tasa de error y throughput). No se añade un colector; cada métrica tiene una fuente consultable, documentada en el runbook:

| Métrica | Fuente principal | Complemento |
|---|---|---|
| Latencia | Logs HTTP de Railway (duración y estado por petición y réplica) y el campo `responseTime` de los logs de acceso de la API (pino) | Tiempo de respuesta de Better Stack desde fuera (gráfico por monitor) |
| Tasa de error | Logs HTTP de Railway filtrados por estado 5xx, y Sentry (errores no controlados por versión) | Better Stack (caídas) |
| Throughput | Panel de métricas de Railway (red y peticiones por servicio) y conteo de los logs HTTP por intervalo | `/metrics` (prom-client) consultado bajo demanda dentro del contenedor (`railway ssh` → `curl localhost:$PORT/metrics` con el token) |

  `/metrics` sigue protegido por token y además se bloquea en el borde (R-10). Un colector (por ejemplo, Grafana Cloud gratuito por la red privada) queda para cuando haga falta.

## R-16 · Pestañas abiertas durante un despliegue

- **Decisión**:
  - El frontend escucha `vite:preloadError`: si un *chunk* diferido de la versión anterior ya no existe (Workers solo sirve la versión activa), recarga la página una sola vez, con una marca en `sessionStorage` para no entrar en un bucle.
  - TanStack Query y el estado de sesión sobreviven, porque la sesión se renueva con la cookie de refresh.
- **Alternativa**: conservar los archivos de versiones anteriores, que los Workers no permiten sin un script propio.

## R-17 · Secretos

- **Dónde viven** (inventario en [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md)):
  - **Railway**: variables selladas de cada entorno.
  - **GitHub Environments**:
    - `staging` y `production`: tokens de Railway, token de despliegue de Cloudflare y `X-Origen-Borde` para la prueba de humo;
    - `restauracion`: token de R2 de solo lectura y clave privada de age;
    - `infra`: token de Cloudflare para `borde.mjs`.
    
    Cada environment solo acepta la rama `main`.
  - **Cloudflare**: el valor de `X-Origen-Borde` en las *transform rules*.
  - **Better Stack**: URL del heartbeat, guardada en Railway.
- **Alcance mínimo de los tokens**:
  - Railway: *project token* por entorno.
  - Cloudflare, despliegue: *Workers Scripts: Edit* en la cuenta, más *Zone: Read*, *Workers Routes: Edit* y *DNS: Edit* en `impulsov.com` (solo para los dominios propios del Worker).
  - Cloudflare, borde (`infra`): *Zone Settings*, *Zone WAF*, *Cache Rules*, *Transform Rules*, *Single Redirect* y *DNS*, todos de edición, solo en `impulsov.com`.
  - Cloudflare, prueba de carga: *Zone WAF: Edit*.
  - R2: lectura y escritura del bucket (respaldo) y solo lectura (ensayo).
  - GHCR: `GITHUB_TOKEN` con `packages: write`, solo en el job `construir`.
- **Escaneo**:
  - **gitleaks** (binario MIT, versión fijada) en la CI de los PR (`gitleaks git --log-opts=<base>..<head>`), y una vez sobre todo el historial;
  - `.gitleaks.toml` declara como permitidos los valores de prueba conocidos de `ci.yml` (`secreto-de-ci-solo-para-pruebas…`, `AdminCi2026`), que no sirven fuera de la CI;
  - como el repositorio es público, también se activan el *secret scanning* y la *push protection* de GitHub (gratuitos), tarea del dueño.
- **Rotación**: procedimiento en `docs/operacion/secretos.md`, con el efecto de rotar cada secreto. Por ejemplo, `JWT_SECRET` cierra todas las sesiones y `X-Origen-Borde` se cambia primero en la API (que acepta dos valores durante la transición) y luego en Cloudflare.
- **Seguridad de la API en producción**: las reglas de F01 (T165) siguen aplicando (`COOKIE_SECURE=true`, `CORS_ORIGINS` explícito). Se añade una regla: en producción y staging, `ORIGEN_BORDE_SECRETO` es obligatorio y debe tener al menos 32 caracteres.

## R-18 · Costos

Estimación por servicio con los precios de Hobby: 10 USD por GB de RAM al mes y 20 USD por vCPU al mes, con 5 USD de uso incluidos en la suscripción de 5 USD.

| Servicio | RAM media | CPU media | Costo al mes |
|---|---|---|---|
| prod `api` × 2 | 2 × 180 MB | 2 × 0,02 vCPU | ≈ 4,4 USD |
| prod `worker` | 150 MB | 0,01 | ≈ 1,7 USD |
| prod `postgres` (+ volumen de 1 GB) | 150 MB | 0,01 | ≈ 1,9 USD |
| prod `redis` | 30 MB | 0,005 | ≈ 0,4 USD |
| prod `respaldo` (≈ 1 min al día) | — | — | < 0,05 USD |
| staging (despierto ≈ 10 % del tiempo) + volúmenes | — | — | ≈ 1 USD |
| Salida de red (≈ 5 GB) | — | — | ≈ 0,25 USD |
| **Uso total** | | | **≈ 9,7 USD** |

- **Factura estimada**: 5 USD de suscripción + (9,7 − 5) USD de exceso ≈ **9,7 USD al mes**, dentro del objetivo de 5 a 10 USD.
- **Resto de servicios** (todos gratuitos):
  - Cloudflare: plan gratuito, Workers de estáticos y R2 por debajo de 10 GB;
  - Sentry: plan *Developer*;
  - Better Stack: plan gratuito;
  - GitHub Actions y GHCR: gratuitos en repositorios públicos.
- **Límites de uso de Railway** (disponibles en todos los planes): alerta por correo en **10 USD** y límite duro en **15 USD** (FR-042).
  - El límite duro **apaga todos los servicios** al alcanzarse. El runbook lo explica y advierte que en temporada de admisión puede convenir subirlo.
  - Railway avisa además al 75 %, al 90 % y al 100 %.
- **Prueba de carga**: unas 2 h de staging con 2 réplicas a CPU alta ≈ 0,3 USD; se registra aparte.
- La estimación se reemplaza por el costo medido tras la primera semana (SC-010).

## R-19 · Ensayo de restauración en GitHub Actions

- **Decisión**: workflow `restauracion.yml`, con `workflow_dispatch` y además programado el primer lunes de cada mes; environment `restauracion`.
  1. Un servicio `postgres:16` en el propio runner, sin puertos publicados fuera del runner.
  2. Descarga del último `.dump.age` con el token de solo lectura y comprobación de su `.sha256`.
  3. Descifrado con la clave privada y `pg_restore`.
  4. `prisma migrate status` (el esquema debe coincidir con `main`).
  5. Consultas de verificación (`tests/validacion/restauracion.sql`). **Solo imprimen conteos y booleanos**, nunca filas:
     - usuarios por estado;
     - consentimientos;
     - integridad de las relaciones;
     - ninguna cuenta anonimizada con correo.
  6. Arranque de la API compilada en `127.0.0.1` con un `.env` temporal, y comprobación de `GET /health` y `GET /api/v1/carreras/opciones`.
  7. Reconciliación (FR-031) con `backend/scripts/reconciliar-eliminaciones.ts`:
     - anonimiza las cuentas `pendiente_eliminacion` con el plazo vencido (la misma lógica que `anonimizar-ahora`);
     - vuelve a aplicar las solicitudes de eliminación y anonimizaciones posteriores al respaldo, a partir de una lista de ids (sin datos personales).
     
     La lista sale de la base dañada si aún se puede leer o de los eventos `cuenta.eliminacion_solicitada` y `cuenta.anonimizada` de los logs. F02 añade esos dos eventos estructurados, que solo registran el `usuarioId`; hoy el worker solo registra conteos por lote.
  8. Duración de cada etapa y total (RTO del ensayo), y antigüedad del respaldo (RPO), en el resumen del job.
  9. Limpieza: el runner es efímero y además se borra el volcado descifrado.
- **Por qué**:
  - Cumple FR-031a: no toca staging ni producción y la base temporal desaparece con el runner.
  - **El repositorio es público y los logs de Actions también**: el workflow nunca imprime datos y **nunca sube el volcado como artefacto**.
- **RTO real**: el runbook describe la restauración en producción:
  1. crear un PostgreSQL nuevo en Railway;
  2. ejecutar `restaurar.sh` como **servicio temporal** con la imagen `respaldo` en el entorno `production` (red privada), con la clave privada como variable sellada temporal, y borrar el servicio y la variable al terminar;
  3. cambiar la referencia `DATABASE_URL`, redesplegar y reconciliar.
  
  Se estima en menos de 1 h. El ensayo mide la parte técnica, y el registro se guarda en `docs/operacion/restauraciones.md`.

## R-20 · Enmienda de la constitución (v1.1.0 → v1.2.0, MINOR)

Propuesta, que se aplica como tarea de F02 con su *Sync Impact Report*:

1. **Flujo de trabajo**:
   - Texto actual: "…con despliegue automático desde las ramas correspondientes."
   - Texto propuesto: "…Cada merge a `main` se despliega automáticamente en `staging` (con sus migraciones y una prueba de humo) y, solo si pasa, se promueve la misma versión a `producción`; si cualquier paso falla, producción conserva su versión."
2. **Principio IV y Restricciones Tecnológicas**:
   - "desplegada en Cloudflare Pages" → "publicada en Cloudflare Workers como archivos estáticos (Workers Static Assets)".
   - "Cloudflare R2 (almacenamiento de archivos)" → "Cloudflare R2 (almacenamiento de archivos y respaldos cifrados de la base de datos)".
3. **Principio IX**: sin cambios (se mantiene "SSL Full Strict").

**Por qué MINOR y no PATCH**: cambia el significado normativo del flujo de despliegue y una tecnología de la lista. No es MAJOR, porque no elimina ni contradice ningún principio.

## R-21 · Documentación

- **`docs/02-arquitectura-alto-nivel.md`**:
  - §5: diagrama con Workers en lugar de Pages, dominios `impulsov.com`, imagen `node:22-bookworm-slim`, respaldo hacia R2 y réplica de lectura marcada como futura;
  - §5.1: entornos con los dominios reales;
  - §8: DNS real, límite de peticiones según R-12 (que reemplaza "100 por minuto en `/auth/*`"), R2 para respaldos;
  - §9: pipeline real;
  - ADR-002, modificado (Workers en lugar de Pages);
  - ADR-010 nuevo (despliegue por imagen y promoción de staging a producción);
  - ADR-011 nuevo (Full strict con Railway y cabecera de origen).
- **`docs/operacion/`** (nuevo):
  - `runbook.md`: tareas del dueño de las cuentas marcadas **[DUEÑO]**, despliegue, reversión y respuesta a avisos;
  - `secretos.md`: inventario y rotación;
  - `respaldos.md` y `restauraciones.md`: procedimiento y registro de ensayos;
  - `migraciones.md`: regla de "expandir y luego contraer";
  - `costos.md`: estimación, costo medido y límites;
  - `carga-500.md`: resultados de la prueba de 500 usuarios.
- **`specs/001-auth-roles-consent/quickstart.md` §4.3**: se enlaza al procedimiento real de F02.

---

## Fuentes consultadas (2026-11-29)

- Cloudflare: [Static Assets](https://developers.cloudflare.com/workers/static-assets/), [Migrate from Pages to Workers](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/), [Workers Best Practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/), [Static assets headers](https://developers.cloudflare.com/workers/static-assets/headers/), [Origin Rules](https://developers.cloudflare.com/rules/origin-rules/), [Rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/), [Custom rules: Skip](https://developers.cloudflare.com/waf/custom-rules/skip/options/), [Protect forms (Free)](https://developers.cloudflare.com/use-cases/solutions/protect-sensitive-forms-fraud-abuse/), [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/).
- Railway: [Working with Domains](https://docs.railway.com/networking/domains/working-with-domains), [Troubleshooting SSL](https://docs.railway.com/networking/troubleshooting/ssl), [Serverless](https://docs.railway.com/deployments/serverless), [Cut Idle Costs with Serverless](https://docs.railway.com/guides/cut-idle-costs-serverless), [Private Registries](https://docs.railway.com/builds/private-registries), [Plans](https://docs.railway.com/pricing/plans), [Cost Control](https://docs.railway.com/pricing/cost-control), [Scaling](https://docs.railway.com/deployments/scaling), [Pre-deploy Command](https://docs.railway.com/deployments/pre-deploy-command), [Healthchecks](https://docs.railway.com/deployments/healthchecks), [Cron Jobs](https://docs.railway.com/reference/cron-jobs), [Manage Deployments (API)](https://docs.railway.com/integrations/api/manage-deployments), [Manage Services (API)](https://docs.railway.com/integrations/api/manage-services), [Public API](https://docs.railway.com/integrations/api), [CLI](https://docs.railway.com/reference/cli-api).
- Better Stack: [Check frequency](https://betterstack.com/docs/uptime/check-frequency/), [Uptime](https://betterstack.com/uptime).
