# Secretos · inventario y rotación

Inventario de todos los secretos de Ruta Wari, cómo se rotan y qué hacer si uno se filtra. Desarrolla [contracts/variables-y-secretos.md](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md) §6 (US7, FR-030 a FR-033).

**Reglas**
- Aquí **nunca** se escriben valores: solo nombres, dónde viven, permisos y fechas.
- El repositorio y los logs de GitHub Actions son **públicos**. Un secreto pegado en un commit, un issue, un PR o un log se considera filtrado aunque se borre enseguida.
- Cada secreto tiene un valor **distinto por entorno**: staging y producción nunca comparten uno (FR-033).
- Los secretos aleatorios se generan con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` (64 caracteres).
- Las variables de Railway que son secretas se guardan como **selladas** (*sealed*): ni el panel las vuelve a mostrar.

## Índice

1. [Inventario](#1-inventario)
2. [Caducidades](#2-caducidades)
3. [Escaneo del repositorio](#3-escaneo-del-repositorio)
4. [Rotación, paso a paso](#4-rotación-paso-a-paso)
5. [Si se filtra un secreto](#5-si-se-filtra-un-secreto)

---

## 1. Inventario

### Railway (variables de servicio, por entorno)

| Secreto | Servicio | Propósito | Efecto de rotarlo | Frecuencia |
|---|---|---|---|---|
| `JWT_SECRET` | `api`, `worker` | Firma los access tokens | Los access tokens vigentes dejan de valer; la aplicación los renueva con el refresh token (opaco, no depende de este secreto) | Anual o ante sospecha |
| `ORIGEN_BORDE_SECRETO` | `api` | Prueba de que la petición viene del borde de Cloudflare (`X-Origen-Borde`) | Sin corte si se hace en dos pasos ([§4.2](#42-origen_borde_secreto-sin-corte)) | Anual |
| `METRICS_TOKEN` | `api` | Protege `/metrics` | Nada visible: nadie lo consulta de forma periódica todavía | Anual |
| `SENTRY_DSN` | `api`, `worker` | Envío de errores a Sentry (`impulsov-api`) | Nada visible; los errores del intervalo pueden perderse | Ante sospecha |
| `ADMIN_INICIAL_EMAIL` / `ADMIN_INICIAL_PASSWORD` | `api` | Solo los usa el seed para crear el primer administrador | Ninguno: el seed no vuelve a crear el administrador. La contraseña real se cambia en el primer ingreso | Tras el primer ingreso, cambiar la contraseña en la aplicación |
| `WORKER_HEARTBEAT_URL` | `worker` (production) | Heartbeat de Better Stack del worker | Nada visible si se cambia a la vez en Better Stack | Ante sospecha |
| Credenciales de `postgres` y `redis` | generadas por Railway | Conexión por la red privada; los servicios las usan **por referencia** (`${{postgres.DATABASE_URL}}`) | Las referencias se actualizan solas; hay que redesplegar los servicios que las usan | Ante sospecha |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | `respaldo` (production) | Escribir respaldos cifrados en R2 | El siguiente respaldo usa el token nuevo | Anual |
| `HEARTBEAT_URL` | `respaldo` (production) | Heartbeat de Better Stack del respaldo | Nada visible si se cambia a la vez en Better Stack | Ante sospecha |

### GitHub Environments (todos restringidos a `main`)

| Secreto | Environment | Propósito | Efecto de rotarlo | Frecuencia |
|---|---|---|---|---|
| `RAILWAY_TOKEN` | `staging`, `production` (uno por entorno) | `railway.mjs` en los workflows | Nada visible | Anual |
| `CLOUDFLARE_API_TOKEN` | `staging`, `production` (uno por entorno) | `wrangler deploy` y `rollback` del frontend | Nada visible | Anual (caducidad, [§2](#2-caducidades)) |
| `CLOUDFLARE_WAF_TOKEN` | `staging` | Regla temporal de la prueba de carga (`carga.yml`) | Nada visible | Anual |
| `CLOUDFLARE_BORDE_TOKEN` | `infra` | `borde.mjs aplicar` | Nada visible | Anual (caducidad) |
| `CLOUDFLARE_LECTURA_TOKEN` | `infra` | `borde.mjs --verificar` (`verificar-borde.yml`) | Nada visible | Anual (caducidad) |
| `ORIGEN_BORDE_PROD` / `ORIGEN_BORDE_STAGING` | `infra` | Valor que la *transform rule* pone en `X-Origen-Borde` | Ver [§4.2](#42-origen_borde_secreto-sin-corte) | Anual, con `ORIGEN_BORDE_SECRETO` |
| `R2_RESTAURACION_KEY_ID` / `R2_RESTAURACION_SECRET` | `restauracion` | Descargar respaldos (solo lectura) | Nada visible | Anual |
| `AGE_CLAVE_PRIVADA` | `restauracion` (y el gestor de contraseñas del dueño) | Descifrar respaldos | Ver [§4.5](#45-clave-de-age) | Ante sospecha |
| `SENTRY_AUTH_TOKEN` | repositorio | Subir *source maps* del frontend | Nada visible | Ante sospecha |

`VITE_SENTRY_DSN`, `CLOUDFLARE_ACCOUNT_ID`, los ids de Railway y la clave **pública** de age (`infra/respaldos/age-publica.txt`) **no** son secretos.

### Fuera de Railway y GitHub

| Secreto | Dónde | Notas |
|---|---|---|
| Valor de `X-Origen-Borde` | *Transform rules* de Cloudflare | Lo escribe `borde.mjs` desde `ORIGEN_BORDE_PROD` / `ORIGEN_BORDE_STAGING` |
| PAT de GitHub para GHCR | Solo en la máquina del dueño, **temporal** | Se creó para el primer despliegue (T031) con caducidad de 7 días y se borra al terminar. La CI publica con `GITHUB_TOKEN` |
| Sesión OAuth de wrangler y de la CLI de Railway | Máquina del dueño | `npx wrangler logout` / `railway logout` cuando no se usen |
| `.env` local | Máquina de cada desarrollador | Ignorado por git (`.gitignore`); solo valores de desarrollo, nunca los de staging o producción |

---

## 2. Caducidades

| Secreto | Dónde vive | Permisos | Creado | Caduca |
|---|---|---|---|---|
| `CLOUDFLARE_BORDE_TOKEN` | GitHub Environment `infra` | Zona `impulsov.com`: *Zone Settings*, *Zone WAF*, *Cache Rules*, *Transform Rules*, *Single Redirect* y *DNS* (edición) | 2026-11-30 (T024; renovado en T030, T041 y T056, 2026-12-02) | **Por confirmar** tras la renovación de T056 |
| `CLOUDFLARE_LECTURA_TOKEN` | GitHub Environment `infra` | Los mismos, en solo lectura | 2026-11-30 (T024; renovado en T030) | **2027-11-30** |
| `CLOUDFLARE_API_TOKEN` (staging) | GitHub Environment `staging` | Cuenta: *Workers Scripts* (edición). Zona `impulsov.com`: *Workers Routes* (edición), *Zone* (lectura) y *DNS* (edición) | 2026-11-30 (T024) | **2027-11-30** |
| `CLOUDFLARE_API_TOKEN` (production) | GitHub Environment `production` | Los mismos que el de staging, con un token distinto | 2026-11-30 (T024; renovado en T031) | **2027-11-30** |

**Antes de que caduquen** (por ejemplo, a principios de noviembre de 2027): sigue [§4.4](#44-tokens-de-cloudflare-railway-y-r2) y actualiza esta tabla.

---

## 3. Escaneo del repositorio

- **CI**: el job `secretos` de `.github/workflows/ci.yml` ejecuta gitleaks **8.30.1** (binario verificado con su SHA-256) sobre los commits de cada PR (`origin/main..HEAD`), con `--redact`. Si encuentra algo, el PR no se puede fusionar.
- **Configuración**: `.gitleaks.toml` = reglas por defecto + una *allowlist* de **valores exactos** de prueba (CI, pruebas de integración y la base local). Cada entrada explica por qué no es secreto. Nunca se añaden rutas ni patrones amplios.
- **GitHub**: *Secret Protection* (secret scanning) y *Push protection* activados en *Settings → Advanced Security* (gratuitos en un repositorio público). Comprobado en T037 (2026-11-30): un push con una clave AWS falsa fue rechazado con `GH013`. Si GitHub ofrece un enlace para "permitir" un secreto bloqueado, **no se usa**: se quita el secreto del commit.
- **Comprobación del job** (T037): un PR con un `generic-api-key` falso, que la push protection no bloquea, dejó `secretos` en rojo.

### Escaneo del historial completo (T036)

| Fecha | Versión | Commits | Resultado |
|---|---|---|---|
| 2026-11-30 | gitleaks 8.30.1, `gitleaks git --redact` | 55 (todo el historial de `002-infra-despliegue`, que contiene `main`) | Sin configuración: **2 hallazgos**, los dos valores de prueba (`JWT_SECRET` de `backend/test/setup-integracion.ts` y una contraseña inventada de `backend/src/shared/logger/redaccion.spec.ts`, commit `cdd8440`). Ningún secreto real: no hay nada que rotar. Se añadieron a `.gitleaks.toml`. Con la configuración: **0 hallazgos** |

Control: un archivo temporal con una clave `AKIA…` falsa fuera del repositorio **sí** se detecta con la misma configuración, así que la *allowlist* no oculta las reglas.

Para repetirlo en local (descarga el binario de la release y comprueba su suma con `gitleaks_<versión>_checksums.txt`):

```bash
gitleaks git --redact --no-banner --config .gitleaks.toml .
```

---

## 4. Rotación, paso a paso

**Antes de cualquier rotación**
- Elige un momento con poco uso (no en temporada de admisión) y avisa al equipo.
- Genera el valor nuevo en tu máquina y pégalo **solo** en el panel correspondiente. No lo guardes en archivos del repositorio.
- En Railway, cambiar una variable deja un cambio pendiente: aplícalo con **Deploy** y espera `SUCCESS` (o `node infra/railway/railway.mjs redesplegar <servicio>`).
- Al terminar, anota la fecha en este documento (sin el valor).

### 4.1 `JWT_SECRET`

1. Genera un valor nuevo, distinto en cada entorno.
2. En Railway, en el entorno elegido, cambia `JWT_SECRET` en `api` y pon el mismo valor en `worker`, que también lo exige al arrancar.
3. Aplica los cambios y espera `SUCCESS` en los dos servicios.
4. Comprueba `/health` del entorno e inicia sesión en la aplicación.
5. **Efecto**: los access tokens emitidos antes dejan de valer. Los refresh tokens son opacos (no dependen de `JWT_SECRET`), así que la aplicación renueva la sesión sola en la siguiente petición; no se pierden datos.

### 4.2 `ORIGEN_BORDE_SECRETO` (sin corte)

La API acepta **dos valores** separados por coma durante la transición. El orden importa: si Cloudflare envía el valor nuevo antes de que la API lo acepte, la API responde `403` a todo.

**Comprobación del borde.** `/health` **no sirve**: está exento de la comprobación para que el healthcheck de Railway funcione. Usa una petición que sí pasa por ella y que nunca se cachea:

```bash
# staging (en producción: api.impulsov.com y Origin: https://impulsov.com)
curl -s -o /dev/null -w "%{http_code}
" -X POST https://api-staging.impulsov.com/api/v1/auth/refresh -H "Origin: https://staging.impulsov.com"
```

`401` (no hay sesión) = el borde y la API se entienden. `403` = la API rechaza el valor de `X-Origen-Borde`.

1. Genera el valor nuevo **N** (al menos 32 caracteres). Llama **A** al actual.
2. **API acepta los dos**: en Railway, `api` del entorno, pon `ORIGEN_BORDE_SECRETO=A,N`. Aplica y espera `SUCCESS`.
3. Comprobación del borde → `401`.
4. **El borde envía el nuevo**: en el environment `infra` de GitHub, cambia `ORIGEN_BORDE_STAGING` (o `ORIGEN_BORDE_PROD`) a **N**. Aplica el borde con ese valor: `node infra/cloudflare/borde.mjs aplicar` con las variables de `infra` en la sesión (o el workflow del borde, cuando exista).

   > **Cuidado: `aplicar` escribe los dos valores a la vez.** Al rotar el de un entorno, la sesión necesita también el valor **vigente** del otro. Si ese otro valor no es exacto, ese entorno empieza a responder `403`. Por eso, **antes** de cambiar nada, carga en la sesión los dos valores vigentes y ejecuta `node infra/cloudflare/borde.mjs --verificar`: tiene que decir "La zona coincide con borde.json". Si informa una diferencia en la *transform rule* del otro entorno, el valor que tienes no es el vigente: **no apliques**. Después cambia solo la variable del entorno que rotas a **N** y ejecuta `aplicar`.
5. Comprobación del borde → `401`, y `node tests/validacion/borde-f02.mjs` (con `--base` para staging).
6. **API solo acepta el nuevo**: en Railway, `ORIGEN_BORDE_SECRETO=N`. Aplica y espera `SUCCESS`.
7. Comprobación del borde → `401`, y `borde.mjs --verificar` → "La zona coincide con borde.json".

Si en cualquier paso la comprobación da `403`, vuelve a poner `A,N` en la API: con los dos valores, el entorno responde mientras investigas.

### 4.3 Credenciales de `postgres` y `redis`

1. En Railway, en el servicio `postgres` (o `redis`) del entorno, regenera la contraseña desde sus variables.
2. Redespliega `postgres` (o `redis`) y después `api`, `worker` y, en producción, `respaldo`. Las referencias (`${{postgres.DATABASE_URL}}`) toman el valor nuevo al redesplegar.
3. Comprueba `/health` (`database` y `redis` en `up`).
4. **No** abras el TCP proxy para comprobarlo desde tu máquina.

### 4.4 Tokens de Cloudflare, Railway y R2

Para todos el patrón es el mismo: **crear el nuevo, sustituirlo, comprobarlo, revocar el anterior**.

1. Crea el token nuevo con **los mismos permisos** que el actual (ver [§1](#1-inventario) y el contrato §5):
   - Cloudflare: *My Profile → API Tokens*, con caducidad de un año;
   - Railway: *project token* del entorno (*Project Settings → Tokens*);
   - R2: token de API de R2 limitado al bucket `impulsov-respaldos` (lectura y escritura para `respaldo`, solo lectura para `restauracion`).
2. Sustitúyelo donde vive (GitHub Environment o variable de Railway).
3. Comprueba el uso real:
   - `CLOUDFLARE_API_TOKEN`: `npx wrangler whoami` con el token en la sesión (debe decir que usa un *API Token*), o el siguiente despliegue;
   - `CLOUDFLARE_BORDE_TOKEN` / `CLOUDFLARE_LECTURA_TOKEN`: `borde.mjs --verificar`;
   - `RAILWAY_TOKEN`: `node infra/railway/railway.mjs verificar`;
   - R2: el siguiente respaldo diario (heartbeat en verde) o el ensayo de restauración.
4. Revoca el token anterior.
5. Actualiza la tabla de [caducidades](#2-caducidades).

### 4.5 Clave de age

La clave pública cifra los respaldos y la privada los descifra. Los respaldos se conservan 30 días, así que la clave anterior tiene que seguir disponible ese tiempo.

1. Genera el par nuevo en tu máquina (`age-keygen -o nueva.txt`).
2. Guarda la clave **privada nueva** en tu gestor de contraseñas, junto a la anterior, sin borrar esta.
3. Sustituye `infra/respaldos/age-publica.txt` por la clave pública nueva (PR normal) y actualiza `AGE_RECIPIENT` en `respaldo`.
4. Cambia `AGE_CLAVE_PRIVADA` del environment `restauracion` por la nueva.
5. Durante **30 días**, para restaurar un respaldo anterior a la rotación usa la clave privada anterior desde tu gestor.
6. Pasados 30 días (ya no queda ningún respaldo cifrado con ella), borra la clave anterior del gestor.
7. Borra `nueva.txt` de tu disco.

### 4.6 `METRICS_TOKEN`, `SENTRY_DSN`, `SENTRY_AUTH_TOKEN` y heartbeats

1. Genera el valor nuevo en su origen: aleatorio para `METRICS_TOKEN`; nueva *client key* en Sentry; nuevo token de organización en Sentry; heartbeat nuevo en Better Stack.
2. Sustitúyelo en Railway o GitHub y aplica.
3. Revoca el anterior en su origen (Sentry, Better Stack).
4. Comprueba: un error de prueba llega a Sentry; el heartbeat sigue en verde.

---

## 5. Si se filtra un secreto

Se considera filtrado si apareció en el repositorio (aunque sea en una rama o un PR cerrado), en un log de Actions, en un issue, en un chat o en una captura, o si un token se usa desde donde no debería.

1. **Rotarlo ya**, según [§4](#4-rotación-paso-a-paso). Rotar es más importante que borrarlo: el valor ya es público.
2. **Revocar el anterior** en su origen (Cloudflare, Railway, R2, Sentry, Better Stack).
3. **Revisar el uso**: los logs de Railway (7 días), el *audit log* de Cloudflare y los despliegues recientes, buscando acciones que no hizo el equipo.
4. **Cerrar la vía de entrada**:
   - si llegó a un commit: el PR no se fusiona. **No** se reescribe el historial sin la aprobación del dueño; tras rotar, el valor ya no sirve;
   - si llegó a un log: borra la ejecución de Actions y corrige el paso que lo imprimió.
5. **Si era un valor de prueba** (no sirve en ningún entorno): no hay que rotar. Añádelo a `.gitleaks.toml` como **valor exacto**, con un comentario de por qué no es secreto.
6. **Registrar** el incidente en este documento: fecha, qué secreto (nombre, nunca el valor), cómo se filtró y qué se hizo.

### Rotaciones realizadas

| Fecha | Secreto | Entorno | Motivo | Resultado |
|---|---|---|---|---|
| 2026-11-30 | `ORIGEN_BORDE_SECRETO` / `ORIGEN_BORDE_STAGING` | staging | Prueba del procedimiento §4.2 (T041) | Sin 403 en ningún paso; `--verificar` final conforme |

### Incidentes

| Fecha | Secreto | Qué pasó | Acción |
|---|---|---|---|
| — | — | Ninguno registrado | — |
