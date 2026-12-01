# Contrato: variables de entorno e inventario de secretos

## 0. Nombres canónicos de los entornos

Cada sistema usa su propio nombre, y las reglas de configuración comparan el valor **exacto**:

| Sistema | Producción | Staging |
|---|---|---|
| Railway (entorno) | `production` | `staging` |
| GitHub Environments | `production` | `staging` |
| `NODE_ENV` de la API | `production` | `production` (`loadtest` en la prueba de carga) |
| `SENTRY_ENVIRONMENT` y `entorno.ts` del frontend | `produccion` | `staging` |
| `ENTORNO` del humo (`humo.spec.ts`) | `produccion` | `staging` |
| Workers de Cloudflare | `impulsov` | `impulsov-staging` |
| Texto y documentación | producción | staging |

🔒 = secreto: variable sellada en Railway o secreto de un GitHub Environment. Los valores **nunca** van al repositorio. Cada entorno tiene valores propios y distintos (FR-033). En Railway, `${{servicio.VAR}}` es una referencia entre servicios.

## 1. Railway · servicio `api`

| Variable | production | staging | Notas |
|---|---|---|---|
| `NODE_ENV` | `production` | `production` (`loadtest` solo en `carga.yml`) | |
| `PORT` | `3000` | `3000` | fijo: es el puerto destino de los dominios propios en Railway (T022); si cambia, hay que cambiarlo también en el dominio |
| `APP_VERSION` | se fija en la imagen | igual | `ARG` de compilación (SHA) |
| `DATABASE_URL` | `${{postgres.DATABASE_URL}}?connection_limit=10` | `…?connection_limit=5` | red privada |
| `REDIS_URL` | `${{redis.REDIS_URL}}?family=0` | igual | IPv4/IPv6 en la red privada |
| `JWT_SECRET` 🔒 | 64 bytes aleatorios | otro valor | rotarlo cierra todas las sesiones |
| `COOKIE_SECURE` | `true` | `true` | obligatorio en producción (F01, T165) |
| `CORS_ORIGINS` | `https://impulsov.com` | `https://staging.impulsov.com` | |
| `ORIGEN_BORDE_SECRETO` 🔒 | ≥ 32 caracteres | otro valor | igual al de la *transform rule*; admite `valor1,valor2` durante la rotación |
| `IP_CLIENTE_CABECERA` | `cf-connecting-ip` | `cf-connecting-ip` | solo vale con un origen de borde válido |
| `TRUST_PROXY_HOPS` | `0` | `0` | se usa solo en local y con `replicas` |
| `LOGIN_LOCK_DISABLED` | `false` | `false` (`true` solo con `NODE_ENV=loadtest`) | |
| `BCRYPT_COST` | `12` | `12` | no se baja nunca (principio IX) |
| `LIMITE_REGISTRO_IP_MIN` | `60` | `60` | registros por minuto por IP en la API (antes 10 fijo; R-12) |
| `SENTRY_DSN` 🔒 | DSN de `impulsov-api` | igual | el entorno se etiqueta con `SENTRY_ENVIRONMENT` |
| `SENTRY_ENVIRONMENT` | `produccion` | `staging` | |
| `METRICS_TOKEN` 🔒 | aleatorio | otro valor | |
| `SWAGGER_HABILITADO` | `false` | `true` | staging no se indexa; `/api/docs` se bloquea en producción |
| `UNIVERSIDAD_POR_DEFECTO` | `unsch` | `unsch` | |
| `ADMIN_INICIAL_EMAIL` / `ADMIN_INICIAL_PASSWORD` 🔒 | del administrador real | administrador sintético | solo los usa el seed; la contraseña se cambia en el primer ingreso |
| `UV_THREADPOOL_SIZE` | `8` (en la imagen) | igual | igual a las vCPU si se cambian los recursos |

**Configuración del servicio** (no son variables):

