# Runbook de operación · Ruta Wari (`impulsov.com`)

Procedimientos para operar los entornos de staging y producción de F02 (infraestructura y despliegue). El diseño está en [specs/002-infra-despliegue/](../../specs/002-infra-despliegue/): [plan](../../specs/002-infra-despliegue/plan.md), [research](../../specs/002-infra-despliegue/research.md) y [contratos](../../specs/002-infra-despliegue/contracts/).

**Reglas que valen para todo el documento**
- **Nunca** pegues un secreto en un issue, un PR, un commit ni un log. El repositorio y sus logs de GitHub Actions son **públicos**.
- Los secretos viven solo en Railway (variables selladas), en los GitHub Environments, en Cloudflare y en Better Stack. Inventario: [secretos.md](./secretos.md).
- Staging tiene **solo datos sintéticos**: nunca se copian ni se restauran en él datos de producción.
- La prueba de carga y las pruebas que escriben datos **nunca** se ejecutan contra producción.

## Índice

1. [Tareas del dueño de las cuentas](#1-tareas-del-dueño-de-las-cuentas)
2. [Primer despliegue](#2-primer-despliegue)
3. [Operaciones puntuales](#3-operaciones-puntuales) (`railway ssh`)
4. [Despliegue continuo](#4-despliegue-continuo): cómo se despliega, reversión manual y despliegue de una versión concreta
5. [Qué hacer con un issue `despliegue-fallido`](#5-qué-hacer-con-un-issue-despliegue-fallido)
6. [Desafíos de Cloudflare a los runners](#6-desafíos-de-cloudflare-a-los-runners)
7. [Certificado de origen (526)](#7-certificado-de-origen-526)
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
   - `postgres`: plantilla de PostgreSQL de Railway con la imagen **16** fijada **antes del primer arranque**. Si el volumen llega a inicializarse con otra versión, `postgres` no arranca (ver [Primer despliegue](#2-primer-despliegue)).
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

> **Réplicas (resuelto en T031).** El panel guarda las réplicas en `multiRegionConfig` (`{"us-east4-…": {"numReplicas": 2}}`) y deja `numReplicas` vacío. `verificar` y `escalar` ya lo leen y lo escriben ahí. **No cambies las réplicas en Railway** para que coincidan con lo que diga un script: si hay una diferencia, avisa.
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

### [x] T037 · PR de prueba con un secreto falso

1. Crea una rama de prueba con un archivo temporal que contenga una clave falsa con formato real (por ejemplo, `AKIA` seguido de 16 caracteres).
2. Intenta hacer push.
   - Si la *push protection* de GitHub lo bloquea, ✅. Anótalo y permite el push solo para esta prueba, si GitHub lo ofrece.
3. Abre el PR y confirma que el job `secretos` de la CI **falla**.
4. Cierra el PR y borra la rama. La clave es falsa, así que no hay nada que rotar.

### [x] T041 · Protección de `main` y de los environments

1. En los environments `staging`, `production`, `restauracion` e `infra`, deja *Deployment branches* en solo `main`. `restauracion` se crea en T081: configúralo igual al crearlo.
2. Configura la *branch protection* de `main`:
   - todos los checks de la CI son obligatorios (incluido `secretos`);
   - activa "Require branches to be up to date before merging".
3. Con el agente, ejecuta la fila 5 del quickstart §9: la rotación de prueba de `ORIGEN_BORDE_SECRETO` en staging.

### [x] T042 · Validación de secretos (quickstart §9)

Hecha el 2026-12-01: las filas 1 a 5 conformes; resultado en `checklists/validacion-f02.md` §9.


1. En Railway, compara los valores de los secretos de `staging` y `production`: **ninguno** debe repetirse.
2. Anota el resultado de las filas 1 a 5 en `specs/002-infra-despliegue/checklists/validacion-f02.md`, **sin valores**.

### [x] T064 · Revisión del WAF y del origen

1. En Cloudflare, ve a *Security → WAF → Managed rules* y confirma que el *Cloudflare Free Managed Ruleset* está **activo**.
2. Confirma que *Bot Fight Mode* está **desactivado**: no se puede excluir con reglas y bloquearía la CI y la prueba de carga.
3. En Railway, confirma que el servicio `api` no tiene ningún dominio `*.up.railway.app`.

Hecho el 2026-12-11; registro en [validacion-f02.md](../../specs/002-infra-despliegue/checklists/validacion-f02.md) §4.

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

### [x] T102 · Prueba de carga de 500 usuarios

Hecha el 2026-12-12 ([run 48990906689](https://github.com/klissman1018/orientacion-vocacional-unsch/actions/runs/48990906689)): cumple SC-003. Resultados en [carga-500.md](carga-500.md).

Contra **staging**, nunca producción. El workflow `carga.yml` hace todo lo demás: crea la regla temporal del borde, aplica el perfil `loadtest` y las 2 réplicas, ejecuta k6 y restaura staging aunque algo falle. El significado de cada pieza está en [carga-500.md](carga-500.md).

**Una vez, antes de la primera ejecución**
1. **Token de WAF** (Cloudflare → *My Profile → API Tokens → Create Token → Custom*):
   - nombre `impulsov-carga-waf`;
   - permisos *Zone · WAF · Edit* y *Zone · Zone · Read*;
   - *Zone Resources*: solo `impulsov.com`;
   - TTL corto (hasta el día de la entrega).

   Guárdalo como secreto `CLOUDFLARE_WAF_TOKEN` en el environment `staging` de GitHub.
2. (Opcional) Copia el *Zone ID* (Cloudflare → `impulsov.com` → *Overview*, columna derecha) como **variable** `CLOUDFLARE_ZONA_ID` del environment `staging`.
3. Comprueba el gasto: Railway → *Usage* debe estar **por debajo de 12 USD**. El límite duro de 15 USD apagaría todos los servicios, también producción. Una ejecución cuesta centavos (≈ 0,3 USD por 2 h, R-18).

**Cada ejecución**
1. Acuerda una ventana en la que staging no se use. No debe coincidir con la sesión de usabilidad T166 de F01. Mientras dure la prueba no se despliega: `carga.yml` comparte el grupo de concurrencia con `deploy.yml`.
2. **Ensayo corto** (≈ 10 min): *Actions → Prueba de carga (staging) → Run workflow* con:
   - `confirmar=STAGING`, `max_vus=20`;
   - `rampa=30s`, `meseta=1m`, `bajada=10s`;
   - `tasa_catalogo=5`.

   Así se comprueba el recorrido completo: token, regla, variables, réplicas y restauración.
3. **Prueba real** (≈ 25–35 min): repite con los valores por defecto (`max_vus=500`).
4. Durante la prueba, mira:
   - en Railway, `api` → *Metrics* (CPU y memoria de las 2 réplicas);
   - en Cloudflare, *Security → Events*.

   Si aparecen *Block* o *Challenge* del DDoS L7 contra el runner, cancela la ejecución: la restauración corre igual. La alternativa es repartir la carga en varios runners (R-12).
5. Al terminar, el resumen de la ejecución debe mostrar en verde «Regla temporal borrada» y «Staging restaurado y verificado». Si no, ejecuta desde tu máquina (ventana de Railway con el *project token* de staging):
   ```powershell
   node infra/cloudflare/borde.mjs regla-carga borrar          # con $env:CLOUDFLARE_WAF_TOKEN
   node infra/railway/railway.mjs variables api NODE_ENV=production LOGIN_LOCK_DISABLED=false
   node infra/railway/railway.mjs escalar api 1
   node infra/railway/railway.mjs aplicar api
   node infra/railway/railway.mjs verificar
   ```
6. **Borra las cuentas `k6-*`** (el *project token* no sirve para `railway ssh`). En una ventana **sin** `RAILWAY_TOKEN` y con staging despierto:
   ```powershell
   Remove-Item Env:RAILWAY_TOKEN -ErrorAction SilentlyContinue
   railway ssh --service api --environment staging
   # dentro del contenedor:
   node dist/scripts/limpiar-usuarios-prueba.js --patron k6-               # solo cuenta
   node dist/scripts/limpiar-usuarios-prueba.js --patron k6- --confirmar
   node dist/scripts/limpiar-usuarios-prueba.js                            # cuenta las *@prueba.local que quedan
   exit
   ```
7. Descarga el artefacto `carga-staging-<sha>` y pasa los resultados a [carga-500.md](carga-500.md) y a `tests/k6/resultados/staging-500vu.txt` (T103).
8. Después de la entrega, borra el token `impulsov-carga-waf` en Cloudflare y el secreto en GitHub.

### [ ] T111 · Validación del runbook por otra persona

1. Una persona del equipo que no participó en F02 hace, solo con este runbook:
   - una **reversión manual**;
   - un **ensayo de restauración**.
2. Anota sus dudas y corrige este documento.

---

## 2. Primer despliegue

Cómo se pusieron en línea los dos entornos por primera vez (T031, 2026-11-30), a mano y desde la máquina del dueño. A partir de aquí despliega la CI (sección 4); este procedimiento sirve para reconstruir un entorno desde cero.

**Antes de empezar**
- El borde ya está aplicado (T030): DNS, certificados de `api*` en Railway y nube naranja.
- Herramientas: Docker, la CLI de Railway (`npm i -g @railway/cli`, `railway login` y una llave SSH registrada en Railway para `railway ssh`) y wrangler (dependencia de `frontend`).
- Un PAT *classic* de GitHub con `write:packages`, con **caducidad corta** (7 días), solo para `docker login ghcr.io`. Bórralo al terminar.
- Las variables se cargan en la sesión de PowerShell (`$env:CLAVE = '…'`), nunca en un archivo del repositorio. Usa **una ventana por entorno y herramienta**:

| Ventana | Variables |
|---|---|
| Railway | `RAILWAY_TOKEN` (*project token* del entorno), `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_API`, `RAILWAY_SERVICE_WORKER` |
| `railway ssh` | **ninguna**: con `RAILWAY_TOKEN` definido, la CLI usa el *project token* y `ssh` responde `Unauthorized`. Usa la sesión de `railway login` |
| Cloudflare | `CLOUDFLARE_API_TOKEN` (el del entorno) y `CLOUDFLARE_ACCOUNT_ID`. Ejecuta antes `npx wrangler logout` y `npx wrangler whoami`, que debe indicar que usas el token: si no, wrangler usa tu sesión OAuth y el token queda sin probar |

**Pasos**

1. **Imagen**, desde la raíz del repositorio y con el árbol limpio:
   ```powershell
   $sha = git rev-parse HEAD
   docker build --platform linux/amd64 -f backend/Dockerfile --build-arg APP_VERSION=$sha -t ghcr.io/klissman1018/orientacion-vocacional-unsch/api:$sha .
   docker push ghcr.io/klissman1018/orientacion-vocacional-unsch/api:$sha
   ```
   Anota el digest que devuelve el push (`digest: sha256:…`): los servicios se despliegan **por digest**, nunca por etiqueta. La primera vez, cambia el paquete a **público** en GitHub (*Packages → api → Package settings*): Railway lo descarga sin credenciales.
2. **Staging**, ventana Railway de staging:
   ```powershell
   node infra/railway/railway.mjs desplegar api ghcr.io/klissman1018/orientacion-vocacional-unsch/api@sha256:<digest>
   node infra/railway/railway.mjs desplegar worker ghcr.io/klissman1018/orientacion-vocacional-unsch/api@sha256:<digest>
   node infra/railway/railway.mjs verificar
   ```
   `desplegar api` también fija el comando previo (`node dist/scripts/migrar.js`). Si `api` falla, no despliegues `worker`.
3. **Seed de staging** (ventana `railway ssh`), con el administrador sintético que ya está en las variables de `api`:
   ```powershell
   railway ssh --service api --environment staging -- node dist/scripts/seed.js
   ```
   Salida esperada: `UNSCH, 31 carreras, 2 documento(s) legal(es) nuevo(s), administrador creado.` Es idempotente.
4. **Frontend de staging**, ventana Cloudflare de staging:
   ```powershell
   cd frontend
   $env:VITE_APP_VERSION = '<sha>'; npm run build
   npx wrangler deploy --env staging
   ```
   La misma compilación (`dist/`) se publica después en producción: no vuelvas a compilar entre los dos entornos.
5. **Producción**: repite los pasos 2 a 4 con las variables de producción, el administrador real y `npx wrangler deploy --env=""`.
6. **Comprobaciones**, en los dos entornos:
   - `https://api.impulsov.com/health` y `https://api-staging.impulsov.com/health` → `status: ok`, con `database` y `redis` en `up`;
   - `node tests/validacion/borde-f02.mjs` (producción) y `--base=https://staging.impulsov.com`: todo en verde;
   - `https://staging.impulsov.com` muestra la franja "Entorno de pruebas" y `https://impulsov.com` no.
7. Borra el PAT de GHCR y, si iniciaste sesión por OAuth, ejecuta `npx wrangler logout`.

**Problemas encontrados en el primer despliegue**

| Síntoma | Causa | Solución |
|---|---|---|
| El comando previo de `api` falla con `P1001` | PostgreSQL de staging (*Serverless*) estaba dormido | `migrar.js` reintenta solo P1001 durante 3 min (R-07). Si aun así falla, vuelve a ejecutar `desplegar api` |
| `postgres` no arranca: `This image runs PostgreSQL 16 but the data directory holds major version 18` | El volumen se inicializó con PostgreSQL 18 antes de fijar la imagen 16 | Solo si la base está **vacía** (primer despliegue): *Wipe Volume* y redespliegue de `postgres`. Con datos, **nunca**: restaura según [restauraciones.md](./restauraciones.md) |
| El healthcheck de `worker` falla | `PORT` no estaba definido en `worker`, así que `WORKER_HEALTH_PORT=${{PORT}}` no resolvía y el worker escuchaba en `3001` | `PORT=3001` en `worker` ([contrato §2](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md)) |
| `railway ssh` responde `Unauthorized` | `RAILWAY_TOKEN` está definido en la ventana | Ventana sin esa variable, con `railway login` |
| `verificar` dice `api.numReplicas` esperado 2, actual 1, con 2 réplicas en el panel | El panel guarda las réplicas en `multiRegionConfig` | Corregido: `verificar` y `escalar` usan `multiRegionConfig` (R-05). **No cambies las réplicas en el panel** para que coincidan |

---

## 3. Operaciones puntuales

La base de datos y Redis **no tienen acceso público** (TCP proxy desactivado). Por eso, las operaciones sobre los datos se ejecutan **dentro del contenedor `api`** del entorno: en la red privada y con sus variables (`DATABASE_URL` y `REDIS_URL`). `railway run` no sirve, porque ejecuta en tu máquina.

**Scripts disponibles en la imagen** (`backend/dist/scripts/`, compilados con `npm run build:scripts`):

| Script | Para qué | Entornos |
|---|---|---|
| `seed.js` | Universidad, carreras, documentos legales v1 y administrador inicial. Idempotente | los dos (primer despliegue) |
| `seed.js --solo-riasec` | Solo los pesos RIASEC de las carreras (`carrera_dimensiones`, F05b). No toca usuarios, consentimientos, carreras ni documentos, y no pide las variables del administrador. Idempotente | los dos |
| `publicar-documento-legal.js --tipo=… --archivo=…` | Publicar una versión nueva de los términos o la privacidad | los dos |
| `anonimizar-ahora.js [--vencer]` | Ejecutar ya la anonimización diaria | solo staging (se niega con `NODE_ENV=production`) |
| `limpiar-usuarios-prueba.js [--confirmar]` | Borrar cuentas `*@prueba.local` | solo staging (se niega con `NODE_ENV=production`) |

Todos aceptan `--ayuda`, que muestra su uso y no toca nada.

**Cómo ejecutarlos**

1. Instala la CLI de Railway en tu máquina (`npm i -g @railway/cli`), inicia sesión con `railway login` y registra una llave SSH en tu cuenta de Railway. Usa una ventana **sin** `RAILWAY_TOKEN`: con el *project token* definido, `railway ssh` responde `Unauthorized` (comprobado en T031).
2. Ejecuta el script en el contenedor del entorno:
   ```bash
   railway ssh --service api --environment staging -- node dist/scripts/seed.js --ayuda
   railway ssh --service api --environment production -- node dist/scripts/seed.js
   ```
   El directorio de trabajo del contenedor es `/app/backend`.
3. Revisa la salida. Los scripts solo imprimen conteos y mensajes: nunca correos, contraseñas ni filas.

**Si `railway ssh` no está disponible** (en T031 funcionó con `railway login`): usa un **comando puntual**.
1. En el entorno, crea un servicio temporal con la **misma imagen** (`…/api@sha256:<digest>` vigente) y las mismas variables por referencia (`${{api.DATABASE_URL}}`…).
2. Como comando de inicio, pon el del script (por ejemplo, `node dist/scripts/seed.js`) y la política de reinicio `NEVER`.
3. Despliégalo, revisa sus logs y **bórralo** al terminar.

**Prohibido**
- Abrir el TCP proxy de PostgreSQL o Redis para conectarte desde tu máquina.
- Ejecutar consultas que impriman datos personales en los logs (los de Railway se guardan 7 días).
- Usar los scripts de pruebas (`anonimizar-ahora`, `limpiar-usuarios-prueba`) en producción.

### 3.1 F05b: pasos manuales del test RIASEC (2026-12-12)

El pipeline solo aplica migraciones. Tras desplegar el PR #32 se ejecutaron a mano, primero en staging y luego en producción, en una ventana **sin** `RAILWAY_TOKEN`:

```powershell
Remove-Item Env:RAILWAY_TOKEN -ErrorAction SilentlyContinue
curl.exe -s https://api-staging.impulsov.com/health      # solo staging: despierta PostgreSQL

# 1. Pesos RIASEC de las carreras: solo escribe carrera_dimensiones (idempotente)
railway ssh --project 68d68ebc-daa2-4ea1-90bd-fba163e89127 --service api --environment <staging|production> -- node dist/scripts/seed.js --solo-riasec
#    Salida: "Perfiles RIASEC cargados: 31 carreras (186 pesos)."

# 2. Política de privacidad v2 (se niega si el contenido es igual a la última versión)
railway ssh --project 68d68ebc-daa2-4ea1-90bd-fba163e89127 --service api --environment <staging|production> -- node dist/scripts/publicar-documento-legal.js --tipo=privacidad --archivo=prisma/legal/privacidad-v2.md
```

3. **Purgar en Cloudflare** `/api/v1/documentos-legales/vigentes` (o esperar los 10 min de su caché): mientras tanto, la pantalla de aceptación ve la versión anterior.
4. **Verificar**: una cuenta adulta acepta la v2 sin casilla del tutor; una de 14 a 17 años debe marcarla; el test en `/test` muestra el resultado con 5 carreras.

**Resultado (2026-12-12):** hecho en los dos entornos, con la caché purgada. Staging: resultado SIE con 5 carreras. Producción (`impulsov.com/test`): resultado RSI, con aviso de empate y 5 carreras.

**Orden obligatorio:** publicar la v2 solo cuando el código de F05b ya esté en el entorno; con el código anterior, los menores la aceptarían sin la declaración del tutor (FR-012).

---

## 4. Despliegue continuo

### 4.1 Cómo se despliega

Cada merge a `main` ejecuta `.github/workflows/deploy.yml` (*Actions → Despliegue*). No hay pasos manuales:

| Job | Qué hace | Si falla |
|---|---|---|
| `construir` | Imagen `ghcr.io/klissman1018/orientacion-vocacional-unsch/api:<sha>` (API y worker) y bundle del frontend (`frontend-dist-<sha>`) | Nada cambia en ningún entorno |
| `staging` | Despierta staging, despliega `api` (con las migraciones), `worker` y frontend, y pasa el humo (k6 en modo completo y Playwright) | Producción intacta (`fallo-staging`) |
| `produccion` | Guarda las versiones vigentes, despliega la **misma** imagen y el **mismo** bundle, y comprueba (k6 en modo lectura y Playwright) | Vuelve sola a las versiones guardadas (`revertida`) |
| `avisar` | Solo si algo falló: abre o comenta el issue `despliegue-fallido` | — |

- Una sola ejecución a la vez: un merge durante un despliegue espera su turno (`concurrency: deploy`). GitHub guarda **solo una** ejecución en espera: si llegan tres merges seguidos, la del medio se cancela (*cancelled*) y se despliega la última, que ya contiene los cambios de la anterior. No es un fallo ni abre issue.
- Tras `wrangler deploy`, el paso "Esperar al frontend nuevo en el borde" (`infra/cloudflare/esperar-frontend.mjs`) espera a que el borde sirva exactamente el bundle publicado antes del humo. Unos instantes después de publicar, el borde puede mezclar versiones, y un *chunk* que aún no existe llega como HTML ("Failed to load module script … MIME type text/html"; despliegue #1, T051). Si ese paso agota sus 3 minutos, el problema es del borde, no del código: repite la ejecución.
- El resumen de cada job (*Summary* de la ejecución) muestra el resultado y la duración de cada paso, las versiones de producción **antes** (ids de Railway y del Worker) y la imagen desplegada. El total debe quedar por debajo de 15 min (SC-001).
- Resultados: `promovida`, `fallo-staging`, `fallo-previo` (falló al leer las versiones vigentes; producción intacta), `revertida` y `fallo-reversion` (requiere intervención).
- El humo de staging crea una cuenta `smoke-<sha>-…@prueba.local` por ejecución y solicita su eliminación: se anonimiza sola a los 7 días. Para borrarlas antes, `limpiar-usuarios-prueba.js --confirmar` en staging (§3).
- Las migraciones se aplican antes del código nuevo y **nunca se revierten**: deben seguir [migraciones.md](./migraciones.md).

### 4.2 Reversión manual (menos de 10 min)

Para volver a la versión anterior sin esperar a un despliegue nuevo (por ejemplo, ante un error que el humo no detecta). Revierte el **código**; el esquema se queda como está.

1. **Ids previos**: en el resumen del job `produccion` de la ejecución que desplegó la versión mala, la línea "Antes" da los ids de `api`, `worker` y el Worker. Si no la tienes: en Railway, *Deployments* de cada servicio (el último `SUCCESS` anterior); para el frontend, `npx wrangler deployments list --env=""`.
2. En las ventanas de Railway y de Cloudflare de **producción**, como en §2:
   ```powershell
   node infra/railway/railway.mjs revertir api <deploymentId de api>
   node infra/railway/railway.mjs revertir worker <deploymentId de worker>
   cd frontend; npx wrangler rollback <versionId> --env="" -y --message "reversión manual"
   ```
   En una terminal interactiva, `wrangler rollback` hace 2 preguntas aunque se use `-y` (el mensaje y la confirmación): pulsa Enter en cada una.
   Cada `revertir` espera `SUCCESS` (hasta 10 min). En staging, lo mismo con sus ids y `--env staging`.
3. **Comprueba**:
   ```powershell
   docker run --rm -v "${PWD}/tests/k6:/scripts:ro" grafana/k6:1.3.0 run /scripts/humo.js -e BASE_API=https://api.impulsov.com -e MODO=lectura
   cd frontend; $env:BASE_URL = 'https://impulsov.com'; $env:ENTORNO = 'produccion'; npx playwright test -c playwright.humo.config.ts
   ```
4. Abre un issue (o comenta el `despliegue-fallido` abierto) con qué se revirtió y por qué. El siguiente merge a `main` volverá a desplegar: corrige antes el problema.

### 4.3 Desplegar una versión concreta

*Actions → Despliegue → Run workflow* (desde `main`), con la entrada `sha`: el hash completo (40 caracteres). Sirve para volver a una versión buena conocida o para repetir un despliegue que falló por una causa externa (un corte de Railway o de Cloudflare).

- Un commit que **ya está en `main`** recorre el camino completo.
- Un commit de **otra rama** (una rama de prueba subida a GitHub) llega **solo a staging**: producción solo recibe lo que pasó por un PR con la CI. Al terminar, staging queda con esa versión: vuelve a desplegar el último commit de `main` para restaurarla.

- Recorre el mismo camino: construye la imagen de ese commit, staging, humo y producción.
- Las herramientas (`railway.mjs`, el humo) son las del `main` actual; el código desplegado es el del `sha`.
- La etiqueta `:main` de la imagen no se mueve.
- Si la versión es anterior a una migración, sigue funcionando sobre el esquema nuevo gracias a la regla de [migraciones.md](./migraciones.md).

---

## 5. Qué hacer con un issue `despliegue-fallido`

`deploy.yml` abre un issue con la etiqueta `despliegue-fallido` (o comenta el que ya está abierto) con el paso, el sha, el resultado y el enlace a la ejecución. Abre la ejecución y lee el paso fallido; los logs no tienen secretos ni datos.

| Resultado | Estado de producción | Qué hacer |
|---|---|---|
| `fallo-staging` | Intacta | Corrige en un PR. Si el fallo es de una migración, ver [migraciones.md](./migraciones.md); si el humo recibe 403 o una página de verificación, ver §6. Si fue algo externo (Railway, Cloudflare, GHCR), repite la ejecución (*Re-run failed jobs*) |
| `fallo-previo` | Intacta | Falló al leer las versiones vigentes: normalmente, un token de `production` caducado o sin permisos ([secretos.md](./secretos.md)). Corrígelo y repite la ejecución |
| `revertida` | Versión anterior, ya comprobada | `main` contiene el commit que falla en producción. Corrígelo con un PR nuevo o revierte el commit (`git revert`, también por PR). Si la causa fue `HUMO_FORZAR_FALLO`, borra esa variable del environment `production` |
| `fallo-reversion` | **Puede estar mezclada** (por ejemplo, la API nueva con el frontend anterior). Severidad alta | Actúa ya: reversión manual (§4.2) de lo que no volvió, comprueba, y avisa a quien use la aplicación si hubo errores visibles |

**Cuándo usar *Re-run failed jobs***: solo con `fallo-staging` o `fallo-previo`, cuando la causa fue externa (un corte de red, de Railway, de Cloudflare o de GHCR). Con `fallo-previo`, producción no cambió, y repetir el job vuelve a leer las versiones vigentes, que siguen siendo las buenas (despliegue #3, T051). **Nunca** con `revertida` ni con `fallo-reversion`: el job ya desplegó, así que al repetirlo leería como "vigente" la versión nueva, y una reversión posterior volvería a esa misma versión. En esos casos, sigue la tabla.

Cierra el issue cuando un despliegue posterior termine en `promovida`, con una línea sobre la causa y la solución. Mientras está abierto, los fallos siguientes se añaden como comentarios.

---

## 6. Desafíos de Cloudflare a los runners

El humo y la comprobación salen desde las IP de los runners de GitHub. Si Cloudflare las considera sospechosas, puede desafiarlas (R-09).

**Cómo reconocerlo**
- En k6 fallan a la vez **todos** los checks, incluido `health 200`.
- En Playwright, la página no tiene el `<h1>` esperado, y la captura del fallo muestra una página de verificación de Cloudflare.
- En Cloudflare, *Security → Events* muestra eventos *Managed Challenge* o *Block* para esas peticiones, con la regla o el producto que los causó (*Security Level*, reglas administradas, límite de peticiones).

**Solución: una regla *Skip* para la cabecera `x-humo`**
1. Genera un valor por entorno (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`) y guárdalo como secreto `CABECERA_HUMO` en los environments `staging` y `production` de GitHub. Desde entonces, el humo envía la cabecera `x-humo`.
2. Guarda los mismos valores en el environment `infra` como `CABECERA_HUMO_STAGING` y `CABECERA_HUMO_PROD`.
3. Añade a `infra/cloudflare/borde.json` una regla en la fase `http_request_firewall_custom`, con la acción `skip` (sobre el producto que desafiaba, por ejemplo `securityLevel`) y esta expresión:
   ```text
   (http.host in {"api-staging.impulsov.com" "staging.impulsov.com"} and any(http.request.headers["x-humo"][*] eq "${CABECERA_HUMO_STAGING}"))
   or (http.host in {"api.impulsov.com" "impulsov.com"} and any(http.request.headers["x-humo"][*] eq "${CABECERA_HUMO_PROD}"))
   ```
   Si el desafío venía del límite de peticiones, la regla salta también la fase `http_ratelimit`. Aplícala con `borde.mjs aplicar` (environment `infra`) y comprueba con `--verificar`.
4. Repite la ejecución fallida.

*Bot Fight Mode* está desactivado porque ninguna regla puede saltarlo (R-12): no lo actives. Si el campo de cabeceras no estuviera disponible en el plan gratuito, usa la regla por IP de R-12 solo durante la ejecución, nunca de forma permanente.

## 7. Certificado de origen (526)

Cloudflare se conecta a Railway en modo **Full (strict)**: exige que el certificado del origen sea válido para `api.impulsov.com` o `api-staging.impulsov.com`. Si Railway sirve otro certificado (su `*.up.railway.app` mientras reemite el de Let's Encrypt) o uno vencido, Cloudflare responde **526** y la API queda fuera de servicio para todos (R-11).

**Cómo te enteras**
- El monitor externo (Better Stack, R-15) avisa de un 526 en menos de 5 minutos.
- `verificar-borde.yml` (lunes, 07:00 en Lima) abre un issue `borde` si al certificado le quedan menos de 21 días o no vale para el nombre: normalmente **antes** del 526.
- A mano, sin tokens: `node infra/cloudflare/certificado-origen.mjs` (los dos hosts) o con un host como argumento. Se conecta directamente al destino de Railway con el SNI del host, como Cloudflare.

**Si quedan menos de 21 días, pero el certificado aún vale**
1. En Railway, *api → Settings → Networking*: comprueba que el dominio tiene la marca verde y no muestra errores. Railway renueva solo cuando faltan 30 días.
2. Si muestra un error de validación, reemite en nube gris (paso 3 del caso siguiente) en una ventana de bajo uso, antes de que venza. No hace falta la regla temporal: el certificado todavía vale.

**Si hay un 526 (o el certificado no vale para el nombre): reemitir**

Es un **incidente**: abre un issue con la etiqueta `incidente` y anota cada paso con su hora.

1. **Contingencia inmediata, solo para el host afectado**: en Cloudflare, *Rules → Configuration Rules → Create rule*:
   - nombre: `incidente-526-<host>`;
   - expresión: `http.host eq "<host afectado>"` (nunca toda la zona);
   - ajuste: *SSL* → **Full** (cifra, pero no valida el certificado del origen).

   La API vuelve a responder en uno o dos minutos. `borde.mjs --verificar` **no** ve esta regla (las Configuration Rules no están en `borde.json`): retirarla es un paso manual del final.
2. **Espera a que Railway reemita** el certificado. Con la regla en *Full*, la validación de Let's Encrypt atraviesa el borde sin problema (R-11). En Railway, *api → Settings → Networking*, espera la marca verde del dominio (de minutos a una hora) y comprueba:
   ```powershell
   node infra/cloudflare/certificado-origen.mjs <host afectado>
   ```
   Debe salir ✓.
3. **Último recurso, si en una hora no hay marca verde: reemitir en nube gris.** Esto **corta la API** del host mientras dure: sin Cloudflare nadie añade `X-Origen-Borde`, y la API responde 403 `origen_no_permitido` a todo. Hazlo en una ventana de bajo uso y avisa al equipo.
   1. Pon el registro en nube gris (solo DNS), con `CLOUDFLARE_BORDE_TOKEN`, `ORIGEN_BORDE_PROD` y `ORIGEN_BORDE_STAGING` en la ventana, como en el primer despliegue:
      ```powershell
      node infra/cloudflare/borde.mjs aplicar --sin-proxy=<host afectado>
      ```
   2. Espera la marca verde en Railway y comprueba con `certificado-origen.mjs` como en el paso 2.
   3. Vuelve a la nube naranja: `node infra/cloudflare/borde.mjs aplicar` (sin `--sin-proxy`).
4. **Retira la regla temporal** `incidente-526-<host>` de Configuration Rules en cuanto `certificado-origen.mjs` esté en verde, y confirma `node infra/cloudflare/borde.mjs --verificar` → "La zona coincide con borde.json".
5. Cierra el incidente con: hora del aviso, hora de la regla temporal, hora de la marca verde, hora de retirada de la regla y causa (si Railway la indica).

**Nunca**: dejar la zona entera en *Full*, dejar la regla temporal después del incidente ni desactivar el proxy de forma permanente. *Full (strict)* lo exigen la constitución (principio IX) y FR-022.
