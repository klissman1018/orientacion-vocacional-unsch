# Runbook de operación · Ruta Wari (`impulsov.com`)

Procedimientos para operar los entornos de staging y producción de F02 (infraestructura y despliegue). El diseño está en [specs/002-infra-despliegue/](../../specs/002-infra-despliegue/): [plan](../../specs/002-infra-despliegue/plan.md), [research](../../specs/002-infra-despliegue/research.md) y [contratos](../../specs/002-infra-despliegue/contracts/).

**Reglas que valen para todo el documento**
- **Nunca** pegues un secreto en un issue, un PR, un commit ni un log. El repositorio y sus logs de GitHub Actions son **públicos**.
- Los secretos viven solo en Railway (variables selladas), en los GitHub Environments, en Cloudflare y en Better Stack. Inventario: [secretos.md](./secretos.md).
- Staging tiene **solo datos sintéticos**: nunca se copian ni se restauran en él datos de producción.
- La prueba de carga y las pruebas que escriben datos **nunca** se ejecutan contra producción.

## Índice

1. [Tareas del dueño de las cuentas](#1-tareas-del-dueño-de-las-cuentas)
2. Primer despliegue: pendiente, T031
3. [Operaciones puntuales](#3-operaciones-puntuales) (`railway ssh`)
4. Cómo se despliega, reversión manual y despliegue de una versión concreta: pendiente, T050
5. Qué hacer con un issue `despliegue-fallido`: pendiente, T050
6. Desafíos de Cloudflare a los runners: pendiente, T050
7. Certificado de origen (error 526): pendiente, T068
8. Observabilidad (logs, métricas, avisos): pendiente, T092
9. Temporada de admisión: pendiente, T109
10. Documentos relacionados:
    - [secretos.md](./secretos.md): inventario y rotación (T040);
    - [migraciones.md](./migraciones.md): regla de "expandir y luego contraer" (T049);
    - [respaldos.md](./respaldos.md) y [restauraciones.md](./restauraciones.md) (T079);
    - [costos.md](./costos.md) (T106);
    - [carga-500.md](./carga-500.md) (T101).

Los documentos y secciones marcados como pendientes se escriben en la tarea indicada de [tasks.md](../../specs/002-infra-despliegue/tasks.md).

---

## 1. Tareas del dueño de las cuentas

Estas tareas **solo las puede hacer el dueño** de las cuentas: crean cuentas, tokens o dominios, o aprueban acciones con riesgo. Marca cada casilla aquí y avisa para marcar la tarea en `tasks.md`. Las capturas de pantalla son opcionales: si las guardas, que no muestren ningún valor secreto.

**Convenciones**
- **Entornos**: Railway y GitHub usan `production` y `staging`; Sentry y el frontend, `produccion` y `staging` ([contracts/variables-y-secretos.md §0](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md)).
- **Secretos aleatorios**: genéralos con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Usa un valor distinto por secreto y por entorno.

### [x] T005 · Cuentas

1. **Railway**:
   1. Contrata el plan **Hobby** (5 USD al mes con 5 USD de uso incluidos).
   2. En *Workspace → Usage*, configura los límites de uso:
      - **alerta por correo en 10 USD** (*custom email alert*);
      - **límite duro en 15 USD** (*hard limit*).
   3. Ten en cuenta que, al alcanzar el límite duro, Railway **apaga todos los servicios** hasta que lo subas. Revísalo antes de la temporada de admisión.
2. **Cloudflare**:
   1. Confirma que la zona `impulsov.com` está **activa**, con los nameservers de Cloudflare.
   2. Copia el **Account ID**, que no es secreto, para la variable `CLOUDFLARE_ACCOUNT_ID`.
3. **Sentry**:
   1. Crea la organización en el plan gratuito *Developer*.
   2. Crea dos proyectos: `impulsov-api` (Node / NestJS) e `impulsov-web` (React).
4. **Better Stack**: crea una cuenta gratuita (Uptime) con el **correo del equipo**, que es el que recibirá los avisos.
5. **GitHub**: en *Settings → Code security* del repositorio, activa *Secret scanning* y *Push protection*.

### [x] T006 · Proyecto de Railway y GitHub Environments

1. Crea el proyecto `impulsov` en la región **US East (Virginia)**, con los entornos `production` y `staging`.
2. En **cada** entorno, crea los servicios:
   - `api`: fuente imagen Docker. La imagen la publicará la CI; mientras tanto, puede quedar sin desplegar.
   - `worker`: la misma fuente que `api`.
   - `postgres`: plantilla de PostgreSQL de Railway con la imagen **16** fijada.
   - `redis`: plantilla de Redis de Railway.
3. En `postgres` y `redis` de los dos entornos, **desactiva el TCP proxy público**: la base y Redis solo se alcanzan por la red privada.
4. Crea un ***project token*** por entorno: uno con alcance `production` y otro con alcance `staging`.
5. En GitHub, en *Settings → Environments*, crea los environments `staging` y `production`. En cada uno:
   - *Deployment branches*: solo `main`;
   - secreto `RAILWAY_TOKEN`: el *project token* de ese entorno;
   - variables (no secretas): `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_API`, `RAILWAY_SERVICE_WORKER` y `CLOUDFLARE_ACCOUNT_ID`.

### [x] T022 · Dominios de la API en Railway

1. En el servicio `api` de `production`, añade el dominio propio `api.impulsov.com`. En el de `staging`, `api-staging.impulsov.com`.
2. **No** generes ningún dominio `*.up.railway.app`.
3. Copia el **destino del `CNAME`** y el **`TXT` de verificación** que muestra Railway y pásalos al agente para `infra/cloudflare/borde.json`. No son secretos.
4. No crees los registros a mano en Cloudflare: los aplica `borde.mjs` en T030, primero en nube gris.

### [x] T023 · Variables y configuración de `api` y `worker`

Sigue [contracts/variables-y-secretos.md §1–§2](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md).

1. **Secretos sellados**, distintos en cada entorno: `JWT_SECRET`, `ORIGEN_BORDE_SECRETO` (de 32 caracteres o más), `METRICS_TOKEN`, `ADMIN_INICIAL_EMAIL` y `ADMIN_INICIAL_PASSWORD`.
   - En staging, el administrador inicial es **sintético** (por ejemplo, `admin@staging.impulsov.com`).
2. **Variables no secretas** según la tabla del contrato, por ejemplo:
   - `CORS_ORIGINS`: `https://impulsov.com` en producción y `https://staging.impulsov.com` en staging;
   - `COOKIE_SECURE=true`;
   - `IP_CLIENTE_CABECERA=cf-connecting-ip`;
   - `PORT=3000` en `api`, en los dos entornos: es el puerto destino que se indicó a los dominios propios en T022;
   - `DATABASE_URL` y `REDIS_URL` como referencias con sus parámetros.
3. **Configuración de `api`**:
   - comando previo `node dist/scripts/migrar.js` (`prisma migrate deploy` que reintenta hasta 3 min si la base está dormida, P1001);
   - healthcheck `/health`;
   - réplicas: 2 en producción y 1 en staging;
   - reinicio `ON_FAILURE`.
4. **Configuración de `worker`**:
   - comando de inicio `node dist/worker.js`;
   - `PORT=3001` (sin él, el healthcheck falla: ver [contrato §2](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md)), `WORKER_HEALTH_PORT=${{PORT}}` y healthcheck `/health`;
   - en staging, `WORKER_REPOSO_MIN=15`.
5. Activa ***Serverless*** en los **cuatro** servicios de staging. En producción, en ninguno.
6. En GitHub, crea el environment `infra` (solo `main`) con los secretos `ORIGEN_BORDE_PROD` y `ORIGEN_BORDE_STAGING`, con los mismos valores que `ORIGEN_BORDE_SECRETO` de cada entorno.
7. Avisa al agente para ejecutar `node infra/railway/railway.mjs verificar`.

> **Pendiente (T031, paso 6).** En staging, `verificar` dio conforme. En producción informó `api.numReplicas` esperado 2, actual 1, aunque el panel muestra 2 réplicas en US East y no hay cambios pendientes. Probablemente el panel guarda las réplicas en `multiRegionConfig` y `verificar` lee `numReplicas`. En el primer despliegue se ejecuta `infra/railway/replicas-diagnostico.mjs` y, según el resultado, se corrigen `verificar` y `escalar`. **No cambies las réplicas en Railway** para que coincidan.
>
> Para ejecutar los scripts sin que el token salga de tu máquina: guarda las variables en un archivo fuera del repositorio (`CLAVE=valor`, UTF-8) y usa `node --env-file=<archivo> …`. Bórralo al terminar.

### [x] T024 · Tokens de Cloudflare

1. **`CLOUDFLARE_BORDE_TOKEN`** (environment `infra`):
   - permisos de edición sobre la zona `impulsov.com`: *Zone Settings*, *Zone WAF*, *Cache Rules*, *Transform Rules*, *Single Redirect* y *DNS*;
   - solo esa zona.
2. **`CLOUDFLARE_LECTURA_TOKEN`** (environment `infra`): los mismos permisos, en **solo lectura**.
3. **`CLOUDFLARE_API_TOKEN`**, uno distinto para `staging` y otro para `production`:
   - *Account → Workers Scripts: Edit*;
   - *Zone → Workers Routes: Edit*, *Zone: Read* y *DNS: Edit* en `impulsov.com`.
4. Si quieres, ponle una fecha de expiración a cada token (por ejemplo, un año) y anótala en [secretos.md](./secretos.md).

### [ ] T037 · PR de prueba con un secreto falso

1. Crea una rama de prueba con un archivo temporal que contenga una clave falsa con formato real (por ejemplo, `AKIA` seguido de 16 caracteres).
2. Intenta hacer push.
   - Si la *push protection* de GitHub lo bloquea, ✅. Anótalo y permite el push solo para esta prueba, si GitHub lo ofrece.
3. Abre el PR y confirma que el job `secretos` de la CI **falla**.
4. Cierra el PR y borra la rama. La clave es falsa, así que no hay nada que rotar.

### [ ] T041 · Protección de `main` y de los environments

1. En los environments `staging`, `production`, `restauracion` e `infra`, deja *Deployment branches* en solo `main`.
2. Configura la *branch protection* de `main`:
   - todos los checks de la CI son obligatorios (incluido `secretos`);
   - activa "Require branches to be up to date before merging".
3. Con el agente, ejecuta la fila 5 del quickstart §9: la rotación de prueba de `ORIGEN_BORDE_SECRETO` en staging.

### [ ] T042 · Validación de secretos (quickstart §9)

1. En Railway, compara los valores de los secretos de `staging` y `production`: **ninguno** debe repetirse.
2. Anota el resultado de las filas 1 a 5 en `specs/002-infra-despliegue/checklists/validacion-f02.md`, **sin valores**.

### [ ] T064 · Revisión del WAF y del origen

1. En Cloudflare, ve a *Security → WAF → Managed rules* y confirma que el *Cloudflare Free Managed Ruleset* está **activo**.
2. Confirma que *Bot Fight Mode* está **desactivado**: no se puede excluir con reglas y bloquearía la CI y la prueba de carga.
3. En Railway, confirma que el servicio `api` no tiene ningún dominio `*.up.railway.app`.

### [ ] T081 · Infraestructura de los respaldos

1. **R2**: crea el bucket privado `impulsov-respaldos`, sin acceso público, sin `r2.dev` y sin dominio propio.
2. **Ciclo de vida**: añade una regla que borre los objetos con prefijo `produccion/` a los **30 días**.
3. **Tokens de R2**:
   - **lectura y escritura de objetos**, solo en ese bucket: para Railway (servicio `respaldo`);
   - **solo lectura de objetos**, solo en ese bucket: para el GitHub Environment `restauracion` (`R2_RESTAURACION_KEY_ID` y `R2_RESTAURACION_SECRET`).
4. **Claves de cifrado** con [age](https://age-encryption.org): `age-keygen -o clave-respaldos.txt`.
   1. Copia la línea `# public key: age1…` al agente para `infra/respaldos/age-publica.txt`. Es pública.
   2. Guarda la clave privada en tu gestor de contraseñas y como secreto `AGE_CLAVE_PRIVADA` del environment `restauracion` (solo `main`).
   3. **Borra** el archivo local. Sin la clave privada, los respaldos no se pueden leer.
5. **Better Stack**: crea un *heartbeat* "Respaldo diario", con periodo de 24 h y 2 h de gracia. Copia su URL, que es secreta.
6. **Railway**: crea en `production` el servicio cron `respaldo` (imagen de respaldo, programación `0 8 * * *`) con las variables de [contracts/variables-y-secretos.md §4](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md).

### [ ] T090 · Better Stack

1. Crea el monitor `https://impulsov.com`:
   - con la palabra clave "Ruta Wari";
   - comprobación cada 3 min.
2. Crea el monitor `https://api.impulsov.com/health`:
   - debe responder 200 y contener `"status":"ok"`.
3. Crea el *heartbeat* "Worker producción":
   - periodo de 5 min y aviso a los 10 min sin señal;
   - pon su URL en `WORKER_HEARTBEAT_URL` del `worker` de **producción** en Railway.
4. Configura los avisos por **correo del equipo**, también cuando el servicio se recupera.
5. Crea la **página de estado** pública de producción con la aplicación, la API y el worker.

### [ ] T091 · Sentry

1. Carga en Railway, en los dos entornos:
   - `SENTRY_DSN` (del proyecto `impulsov-api`);
   - `SENTRY_ENVIRONMENT` (`produccion` o `staging`).
2. Carga en GitHub (repositorio):
   - la variable `VITE_SENTRY_DSN` (DSN de `impulsov-web`, que es público);
   - el secreto `SENTRY_AUTH_TOKEN` (solo para subir *source maps* a `impulsov-web`).
3. En Sentry:
   - activa las alertas por correo para los errores nuevos de `produccion`;
   - activa el *Data Scrubbing* del servidor en los dos proyectos.

### [ ] T093 · Simulación de caída

En una ventana de bajo uso acordada con el equipo, ejecuta el paso 1 de §8 del quickstart y confirma que el aviso llega por correo en menos de 5 minutos.

### [ ] T102 · Prueba de carga de 500 usuarios

1. Acuerda una ventana en la que staging no se use. No debe coincidir con la sesión de usabilidad T166 de F01.
2. Lanza `carga.yml` con `max_vus=500`.
3. Al terminar, confirma que staging volvió a su configuración normal.

### [ ] T111 · Validación del runbook por otra persona

1. Una persona del equipo que no participó en F02 hace, solo con este runbook:
   - una **reversión manual**;
   - un **ensayo de restauración**.
2. Anota sus dudas y corrige este documento.

---

## 3. Operaciones puntuales

La base de datos y Redis **no tienen acceso público** (TCP proxy desactivado). Por eso, las operaciones sobre los datos se ejecutan **dentro del contenedor `api`** del entorno: en la red privada y con sus variables (`DATABASE_URL` y `REDIS_URL`). `railway run` no sirve, porque ejecuta en tu máquina.

**Scripts disponibles en la imagen** (`backend/dist/scripts/`, compilados con `npm run build:scripts`):

| Script | Para qué | Entornos |
|---|---|---|
| `seed.js` | Universidad, carreras, documentos legales v1 y administrador inicial. Idempotente | los dos (primer despliegue) |
| `publicar-documento-legal.js --tipo=… --archivo=…` | Publicar una versión nueva de los términos o la privacidad | los dos |
| `anonimizar-ahora.js [--vencer]` | Ejecutar ya la anonimización diaria | solo staging (se niega con `NODE_ENV=production`) |
| `limpiar-usuarios-prueba.js [--confirmar]` | Borrar cuentas `*@prueba.local` | solo staging (se niega con `NODE_ENV=production`) |

Todos aceptan `--ayuda`, que muestra su uso y no toca nada.

**Cómo ejecutarlos**

1. Instala la CLI de Railway en tu máquina (`npm i -g @railway/cli`) e inicia sesión con `railway login`, o exporta el *project token* del entorno en `RAILWAY_TOKEN` (sin pegarlo en ningún sitio compartido).
2. Ejecuta el script en el contenedor del entorno:
   ```bash
   railway ssh --service api --environment staging -- node dist/scripts/seed.js --ayuda
   railway ssh --service api --environment production -- node dist/scripts/seed.js
   ```
   El directorio de trabajo del contenedor es `/app/backend`.
3. Revisa la salida. Los scripts solo imprimen conteos y mensajes: nunca correos, contraseñas ni filas.

**Si `railway ssh` no funciona con el token** (se comprueba en el primer despliegue, T031): usa un **comando puntual**.
1. En el entorno, crea un servicio temporal con la **misma imagen** (`…/api@sha256:<digest>` vigente) y las mismas variables por referencia (`${{api.DATABASE_URL}}`…).
2. Como comando de inicio, pon el del script (por ejemplo, `node dist/scripts/seed.js`) y la política de reinicio `NEVER`.
3. Despliégalo, revisa sus logs y **bórralo** al terminar.

**Prohibido**
- Abrir el TCP proxy de PostgreSQL o Redis para conectarte desde tu máquina.
- Ejecutar consultas que impriman datos personales en los logs (los de Railway se guardan 7 días).
- Usar los scripts de pruebas (`anonimizar-ahora`, `limpiar-usuarios-prueba`) en producción.