| Ajuste | production | staging |
|---|---|---|
| Fuente | `…/api@sha256:<digest>` | igual |
| Comando previo | `node dist/scripts/migrar.js` (`prisma migrate deploy` con reintento de P1001, ver R-07) | igual |
| Healthcheck | `/health`, 120 s | igual |
| Réplicas | 2 | 1 |
| *Serverless* | no | sí |
| Reinicio | `ON_FAILURE` (5) | igual |
| Dominio | `api.impulsov.com` | `api-staging.impulsov.com` |
| Dominio `*.up.railway.app` | ninguno | ninguno |

## 2. Railway · servicio `worker`

Las mismas variables que `api` (con referencias compartidas), excepto:

| Variable / ajuste | production | staging |
|---|---|---|
| Comando de inicio | `node dist/worker.js` | igual |
| `PORT` | `3001` | igual |
| `WORKER_HEALTH_PORT` | `${{PORT}}` | igual |
| Healthcheck | `/health` | igual |
| `WORKER_REPOSO_MIN` | (vacío: nunca sale) | `15` |
| `WORKER_HEARTBEAT_URL` 🔒 | URL del heartbeat del worker en Better Stack | (vacío: sin heartbeat) |
| *Serverless* | no | sí |
| Reinicio | `ON_FAILURE` | `ON_FAILURE` (la salida 0 por inactividad no reinicia) |
| Dominio público | ninguno | ninguno |
| `DATABASE_URL` | `…?connection_limit=5` | `…?connection_limit=3` |

> **`PORT` en el worker (T031).** En el primer despliegue de staging, el worker (sin dominio) no tenía `PORT` definido: `${{PORT}}` no resolvía, el worker escuchó en su valor por defecto (`3001`) y el healthcheck de Railway miró otro puerto y falló. Por eso `PORT=3001` se declara explícitamente en `worker`, en los dos entornos.

## 3. Railway · `postgres` y `redis`

- Plantillas de Railway: PostgreSQL **16** (imagen fijada) y Redis 7, con volumen.
- **TCP proxy público desactivado** en los dos entornos.
- Credenciales generadas por Railway (🔒) y consumidas solo por referencia.
- *Serverless* en staging.

## 4. Railway · `respaldo` (solo production)

| Variable | Valor |
|---|---|
| Fuente | `…/respaldo@sha256:<digest>` |
| Programación (cron) | `0 8 * * *` |
| `DATABASE_URL` | `${{postgres.DATABASE_URL}}` |
| `AGE_RECIPIENT` | contenido de `infra/respaldos/age-publica.txt` (público) |
| `R2_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
| `R2_BUCKET` | `impulsov-respaldos` |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` 🔒 | token de R2 de **lectura y escritura de objetos, solo ese bucket** |
| `HEARTBEAT_URL` 🔒 | URL del heartbeat de Better Stack |

## 5. GitHub Environments

Todos restringidos a la rama `main` (*deployment branch policy*).

