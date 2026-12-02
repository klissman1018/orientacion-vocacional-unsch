# Contrato: workflows de GitHub Actions

Todos los workflows fijan sus acciones a una versión, declaran `permissions` mínimos y **nunca imprimen datos ni secretos**: el repositorio es público y sus logs también. Los secretos se leen de los GitHub Environments de [variables-y-secretos.md](./variables-y-secretos.md).

## `ci.yml` (modificado)

- **Disparador**: `pull_request` hacia `main` (sin cambios).
- **Job nuevo `secretos`**: `gitleaks git --redact --log-opts="origin/main..HEAD"` con `.gitleaks.toml`. Falla si encuentra un secreto, y `main` lo exige como *required check* (FR-034).
- **Jobs existentes**: lint, unit, integration, build y E2E, sin cambios, salvo que `unit` ejecuta además `npm run test:infra` (pruebas de `infra/**/*.test.mjs`, con la red simulada; en el mismo job para no cambiar los checks obligatorios). `main` exige todos y "branches up to date" (tarea **[DUEÑO]**: *branch protection*).

## `deploy.yml` (nuevo)

- **Disparadores**:
  - `push` a `main`;
  - `workflow_dispatch` con la entrada `sha` (despliegue manual de una versión concreta, FR-015).
- **Concurrencia**: `group: deploy`, `cancel-in-progress: false`.
- **Permisos**: `contents: read`, `packages: write` (solo `construir`), `issues: write` (solo `avisar`).
- **Implementación (T046–T048)**:
  - `workflow_dispatch` admite un sha de 40 caracteres. Si está en `main` (`git merge-base --is-ancestor`), recorre el camino completo; si no (una rama de prueba, quickstart §3 filas 3, 4, 5 y 9), **solo se despliega en staging** y el job `produccion` se omite. Así se validan los fallos sin fusionar código roto ni saltar la protección de `main`. La etiqueta `:main` solo se mueve con `push`.
  - La imagen es un único manifiesto `linux/amd64` sin atestaciones (`provenance: false`), para que Railway la descargue por digest.
  - `staging` y `produccion` usan las herramientas (`railway.mjs`, el humo, `wrangler.jsonc`) del commit de la ejecución, y la imagen y el bundle de `construir`.
  - Humo y comprobación: k6 en `grafana/k6:1.3.0` y Playwright en `mcr.microsoft.com/playwright:v1.65.1-noble` (la misma versión que `@playwright/test`).
  - El id de la versión vigente del Worker se lee con `wrangler deployments status --json`, que no imprime el autor.
  - Tras cada `wrangler deploy`, `infra/cloudflare/esperar-frontend.mjs <base> frontend/dist` espera (hasta 3 min) tres comprobaciones seguidas en las que `GET /` es el `index.html` de `dist/` y cada archivo de `dist/assets/` responde 200 y no es HTML; tras `wrangler rollback`, `--indice` espera a que `/` vuelva a ser el `index.html` que servía producción antes de desplegar (se guarda en el paso de versiones vigentes) y a que respondan los `/assets/` que enlaza. Antes se esperaba a que `/` dejara de servir el bundle retirado (`--retirada`), lo que nunca ocurre si las dos versiones tienen el mismo bundle: en el despliegue #11 (T051, el mismo commit dos veces) la reversión terminó en `fallo-reversion` por eso. Motivo: en el despliegue #1 (T051) el humo de staging recibió HTML en lugar de un *chunk* justo después de publicar (mezcla de versiones en el borde, con el *fallback* de SPA para las rutas inexistentes).
  - Los jobs instalan solo el workspace `frontend` y sin scripts (`npm ci --ignore-scripts --workspace frontend`, hasta 3 intentos): no necesitan Prisma ni el backend, y el `postinstall` de `@prisma/engines` descarga sin reintentos (despliegue #3, T051). La imagen Docker tiene su propio `npm ci`.
  - Si el humo o la comprobación fallan, se suben sus trazas de Playwright como artefacto (14 días; páginas públicas sin sesión).
  - La reversión solo vuelve lo que llegó a cambiar: la API si su paso se ejecutó, y el worker y el frontend si su paso se ejecutó. La comprobación posterior no aplica `HUMO_FORZAR_FALLO`.
  - Resultado `fallo-previo` ([data-model §4](../data-model.md)): falla al leer las versiones vigentes, antes de tocar producción.

| Job | Environment | Necesita | Pasos y criterio de éxito |
|---|---|---|---|
| `construir` | — | — | 1. `docker/build-push-action` con `backend/Dockerfile`, contexto `.`, `build-args: APP_VERSION=<sha>`, caché `gha`, etiquetas `:<sha>` y `:main` → salida `digest`. 2. `npm ci` + `vite build` (`VITE_APP_VERSION=<sha>`, `VITE_SENTRY_DSN`) → artefacto `frontend-dist-<sha>`; subida de *source maps* a Sentry y borrado de los `.map` del bundle. |
| `staging` | `staging` | `construir` | 1. `railway.mjs despertar` (reintenta `GET https://api-staging…/health` hasta 3 min; el 502 de arranque en frío se tolera). 2. `railway.mjs desplegar api <digest>` → espera `SUCCESS` (incluye el comando previo con las migraciones y el healthcheck). 3. En paralelo: `railway.mjs desplegar worker <digest>` → `SUCCESS`; `wrangler deploy --env staging` con el artefacto. 4. Humo: `k6 run tests/k6/humo.js -e BASE_API=https://api-staging.impulsov.com -e MODO=completo` y `playwright test e2e/humo.spec.ts` con `BASE_URL=https://staging.impulsov.com`, `ENTORNO=staging`. |
| `produccion` | `production` | `staging` | 1. `railway.mjs vigente api` y `worker` → ids; `wrangler deployments status` → id de la versión del Worker (salidas del job). 2. `railway.mjs desplegar api <digest>` → `SUCCESS`. 3. En paralelo: worker → `SUCCESS`; `wrangler deploy` (producción). 4. Comprobación: `k6 … humo.js -e MODO=lectura` contra `api.impulsov.com`, y `humo.spec.ts` con `ENTORNO=produccion`. 5. `revertir` (`if: failure() && steps.api.outcome != 'skipped'`): `railway.mjs revertir api <id previo>`, `revertir worker <id previo>`, `wrangler rollback <versión previa> -y`; espera `SUCCESS` y repite la comprobación. |
| `avisar` | — | todos (`if: failure()`) | `gh issue create` o `comment` en el issue con la etiqueta `despliegue-fallido`: paso fallido, sha, resultado (`fallo-staging` / `revertida` / `fallo-reversion`) y enlace a la ejecución. Sin logs ni datos. |

**Salidas visibles**: el resumen del job (`$GITHUB_STEP_SUMMARY`) con la duración por paso, el resultado final ([data-model §4](../data-model.md)) y las versiones antes y después.

**Garantías**:
- Si `construir` o cualquier paso de `staging` falla, el job `produccion` no se ejecuta → producción sin cambios (FR-009).
- Si el comando previo (migraciones) o el healthcheck de producción fallan, Railway deja activas las réplicas anteriores (FR-010).
- Si falla la comprobación, se revierte el código (API, worker y frontend), nunca el esquema (FR-010a, FR-012).

## `infra/railway/railway.mjs` (CLI interno)

| Comando | Efecto | Código de salida |
|---|---|---|
| `despertar <url-health>` | `GET` con reintentos (cada 10 s, hasta 3 min) hasta 200 | 0 sano / 1 tiempo agotado |
| `desplegar <servicio> <imagen@digest>` | `serviceInstanceUpdate(source.image)` + `serviceInstanceDeployV2` → espera `deployment.status` | 0 `SUCCESS` / 1 `FAILED`, `CRASHED`, `REMOVED` o tiempo agotado (10 min) |
| `vigente <servicio>` | Último despliegue `SUCCESS` → imprime su id | 0 |
| `revertir <servicio> <deploymentId>` | `deploymentRollback(id)` → espera `SUCCESS` | 0 / 1 |
| `verificar` | Compara `serviceInstance` (réplicas, healthcheck, comando previo, inicio, *serverless*, región) con lo esperado por entorno | 0 / 1 con las diferencias |
| `escalar <servicio> <n>` | `numReplicas` (prueba de carga) | 0 / 1 |
| `redesplegar <servicio>` | `serviceInstanceRedeploy` (despertar el worker de staging) | 0 / 1 |

Variables de entorno: `RAILWAY_TOKEN` (*project token* del entorno), `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID` y los ids de los servicios. La alternativa de R-05 (etiquetas por entorno con `crane` y `serviceInstanceRedeploy`) cambia solo `desplegar` y `revertir`.

## `respaldo-imagen.yml` (nuevo)

- **Disparadores**: `push` a `main` con cambios en `docker/respaldo/**`, y `workflow_dispatch`.
- **Pasos**: construye y publica `…/respaldo:<sha>`, y luego `railway.mjs desplegar respaldo <digest>` en `production`.

## `restauracion.yml` (nuevo)

- **Disparadores**:
  - `workflow_dispatch` (entrada opcional `objeto`: respaldo concreto);
  - `schedule: '0 13 1-7 * 1'`: primer lunes de cada mes, 08:00 en Lima.
- **Environment**: `restauracion`.
- **Servicio**: `postgres:16` sin puertos expuestos fuera del runner.
- **Pasos**: los 9 de [research R-19](../research.md), con los tiempos por etapa en el resumen.
- **Prohibido**: `upload-artifact` con datos, `pg_dump` o `select` de filas en el log.

## `verificar-borde.yml` (nuevo)

- **Disparadores**: `schedule: '0 12 * * 1'` (semanal) y `workflow_dispatch`. **Environment**: `infra` (token de solo lectura).
- **Pasos**:
  1. `borde.mjs --verificar`.
  2. `certificado-origen.mjs api.impulsov.com` y `api-staging.impulsov.com`: el certificado servido por el destino de Railway con ese SNI es válido para el nombre y le quedan al menos 21 días.
  3. `node tests/validacion/borde-f02.mjs --solo-lectura`.
- Si falla, abre un issue con la etiqueta `borde`.

## `carga.yml` (nuevo)

- **Disparador**: `workflow_dispatch` con las entradas `max_vus` (500), `rampa`, `meseta` y `bajada`.
- **Environment**: `staging` (más el token de WAF de Cloudflare).
- **Pasos**:
  1. Genera un secreto efímero.
  2. Crea la regla *Skip* temporal (R-12).
  3. Cambia en Railway las variables de `api` (`NODE_ENV=loadtest`, `LOGIN_LOCK_DISABLED=true`), escala a 2 réplicas y despierta.
  4. Ejecuta `k6 run tests/k6/auth.js -e BASE_URL=https://api-staging.impulsov.com -e ORIGEN=https://staging.impulsov.com -e CABECERA_CARGA=…`.
  5. Ejecuta `k6` sobre el catálogo con y sin caché (sin y con `cache-control: no-cache` en la petición).
- **Siempre** (`if: always()`): borra la regla, restaura las variables y 1 réplica, y borra las cuentas `k6-*@prueba.local` ejecutando `node dist/scripts/limpiar-usuarios-prueba.js --patron k6- --confirmar` **dentro del contenedor `api` de staging** (`railway ssh`, o el comando puntual de R-04).
- **Salida**: resumen de k6 como artefacto (sin datos personales: solo métricas).

## `despertar-staging.yml`

- **`despertar-staging.yml`**: `workflow_dispatch` → `railway.mjs despertar` + `serviceInstanceRedeploy` del worker de staging.
- `dormir-staging.yml` se descartó (T035, R-08): la API y Redis de staging quedan activos.
