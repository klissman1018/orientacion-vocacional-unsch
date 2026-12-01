# Data Model: F02 · Infraestructura y despliegue

F02 **no cambia el esquema de la base de datos**. Las "entidades" de esta funcionalidad son recursos de infraestructura y registros operativos. Se describen sus atributos, sus reglas y dónde vive cada uno. Los detalles concretos de configuración están en [contracts/](./contracts/).

---

## 1. Entorno

| Atributo | production | staging |
|---|---|---|
| Aplicación | `https://impulsov.com` (`www` → 301) | `https://staging.impulsov.com` |
| API | `https://api.impulsov.com` | `https://api-staging.impulsov.com` |
| Entorno de Railway | `production` | `staging` |
| Worker de Cloudflare | `impulsov` | `impulsov-staging` |
| GitHub Environment | `production` | `staging` |
| `NODE_ENV` de la API | `production` | `production` (`loadtest` solo durante la prueba de carga) |
| Datos | reales | **solo sintéticos** (FR-031a) |
| Monitoreo externo | sí | no (duerme) |
| Respaldos | sí, diarios | no |
| Indexación | sí (páginas públicas) | `X-Robots-Tag: noindex, nofollow` |

**Reglas**:
- Ningún secreto se repite entre entornos (FR-033).
- La cookie `rt` es *host-only* de cada API, así que una sesión de un entorno nunca llega al otro (FR-004).
- `CORS_ORIGINS` contiene solo el origen de la aplicación de su entorno.

## 2. Servicio

| Servicio | Plataforma | Entornos | Réplicas | Healthcheck | Duerme |
|---|---|---|---|---|---|
| `api` | Railway (imagen `…/api@sha256`) | ambos | prod 2 · staging 1 (2 en la prueba de carga) | `GET /health` → 200 | staging |
| `worker` | Railway (misma imagen, `node dist/worker.js`) | ambos | 1 | `GET /health` en `PORT`; en producción, heartbeat a Better Stack cada 5 min | staging (salida por inactividad) |
| `postgres` | Railway, PostgreSQL 16 | ambos | 1 | de Railway | staging |
| `redis` | Railway, Redis 7 (`noeviction`) | ambos | 1 | de Railway | staging |
| `respaldo` | Railway cron (`…/respaldo@sha256`) | production | — | heartbeat de Better Stack | — (se ejecuta y termina) |
| `frontend` | Cloudflare Worker (solo archivos estáticos) | ambos | — (borde) | humo | no aplica |

**Estados de un despliegue en Railway**: `QUEUED` → `BUILDING`/`DEPLOYING` → `SUCCESS` (activo) | `FAILED` | `CRASHED`; después, `REMOVED` o `SLEEPING`. Para el workflow, solo `SUCCESS` cuenta como éxito de un despliegue o de una reversión (R-05). Para saber cuál es la versión vigente, también vale `SLEEPING`: es un despliegue sano de staging que está dormido (T007).

## 3. Versión desplegable

| Atributo | Regla |
|---|---|
| `sha` | Commit de `main`; identifica la versión en todos los lugares |
| Imagen `api` | `ghcr.io/klissman1018/orientacion-vocacional-unsch/api:<sha>`; se despliega **por digest** |
| Bundle del frontend | Artefacto `frontend-dist-<sha>`, compilado una vez con `VITE_APP_VERSION=<sha>` |
| Versión visible | `APP_VERSION` (API y worker), `release` de Sentry, `VITE_APP_VERSION` |

**Regla**: producción solo recibe un digest y un bundle que ya pasaron el humo de staging en la misma ejecución (FR-008).

## 4. Ejecución de despliegue

Es una ejecución de `deploy.yml`. Se registra en GitHub Actions y en el resumen del job.

| Atributo | Descripción |
|---|---|
| `sha`, actor, hora de inicio y de fin | Del evento `push` |
| Pasos | `construir` → `staging.api` → `staging.worker`/`staging.frontend` → `staging.humo` → `produccion.vigente` → `produccion.api` → `produccion.worker`/`produccion.frontend` → `produccion.comprobacion` → (`produccion.revertir`) |
| Resultado por paso | éxito / fallo / omitido |
| Estado previo de producción | Ids de los despliegues vigentes de `api` y `worker`, e id de la versión del Worker `impulsov` |
| Resultado final | `promovida` / `fallo-staging` (producción intacta) / `fallo-previo` (falló en producción antes de desplegar, al leer las versiones vigentes; producción intacta, T047) / `revertida` / `fallo-reversion` (requiere intervención; aviso de severidad alta) |
| Duración total | Debe ser < 15 min (SC-001) |