| Environment | Secreto / variable | Para qué | Alcance mínimo |
|---|---|---|---|
| `staging` | `RAILWAY_TOKEN` 🔒 | `railway.mjs` | *project token* del entorno staging |
| `staging` | `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_API`, `RAILWAY_SERVICE_WORKER` (variables) | ids | — |
| `staging` | `CLOUDFLARE_API_TOKEN` 🔒 | `wrangler deploy --env staging` | *Workers Scripts: Edit* (cuenta), *Workers Routes: Edit*, *Zone: Read*, *DNS: Edit* (zona `impulsov.com`) |
| `staging` | `CLOUDFLARE_ACCOUNT_ID` (variable) | wrangler | — |
| `staging` | `CLOUDFLARE_WAF_TOKEN` 🔒 | regla temporal de `carga.yml` | *Zone WAF: Edit* (`impulsov.com`) |
| `staging`, `production` | `CABECERA_HUMO` 🔒 (opcional) | cabecera `x-humo` del humo de `deploy.yml`, solo si Cloudflare desafía a los runners (R-09); vacío, no se envía | — |
| `production` | `HUMO_FORZAR_FALLO` (variable, normalmente sin definir) | `1` hace fallar la comprobación de producción para probar la reversión (quickstart §3 fila 6); se borra al terminar | — |
| `production` | `RAILWAY_TOKEN` 🔒 | `railway.mjs` | *project token* del entorno production |
| `production` | ids de Railway (variables) | — | — |
| `production` | `CLOUDFLARE_API_TOKEN` 🔒 | `wrangler deploy` y `rollback` | igual que en staging (otro token) |
| `restauracion` | `R2_RESTAURACION_KEY_ID` / `R2_RESTAURACION_SECRET` 🔒 | descargar respaldos | R2 **solo lectura**, bucket `impulsov-respaldos` |
| `restauracion` | `AGE_CLAVE_PRIVADA` 🔒 | descifrar | — |
| `infra` | `CLOUDFLARE_BORDE_TOKEN` 🔒 | `borde.mjs aplicar` | *Zone Settings, Zone WAF, Cache Rules, Transform Rules, Single Redirect, DNS: Edit* (solo `impulsov.com`) |
| `infra` | `CLOUDFLARE_LECTURA_TOKEN` 🔒 | `verificar-borde.yml` | los mismos permisos, **solo lectura** |
| `infra` | `ORIGEN_BORDE_PROD` / `ORIGEN_BORDE_STAGING` 🔒 | valores de las *transform rules* | — |
| (repositorio) | `SENTRY_AUTH_TOKEN` 🔒 | subir *source maps* en `construir` | *project:releases* del proyecto `impulsov-web` |
| (repositorio) | `VITE_SENTRY_DSN` (variable, pública) | SDK del frontend | — |

## 6. Inventario y rotación (resumen)

| Secreto | Dónde | Efecto de rotarlo | Frecuencia sugerida |
|---|---|---|---|
| `JWT_SECRET` (por entorno) | Railway | Invalida los access tokens; los usuarios vuelven a iniciar sesión | Ante sospecha o anual |
| `ORIGEN_BORDE_SECRETO` / transform rule | Railway + Cloudflare (`infra`) | Sin corte si se hace en 2 pasos (la API acepta dos valores) | Anual |
| Credenciales de Postgres y Redis | Railway (generadas) | Se regeneran en Railway; las referencias se actualizan solas; redesplegar | Ante sospecha |
| Tokens de Railway (por entorno) | GitHub | Nada visible | Anual |
| Tokens de Cloudflare | GitHub | Nada visible | Anual |
| Tokens de R2 (escritura y lectura) | Railway / GitHub | El respaldo siguiente usa el nuevo | Anual |
| Clave de age | Repositorio (pública) + gestor del dueño y GitHub (privada) | Los respaldos nuevos usan la clave nueva; **la anterior se conserva 30 días** para leer los respaldos que aún existen | Ante sospecha |
| `SENTRY_DSN` / `SENTRY_AUTH_TOKEN` | Railway / GitHub | Nada visible | Ante sospecha |
| `METRICS_TOKEN` | Railway | Nada visible (nadie consulta todavía) | Anual |
| `HEARTBEAT_URL` | Railway | Nada visible | Ante sospecha |

El procedimiento detallado va en `docs/operacion/secretos.md`.

## 7. Reglas de arranque de la API (amplían T165 de F01)

- Con `NODE_ENV=production`:
  - `ORIGEN_BORDE_SECRETO` es obligatorio y cada valor debe tener al menos 32 caracteres;
  - `IP_CLIENTE_CABECERA` debe estar definida.
- `IP_CLIENTE_CABECERA` sin `ORIGEN_BORDE_SECRETO` → error. Confiar en una cabecera que cualquiera puede enviar permitiría falsear la IP del cliente.
- `WORKER_REPOSO_MIN` solo se acepta si `SENTRY_ENVIRONMENT` no es `produccion`.