**Transiciones**:
```text
iniciada → staging_ok → humo_ok → produccion_ok → comprobacion_ok → promovida
        ↘ fallo_staging (fin; producción sin cambios)
                                       ↘ comprobacion_fallida → revertida | fallo_reversion
```
Hay una sola ejecución activa a la vez (`concurrency: deploy`, sin cancelar la que está en curso).

## 5. Respaldo

| Atributo | Regla |
|---|---|
| Nombre | `produccion/AAAA/MM/DD/orientacion-<AAAAMMDDTHHMMSSZ>.dump.age` + `.sha256` |
| Contenido | `pg_dump -Fc` completo de la base de producción, cifrado con `age` para la clave pública del repositorio |
| Ubicación | Bucket privado de R2 `impulsov-respaldos` (proveedor distinto de Railway) |
| Frecuencia | Diaria, 08:00 UTC (RPO ≤ 24 h) |
| Retención | 30 días; la regla de ciclo de vida de R2 los borra (FR-029) |
| Aviso | Heartbeat de Better Stack: sin un ping de éxito en 26 h o con un ping de `/fail`, se envía un correo (FR-030) |

Detalle en [contracts/respaldos.md](./contracts/respaldos.md).

## 6. Ensayo de restauración

Lo guarda `docs/operacion/restauraciones.md`, con una fila por ensayo.

| Atributo | Descripción |
|---|---|
| Fecha, ejecución de Actions y responsable | — |
| Respaldo usado | Nombre del objeto (sin contenido) |
| Antigüedad del respaldo al restaurar | RPO observado (≤ 24 h) |
| Duración por etapa y total | Descarga, descifrado, restauración, verificación, arranque de la API y reconciliación; RTO del ensayo |
| Verificaciones | Conteos por estado, integridad y anonimizadas sin correo, en verde o rojo |
| Resultado | ✅ / ❌ y notas |

**Regla**: el ensayo nunca restaura en staging ni en producción, y nunca imprime ni sube datos (FR-031a, R-19).

## 7. Secreto (inventario)

| Atributo | Regla |
|---|---|
| Nombre | Por ejemplo `JWT_SECRET` o `RAILWAY_TOKEN_STAGING` |
| Entorno | `production` / `staging` / `infra` / `restauracion` / `ci` |
| Dónde vive | Railway (variable sellada) / GitHub Environment / Cloudflare / Better Stack |
| Propósito y quién lo usa | — |
| Responsable de rotarlo | El dueño de las cuentas |
| Efecto de rotarlo | Por ejemplo, "cierra todas las sesiones" |
| **Valor** | **Nunca** en el repositorio ni en el inventario |

El inventario completo está en [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md).

## 8. Regla de borde

| Atributo | Regla |
|---|---|
| Fase de Cloudflare | `http_request_firewall_custom`, `http_ratelimit`, `http_request_cache_settings`, `http_request_dynamic_redirect`, `http_request_late_transform`, `http_response_headers_transform`, más los ajustes de zona y el DNS |
| `ref` | Identificador estable (por ejemplo `limite-auth`) para que `borde.mjs` compare con lo vigente |
| Expresión, acción y parámetros | Según [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) |
| Justificación | Requisito (FR-0xx) y sección de docs/02 |

**Límites del plan gratuito**: 1 regla de límite de peticiones (solo puede filtrar por ruta), 5 personalizadas, 10 de caché, 10 de transformación y 10 redirecciones.

## 9. Informe de carga

Lo guarda `docs/operacion/carga-500.md` y tiene un resumen en `tests/k6/resultados/staging-500vu.txt`.

| Atributo | Descripción |
|---|---|
| Fecha, `sha` y configuración | Réplicas, recursos y perfil `loadtest` de staging |
| Origen de la carga | Runner de GitHub Actions (región y vCPU) |
| p95 por endpoint | login, registro, password, sesion, refresh; además el catálogo con y sin caché del borde |
| Tasa de error y `checks` | — |
| ¿Umbrales? | Sí / no y cuello de botella |
| Limpieza | Perfil restaurado, regla temporal borrada, cuentas `k6-*` eliminadas |
