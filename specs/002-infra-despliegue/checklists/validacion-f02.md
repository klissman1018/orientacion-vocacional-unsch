# Validación de F02 · registro

Resultado de [quickstart.md](../quickstart.md), una sección por apartado, con la evidencia y las desviaciones. **Sin valores secretos**: solo nombres, códigos de estado y resultados.

Estados: ✅ conforme · ❌ falla · ⏳ pendiente · ➖ no aplica todavía.

---

## §3 · Despliegue continuo (T051, SC-001, SC-002)

> **Estado (2026-12-02)**: hechos el paso 1 (filas 1 y 2), el paso 2 (§6 fila 3), los pasos 3 a 6 (filas 9, 3, 4 y 5; la migración de la fila 4 quedó marcada como revertida en staging), el paso 7 (staging restaurado con `main`, despliegue #8), el paso 8 (fila 7) y el paso 9 (fila 6: primer intento fallido por el script de espera, corregido en el PR #14; repetición con dos versiones distintas en `revertida`; variable retirada y despliegue #14 en `promovida`). Producción y staging en `67e60db`; sin issues `despliegue-fallido` abiertos. Hecho también el paso 10 (fila 8: reversión manual en 5 min 46 s y restauración con el despliegue #15). **Paso 11 (limpieza), hecho**: borradas en local y en `origin` las 4 ramas `prueba/*` y las 2 de arreglos ya fusionadas (`002-t051-esperar-frontend`, `002-t051-retirada`); `git branch -a --list '*prueba/*'` no muestra nada. Según el dueño: `HUMO_FORZAR_FALLO` no está en `production` ni en `staging`, no hay issues abiertos y `prisma migrate status` en staging dice "Database schema is up to date!". **T051 terminada.** Pendiente de abrir al terminar T051: el PR de la rama `002-npm-ci-frontend` (`npm ci --ignore-scripts --workspace frontend` con reintento; `actionlint` 1.7.7 con shellcheck en verde el 2026-12-02).

Las filas 3, 4, 5 y 9 se ejecutan con `workflow_dispatch` sobre ramas `prueba/*`: un commit que no está en `main` solo llega a staging, así que se validan sin fusionar código roto ni saltar la protección de `main`.

| # | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| 1 | Merge a `main`: `deploy.yml` en verde, `promovida`, < 15 min, el cambio visible en producción | ✅ | **Despliegue #2** (2026-12-01, merge `9baae28` del PR #6): *Success* en **6 min 54 s** (construir 58 s, staging 2 min 37 s con el humo en verde, producción 3 min 3 s; `avisar` no se ejecutó). Imagen `api@sha256:8a9aa724…`. Sin cambio visible en la página (acordado con el dueño): la evidencia es la versión. `infra/cloudflare/esperar-frontend.mjs` con el build local de `9baae28`: `https://impulsov.com` y `https://staging.impulsov.com` sirven exactamente ese `index.html` y sus 64 archivos, y el bundle lleva el sha `9baae28…` (`VITE_APP_VERSION`). **Despliegue #1** (merge `9fb05fe` del PR #3): falló en el humo de staging (Playwright, "Failed to load module script … MIME type text/html"), porque justo después de `wrangler deploy` el borde mezcló versiones y un *chunk* cayó en el *fallback* de SPA. Producción no se tocó y se abrió el issue. Corregido en el PR #6 (espera al borde tras publicar); issue cerrado por el dueño |
| 2 | `/health` de producción y `APP_VERSION` = sha del merge | ✅ | `GET https://api.impulsov.com/health` (2026-12-01): `status: ok`, `database` y `redis` en `up`; staging, igual. Logs de `api` en producción (dueño): `API escuchando en el puerto 3000 · versión 9baae2826798f71d724d8c4325663eb8b2203e80`, dos veces, con *hostnames* distintos (las 2 réplicas) |
| 3 | `prueba/api-no-arranca`: falla `staging.api`; producción sigue igual; issue abierto | ✅ | **Despliegue #5** (2026-12-02, `workflow_dispatch` en `main` con `sha` `4ce861d`): *Failure* en 4 min 14 s. `construir` ✅ en 1 min 36 s ("Commit fuera de main: solo staging"). `staging` ❌ en 2 min 20 s, en "API (migraciones y healthcheck)" (1 min 59 s): el despliegue de Railway `bbebc4ed…` pasó por `INITIALIZING` → `DEPLOYING` → `FAILED`. Worker, frontend, espera del borde y humos, omitidos. `produccion`, omitido. `avisar` (5 s) abrió el issue #10, cerrado por el dueño antes de la prueba 5. `GET https://api-staging.impulsov.com/health` después: `status: ok`, con la versión anterior activa (Railway no dio paso al despliegue fallido). No se revisó en los logs de Railway la línea `T051: arranque roto a propósito` |
| 4 | `prueba/migracion-invalida`: falla el comando previo de staging; el esquema de producción no cambia | ✅ | **Despliegue #6** (2026-12-02, `workflow_dispatch` en `main` con `sha` `a8eb33f`): *Failure* en 3 min 1 s. `construir` ✅ en 1 min 53 s. `staging` ❌ en 46 s, en "API (migraciones y healthcheck)": el despliegue de Railway `f856427a…` pasó de `INITIALIZING` a `FAILED` sin llegar a `DEPLOYING`, es decir, falló en el comando previo (`migrar.js`) y sin reintentos (no era P1001). El resto de staging y `produccion`, omitidos. `avisar` (10 s) abrió el issue #11, cerrado por el dueño antes de la prueba 6. **Limpieza de staging** (dueño, `railway ssh` en `api` de staging): `prisma migrate status` → "Following migration have failed: 20261201120000_t051_migracion_invalida"; `prisma migrate resolve --rolled-back 20261201120000_t051_migracion_invalida` → "marked as rolled back" (desde el contenedor de la versión anterior, que no tiene la carpeta de la migración: no hizo falta); `migrate status` → "1 migration found in prisma/migrations. Database schema is up to date!". **Producción**: `prisma migrate status` → "1 migration found… Database schema is up to date!", sin `t051` |
| 5 | `prueba/csp-rota`: falla el humo de staging; producción intacta | ✅ | **Despliegue #7** (2026-12-02, `workflow_dispatch` en `main` con `sha` `9586373`): *Failure* en 4 min 7 s. `construir` ✅ en 1 min 45 s. `staging` ❌ en 2 min 2 s, en "Humo del frontend (Playwright)" (29 s): fallaron los 3 tests de `humo.spec.ts` (:55 página principal, :69 `/ingresar`, :77 registro). En :89, "el SPA debe haber llamado a la API" con `api.length = 0`: la CSP bloquea la petición antes de que salga, así que Playwright ni siquiera la ve. "Subir las trazas del humo" ✅ (3 artefactos). `produccion`, omitido. `avisar` (5 s) abrió el issue #12, cerrado por el dueño tras el despliegue #8. Después (agente, `curl`): el `index.html` de `https://impulsov.com` no lleva la `<meta http-equiv="Content-Security-Policy">`; el de `https://staging.impulsov.com` sí (staging quedó roto hasta el paso 7; después del despliegue #8, ninguno de los dos la lleva) |
| 6 | `HUMO_FORZAR_FALLO=1` en `production`: `revertida` en < 10 min; issue abierto | ✅ | **Despliegue #13** (2026-12-02, `workflow_dispatch` en `main` con `sha` `cda0718` sobre producción en `67e60db`, dos versiones distintas, con `HUMO_FORZAR_FALLO=1`): *Failure* en 10 min 50 s (construir 5 min 36 s, sin caché; staging 1 min 37 s; producción 3 min 10 s). Comprobación ❌ en 3 s ("✗ HUMO_FORZAR_FALLO activo", "thresholds on metrics 'checks' have been crossed", k6 sale con 99). Revertir ✅ en 48 s y comprobación tras revertir ✅ en 25 s: **`revertida` en unos 73 s**. `avisar` (5 s) comentó el issue #13. Después (agente, `curl`): `impulsov.com` sirve el bundle de `67e60db…`; `api.impulsov.com/health` en `ok`. **Retirada**: el dueño borró la variable y lanzó el despliegue #14 con `67e60db`; después `staging.impulsov.com` también sirve `67e60db…`. Issue #13 cerrado por el dueño con causa y solución. **Primer intento** (despliegue #11, mismo commit sobre sí mismo): `fallo-reversion` por `esperar-frontend.mjs --retirada`, que no distingue dos bundles idénticos; la API, el worker y el frontend sí se revirtieron. Corregido en el PR #14 (`--indice`) |
| 7 | Dos despliegues seguidos: el segundo espera al primero | ✅ | **Despliegues #9 y #10** (2026-12-02, dos `workflow_dispatch` en `main` con `sha` `cda0718`, lanzados con segundos de diferencia). Mientras #9 estaba *In progress*, #10 quedó *Pending* (*Status: Waiting*, sus 4 jobs sin empezar) con el mensaje "This workflow is waiting for Despliegue #9 to complete before running. Learn more about concurrency". #9: *Success* en 4 min 32 s. #10 arrancó cuando terminó #9 y terminó en *Success* en 8 min 42 s (con la espera; unos 4 min de trabajo). Ninguno se canceló (`concurrency: deploy`, `cancel-in-progress: false`). **Desviación**: el quickstart dice "dos merges"; se usaron dos `workflow_dispatch` del mismo commit para no fusionar cambios a mitad de T051. La concurrencia es del workflow y no depende del evento que lo lanza |
| 8 | Reversión manual según el runbook en < 10 min | ✅ | **2026-12-02, dueño**, producción de `67e60db` a `cda0718`, con los ids de "Vigentes" del despliegue #12. Inicio 17:06:00, fin 17:11:47: **5 min 46 s** según el dueño (la resta de las horas da 5 min 47 s), con las comprobaciones y la espera de las preguntas de `wrangler`. `revertir api 2132b05a-efda-4ba1-a0b9-0223d74fb801` → despliegue nuevo `c01a0b6e-b399-49ff-8b75-280e2201ff33`, `SUCCESS`. `revertir worker 48c86789-8e6e-4290-991d-27475861546d` → despliegue nuevo `4e0646e1-c2b9-4f8e-ac74-a2178ef9e851`, `SUCCESS`. `wrangler rollback ffbaaf98-ac53-499d-8b0a-3027605a7e5a` (desde `c3a9afa3-dd08-4c50-ad3a-af0477528b55`, "deploy 67e60db9d7a2") → `SUCCESS`, 100 %. k6 de lectura contra `api.impulsov.com`: 6/6 *checks*. Playwright, humo de producción: 3 *passed* (8.0 s). Issue #15, abierto y cerrado tras la restauración. **Restauración**: despliegue #15. Después (agente, `curl`): `impulsov.com` y `staging.impulsov.com` sirven `67e60db…`; `/health` de las dos API en `ok`. **Sin comprobar**: el agente no miró el bundle mientras producción estaba en `cda0718`. **Nota**: en terminal interactiva, `-y` no evitó las 2 preguntas de `wrangler` (mensaje y confirmación); hubo que pulsar Enter |
| 9 | `prueba/build-roto`: falla `construir`; ni staging ni producción cambian; issue abierto | ✅ | **Despliegue #4** (2026-12-02, `workflow_dispatch` en `main` con `sha` `c202cc0`): *Failure* en 1 min 5 s. `construir` falló en 52 s en el build de la imagen (`npm run db:generate -w backend && npm run build -w backend`, *exit code 1*). `staging` y `produccion`, omitidos (0 s): no se publicó nada. `avisar` (5 s) abrió el issue #9 `despliegue-fallido` (paso `construir`, resultado `fallo-staging`), cerrado por el dueño antes de la prueba 4. `GET /health` de `api.impulsov.com` y de `api-staging.impulsov.com` después: `status: ok`, `database` y `redis` en `up` |

**Ejecuciones de `deploy.yml`** (para SC-001: al menos 9 de cada 10 en menos de 15 min)

| # | Origen | Resultado | Duración | Notas |
|---|---|---|---|---|
| 1 | merge `9fb05fe` (PR #3) | `fallo-staging` | — | Humo de staging: *chunk* servido como HTML justo tras publicar (ver la fila 1). Producción intacta; issue cerrado |
| 2 | merge `9baae28` (PR #6) | `promovida` | 6 min 54 s | Fila 1 |
| 3 | merge `cda0718` (PR #7), intento 1 | `fallo-previo` | — | Construir y staging en verde (humo incluido). Producción falló en `npm ci` por un corte de red: el `postinstall` de `@prisma/engines` (`node scripts/postinstall.js`) recibió `ECONNRESET` (Node 22.23.5). Los pasos siguientes quedaron omitidos, antes de leer las versiones vigentes: **producción no se tocó**, y el resultado `fallo-previo` es el correcto. Issue cerrado por el dueño |
| 3 | intento 2 (*Re-run failed jobs*) | `promovida` | producción 2 min 15 s | `avisar` no se ejecutó. Reintentar es seguro con `fallo-previo` porque producción no cambió. Mejora propuesta: `npm ci --ignore-scripts --workspace frontend` con reintento en los jobs de despliegue (probado en `node:22`: 10 s, sin Prisma; `wrangler`, `@playwright/test`, `vite build` y `tsc` funcionan) |
| 4 | `workflow_dispatch`, `prueba/build-roto` (`c202cc0`) | `fallo-staging` (en `construir`) | 1 min 5 s | Fila 9 (fallo provocado) |
| 5 | `workflow_dispatch`, `prueba/api-no-arranca` (`4ce861d`) | `fallo-staging` (en `staging.api`) | 4 min 14 s | Fila 3 (fallo provocado) |
| 6 | `workflow_dispatch`, `prueba/migracion-invalida` (`a8eb33f`) | `fallo-staging` (en el comando previo de `staging.api`) | 3 min 1 s | Fila 4 (fallo provocado) |
| 7 | `workflow_dispatch`, `prueba/csp-rota` (`9586373`) | `fallo-staging` (en el humo del frontend) | 4 min 7 s | Fila 5 (fallo provocado) |
| 8 | `workflow_dispatch`, `main` (`cda0718`) | `promovida` | 4 min 51 s | Paso 7: restaura staging tras la fila 5. Construir 58 s, staging 1 min 47 s (humos en verde), producción 1 min 50 s (la misma versión `cda0718`); `avisar` no se ejecutó. Después (agente, `curl`): ni `https://staging.impulsov.com` ni `https://impulsov.com` llevan la CSP de la prueba; `api-staging.impulsov.com/health` en `ok` |
| 9 | `workflow_dispatch`, `main` (`cda0718`) | `promovida` | 4 min 32 s | Fila 7, primero |
| 10 | `workflow_dispatch`, `main` (`cda0718`) | `promovida` | 8 min 42 s (≈ 4 min de trabajo) | Fila 7, segundo: incluye la espera a #9 |
| 11 | `workflow_dispatch`, `main` (`cda0718`), con `HUMO_FORZAR_FALLO=1` en `production` | `fallo-reversion` | 8 min 9 s | Fila 6, primer intento. Construir 55 s, staging 1 min 58 s, producción 4 min 48 s, `avisar` 6 s (issue #13). La comprobación falló como se buscaba. En "Revertir" (3 min 41 s), `wrangler rollback` respondió "SUCCESS Worker Version ffbaaf98-ac53-499d-8b0a-3027605a7e5a has been deployed to 100% of traffic", pero `esperar-frontend.mjs --retirada` falló: "https://impulsov.com sigue sirviendo la versión retirada tras 180 s: / aún sirve la versión retirada". "Comprobación tras revertir", omitida. **Causa**: la versión nueva y la anterior eran el mismo commit, con el mismo bundle (mismo `index.html`), y `--retirada` espera a que `/` deje de servirlo, lo que nunca pasa. Fallo del script, no de producción. **Ids** (dueño, logs del #11): vigentes antes `api 0fd5c795…` · `worker 979af09b…` · `frontend ffbaaf98…`; en "Revertir", `api` reversión a `0fd5c795…` (nuevo despliegue `2132b05a…`, `DEPLOYING` → `SUCCESS`), `worker` reversión a `979af09b…` (nuevo despliegue `48c86789…`, `SUCCESS`) y `wrangler rollback` de `b09b48f2…` a `ffbaaf98…` (100 %). Las tres partes volvieron a la versión anterior: producción quedó consistente. Después (agente, `curl`): `api.impulsov.com/health` en `ok` y el bundle de `impulsov.com` con el sha `cda0718…` |
| 12 | merge `67e60db` (PR #14, corrección de la espera tras revertir) | `promovida` | 4 min 27 s | Construir 1 min 6 s, staging 1 min 30 s, producción 1 min 37 s ("Versiones vigentes" en verde con el `curl` nuevo del `index.html`); `avisar` no se ejecutó. Después (agente, `curl`): el bundle de `impulsov.com` lleva el sha `67e60db…`; `api.impulsov.com/health` en `ok` |
| 13 | `workflow_dispatch`, `main` (`cda0718` sobre `67e60db`), con `HUMO_FORZAR_FALLO=1` | `revertida` | 10 min 50 s | Fila 6. Construir 5 min 36 s sin caché de Docker; revertir y comprobar, unos 73 s |
| 14 | `workflow_dispatch`, `main` (`67e60db`), sin la variable | `promovida` | 4 min 17 s | Fila 6, retirada: *Success*, `avisar` no se ejecutó |
| 15 | `workflow_dispatch`, `main` (`67e60db`) | `promovida` | 4 min 51 s | Fila 8, restauración tras la reversión manual: *Success* |
| 16 | merge `7e450cf` (PR #16) | `promovida` | 5 min 36 s | Construir 54 s, staging 1 min 52 s, producción 2 min 35 s; `avisar` no se ejecutó. Después (agente, `curl`): `impulsov.com` y `staging.impulsov.com` sirven `7e450cf…`; `/health` de las dos API en `ok` |
| 17 | merge `b80c27f` (PR #17) | `promovida` | 4 min 12 s | Construir 37 s, staging 1 min 53 s, producción 1 min 29 s. Después (agente, `curl`): `impulsov.com` y `staging.impulsov.com` sirven `b80c27f…`; `/health` de las dos API en `ok` |
| 18 | merge `a98da64` (PR #18) | `promovida` | 4 min 6 s | Construir 49 s, staging 1 min 28 s, producción 1 min 29 s |
| 19 | merge `c0abe65` (PR #19) | `promovida` | 4 min 14 s | Construir 57 s, staging 1 min 32 s, producción 1 min 29 s |
| 20 | merge `c7b393d` (PR #20, respuesta 503) | `promovida` | 4 min 58 s | Construir 1 min 53 s, staging 1 min 10 s, producción 1 min 31 s. Después (agente, `curl`): `/health` de las dos API en `ok` |

---

## §4 · Entornos, HTTPS y borde (T035, sin la caché ni el límite)

Fecha: 2026-11-30. Imagen `api@sha256:84126582…` (commit `844cc95`); frontend `af68c55`.

### Automático (agente)

| Comprobación | Resultado | Evidencia |
|---|---|---|
| `borde-f02.mjs` contra producción (filas 1, 2, 3 y 8) | ✅ | Todo en verde |
| `borde-f02.mjs --base=https://staging.impulsov.com` (filas 1, 3 y 8) | ✅ | Todo en verde; la fila 2 (`www`) solo aplica a producción |
| `http://impulsov.com/` | ✅ | `301` → `https://impulsov.com/` |
| `http://www.impulsov.com/` | ✅ | `301` → `https://impulsov.com/` |
| `https://www.impulsov.com/perfil?x=1` | ✅ | `301` → `https://impulsov.com/perfil?x=1` (conserva ruta y consulta) |
| `https://impulsov.com/perfil` | ✅ | `200` (la SPA resuelve la ruta) |
| `http://staging.impulsov.com/perfil` y `http://api.impulsov.com/health` | ✅ | `301` a la misma ruta en HTTPS |
| HSTS en los 4 hosts | ✅ | `max-age=31536000; includeSubDomains` |
| `noindex` | ✅ | `staging.impulsov.com`: `X-Robots-Tag: noindex, nofollow`; `impulsov.com`: sin cabecera (se indexa); las dos APIs: `noindex` |
| `/health` de las dos APIs | ✅ | `status: ok`, `database` y `redis` en `up` |
| Sin sesión cruzada: cookie | ✅ | `rt` es *host-only* (sin `Domain`), `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/auth` (`backend/src/shared/auth/cookie-refresh.ts`): la de `api-staging` nunca viaja a `api` |
| Sin sesión cruzada: CORS | ✅ | Preflight a `api.impulsov.com` con `Origin: https://staging.impulsov.com` → sin `Access-Control-Allow-Origin`; y al revés, igual. Cada API solo acepta su propio frontend |

### Desde un celular con datos móviles (dueño)

| # | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| 1 | `http://impulsov.com`, `www.impulsov.com` y `https://impulsov.com/perfil` terminan en `https://impulsov.com/...` | ✅ | 2026-11-30, dueño: HTTP → HTTPS y `www` → raíz |
| 2 | Registrarse en **staging** con una cuenta de prueba, cerrar la pestaña, volver: la sesión sigue | ✅ | 2026-11-30, dueño: la sesión persiste al cerrar y volver |
| 3 | `https://impulsov.com`: sin sesión y **sin** la franja "Entorno de pruebas" (en staging sí aparece) | ✅ | 2026-11-30, dueño: sin sesión ni franja; la franja en staging se vio en T031 |

---

## §4 · Caché del borde (T056, SC-004)

2026-12-02. Reglas aplicadas por el dueño; `--verificar` final: "La zona coincide con borde.json". La primera aplicación no excluía `Authorization` con mayúscula (fila 12); se corrigió con `lower()` y se volvió a aplicar.

| Comprobación | Resultado | Evidencia |
|---|---|---|
| `borde-f02.mjs`, producción | ✅ | Tras el despliegue #18, dueño y agente: "Todo en verde" (filas 1, 2, 3, 4, 5, 6, 8 y 12) |
| `borde-f02.mjs`, staging | ✅ | Tras el despliegue #18, dueño y agente: "Todo en verde" (filas 1, 3, 4, 5, 6, 8 y 12) |

**Observación**: antes del despliegue #18, staging respondió una vez 503 en `/health` y otra 500 en el catálogo; después, 200. Causa probable, sin confirmar en los logs: PostgreSQL dormido.

## §4 · Endurecimiento del borde (US4: T064, T069)

**Estado (2026-12-11)**: ✅. Revisión del panel (T064) ✅; filas 7, 9, 10, 11 y 13 y aula simulada (T069) ✅.

| Comprobación | Resultado | Evidencia |
|---|---|---|
| T064 · Cloudflare (R-12): *Cloudflare Free Managed Ruleset* activo y *Bot Fight Mode* desactivado | ✅ | Dueño, 2026-12-11. `impulsov.com` → Seguridad → Configuración: "Conjunto de reglas administradas de Cloudflare" activado ("Siempre activo", plan gratuito). "Modo Bot Fight" desactivado. "Modo de Precursor" desactivado |
| T064 · Railway: ningún dominio `*.up.railway.app` en `api` | ✅ | Dueño, 2026-12-11. Production: solo `api.impulsov.com` (puerto 3000, "Cloudflare proxy detected"). Staging: solo `api-staging.impulsov.com` (igual). Ningún `*.up.railway.app` |
| T065 · `borde.mjs aplicar` (`bloquear-internos` y `limite-auth`) | ✅ | Dueño, 2026-12-11. `--verificar` previo: solo esas dos reglas, con `actual null`. `aplicar`: "fase http_request_firewall_custom (1 reglas)" y "fase http_ratelimit (1 reglas)", sin errores; Cloudflare aceptó la respuesta 429 en JSON en el plan gratuito. `--verificar` final: "La zona coincide con borde.json" |
| `borde-f02.mjs` tras T065 | ✅ | Dueño, 2026-12-11. Producción: filas 1, 2, 3, 4, 5, 6, 12, 8, 9 y 10 en verde. Staging: 1, 3, 4, 5, 6, 12, 8, 9 y 10 en verde |
| Fila 7, primer intento (60 POST en tandas de 10 cada 1,5 s) | ❌ | Dueño, 2026-12-11: "ninguna 429 del borde (code limite_borde) en 60; 429 de la API: 40" (las 40 son el límite de login de la API, 20/min). Causa probable: según la documentación de Cloudflare, el contador se actualiza con un retraso de "hasta unos segundos" y la regla no está pensada para un número exacto de peticiones. Con 60 peticiones, las 10 por encima del umbral se enviaron a los 7,5 s, antes de que el borde actuara. La fila se rediseñó (tandas cada 0,8 s, hasta la primera 429 del borde, máximo 120) |
| `/api/docs` de staging | ➖ | Dueño, 2026-12-11: `bloquear-internos` también lo cerraba, en contra de R-10 (solo `api.impulsov.com`) y de `SWAGGER_HABILITADO=true` en staging. El error estaba en el contrato §4; la regla se corrigió y hay que volver a aplicarla |
| Borde reaplicado con `bloquear-internos` corregido | ✅ | Dueño, 2026-12-11. `--verificar` previo: solo `bloquear-internos`. `aplicar`: "fase http_request_firewall_custom (1 reglas)". `--verificar`: "La zona coincide con borde.json". Staging, todo en verde; fila 9: "el borde bloquea /metrics (y /api/docs en producción); staging conserva Swagger" |
| T069 · fila 7 (`--incluir-limite`, staging) | ✅ | Dueño, 2026-12-11: "primera 429 del borde: petición 61, enviada a los 4.9 s · 70 enviadas en 5.7 s; 429 del borde: 10; 429 de la API: 40". El borde actuó unas 10 peticiones por encima del umbral de 50 (las 40 de la API son su límite de login, 20/min) |
| T069 · filas 9 y 10 | ✅ | Dueño, 2026-12-11: en verde en producción y staging (ver arriba) |
| T069 · aula simulada, primer intento | ❌ | Agente, 2026-12-11, con staging despierto: "40 registros en 49.5 s · 201: 10, 429 demasiadas_peticiones: 30". Las 429 son de la API (`demasiadas_peticiones`), no del borde (`limite_borde`): staging ejecuta el código de `main`, con el límite fijo de 10 por minuto. T063 (60 por minuto) llega con el despliegue de la fase 7: **el aula se repite después**. Quedaron 10 cuentas `aula-*@prueba.local` en staging: `limpiar-usuarios-prueba` se niega a correr con `NODE_ENV=production`, que también usa staging |
| T069 · fila 11 (SSL Labs, SC-005) | ✅ | Agente, 2026-12-11, `borde-f02.mjs --ssllabs` (con todas las filas de producción en verde): **A+** en `impulsov.com`, `api.impulsov.com`, `staging.impulsov.com` y `api-staging.impulsov.com`, en todas las IP de cada host |
| Despliegue #22 (fase 7), primera ejecución | ❌ | Run 48897560545: falló el humo de Playwright en staging (`humo.spec.ts:68`, `:82` y `:90`); producción no se tocó. Causa, reproducida por el agente contra staging: `CSP: script-src-elem bloqueó https://static.cloudflareinsights.com/beacon.min.js/…`. Cloudflare *Web Analytics* (configuración automática) inyectaba su beacon en el HTML de los navegadores, en los dos hosts; en local pasaba porque `vite preview` no pasa por Cloudflare |
| Decisión: desactivar Cloudflare Web Analytics | ✅ | Dueño, 2026-12-11: RUM → Deshabilitar. Motivo: esa analítica no está en el diseño ni en la política de privacidad; no se relaja la CSP ni se permite su dominio (research R-10). Comprobado con `curl` con cabeceras de navegador: sin `cloudflareinsights` en staging ni en producción. Humo de Playwright contra staging después: 3/3 sin violaciones (agente) |
| Despliegue #22, nueva ejecución | ✅ | Dueño, 2026-12-11: staging y producción en verde |
| T069 · aula simulada tras el despliegue | ✅ | Agente, 2026-12-11, staging con T063 desplegado: "40 registros en 49.6 s · 201: 40", ninguna 429. Las cuentas `aula-*@prueba.local` se limpian en T098 (decisión del dueño: no se salta la protección de `NODE_ENV=production`) |
| Limpieza de `aula-*` en staging (T098) | ✅ | Dueño, 2026-12-12, `railway ssh` + `limpiar-usuarios-prueba.js --patron aula- --confirmar`: 50 cuentas, 100 consentimientos y 50 filas de auditoría |
| Fila 13 (scripts ajenos en el HTML) | ✅ | Agente, 2026-12-11: en verde en producción y staging |

## §5 · Escalabilidad y disponibilidad (T059, SC-009)

**Estado (2026-12-11)**: ✅. *Redeploy* ✅ (2026-12-02); pérdida de una sola réplica ✅ (2026-12-11, en staging con 2 réplicas, decisión del dueño; pasos A–E abajo).

| Comprobación | Resultado | Evidencia |
|---|---|---|
| *Redeploy* de `api` en producción (2 réplicas, US East) con `humo.js` `MODO=lectura` `DURACION=5m` | ✅ | Dueño. *Redeploy* a las 18:45, *Active* a las 18:47. `checks` 100.00 % (1260/1260); `health 200`, `database up`, `redis up`, catálogo y legales, todos ✓. `http_req_failed` 0.00 % (0 de 630). `http_req_duration`: media 143 ms, mediana 72.66 ms, p(95) 276.66 ms, máximo 1.68 s. 210 iteraciones completas, 0 interrumpidas. La sesión del dueño siguió abierta al recargar; 2 réplicas activas al final |
| Pérdida de una sola réplica (SC-009): `kill -TERM 1` en una réplica de `api` en staging (2 réplicas, US East) con `humo.js` `MODO=lectura` `DURACION=5m` | ✅ | Dueño, 2026-12-11. B: `/proc/1/cmdline` → `nodedist/main.js`. k6 desde ~17:04; `kill` a las ~17:05. Railway siguió mostrando 2 réplicas después del `kill`. `checks` 100.00 % (594/594); `health 200`, `database up`, `redis up`, catálogo y legales, todos ✓. `http_req_failed` 0.00 % (0 de 297). `http_req_duration`: media 703 ms, mediana 72.94 ms, p(95) 5.23 s, máximo 5.41 s; `iteration_duration` máximo 11.58 s. 99 iteraciones completas, 0 interrumpidas. La sesión del admin de staging siguió abierta; al recargar tardaba 3–5 s, sin fallar. E: staging volvió a 1 réplica, *Active*; `/health` 200 (también comprobado por el agente) |

**Desviación (2026-12-02, dueño)**: el panel de Railway no permite reiniciar una sola réplica; el menú del despliegue activo de `api` (producción, 2 réplicas) solo tiene *View logs*, *Restart*, *Redeploy* y *Remove*. Se usó *Redeploy* con `humo.js` en bucle.

- *Restart*: la documentación de Railway no dice si reinicia las réplicas a la vez o de forma escalonada. Descartado.
- *Redeploy*: según la documentación, la versión anterior se retira con una breve superposición. Por defecto tiene 0 s para terminar las peticiones en curso.
- **Límite**: *Redeploy* comprueba que reemplazar las réplicas no corta el servicio, no que se pierda una sola, que es lo que pide SC-009. Esa parte queda **pendiente**. La documentación dice que, si una réplica falla, solo se reinicia esa y las demás siguen atendiendo.
- La medida es `health 200`, que siempre llega a la API; el catálogo y los documentos legales salen casi siempre de la caché.

Fuentes: `docs.railway.com/reference/deployments` y `docs.railway.com/guides/restart-policy`.

**Observación (2026-12-11)**: tras el `kill`, algunas peticiones tardaron unos 5 s (p(95) 5.23 s, frente a 276.66 ms con *Redeploy*), sin errores. Hipótesis del dueño, sin comprobar: el balanceador siguió enviando peticiones a la réplica caída y reintentó en la otra. SC-009 mide éxito, no latencia, así que no afecta al resultado. Queda como dato para la prueba de carga (US8). Tampoco se comprobó si Railway volvió a encender la réplica apagada o si el panel tardó en reflejar su caída.

### Pasos seguidos: apagar una sola réplica en staging

Antes de empezar: sin despliegues en curso ni fusiones durante la prueba, Docker Desktop abierto, `railway whoami` correcto (si no, `railway login`) y sin `RAILWAY_TOKEN` en la ventana.

**A. Prepara staging**

1. En GitHub, ejecuta *Despertar staging* y espera el verde.
2. En Railway, *staging → api → Settings*: sube las réplicas de 1 a **2**, aplica el cambio y espera a ver 2 activas.
3. Entra a `https://staging.impulsov.com` con una cuenta de prueba.

**B. Comprueba la copia**

```powershell
cd E:\orientacion-vocacional-unsch
railway ssh --service api --environment staging -- cat /proc/1/cmdline
```

Debe aparecer `node` y `dist/main.js` (pueden salir pegados). **Si sale otra cosa, detente.**

**C. Inicia k6 en otra ventana**

```powershell
cd E:\orientacion-vocacional-unsch
docker run --rm -v "${PWD}/tests/k6:/scripts:ro" grafana/k6:1.3.0 run /scripts/humo.js -e BASE_API=https://api-staging.impulsov.com -e MODO=lectura -e DURACION=5m
```

**D. A los 60 segundos, apaga una copia.** Revisa que diga `staging` y ejecútalo **una sola vez**:

```powershell
railway ssh --service api --environment staging -- kill -TERM 1
```

Es normal que la conexión se corte. Anota la hora y cuántas copias muestra Railway. Recarga varias veces la web de staging: la sesión debe seguir abierta. Espera a que termine k6.

En la prueba local, la API se apagó con código 0; con ese código, Railway no debería volver a encenderla sola (sin comprobar).

**E. Deja todo como estaba** (también si la prueba se interrumpe)

1. Vuelve a **1** réplica y aplica el cambio.
2. Si la API no queda activa, pulsa *Redeploy* en *staging → api*.
3. Comprueba que `https://api-staging.impulsov.com/health` responda 200.

**Pasa si** `checks` y `health 200` llegan al 99 % o más y la sesión sigue abierta. k6 puede marcar error aunque pase del 99 %, porque exige 100 %.

**Registrar**: salida de B, resumen de k6, hora de D, copias que mostró Railway, si la sesión siguió abierta y si staging volvió a 1 réplica.

## §6 · Staging que duerme (T035, FR-018a)

Observación del dueño: 2026-12-01 12:44, tras toda la noche sin uso. El último arranque de staging fue el redespliegue de la rotación de T041 (worker iniciado a las 19:27:59 del 2026-11-30).

| # | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| 1 | Tras 30 min sin uso, `postgres` de staging en `SLEEPING` y `api` y `redis` activos (desviación aceptada) | ✅ | `postgres`: *Sleeping*. `api` y `redis`: *Online*. **Desviación aceptada** ([research R-08](../research.md#r-08--staging-que-duerme)): la API mantiene dos conexiones permanentes a Redis en la red privada, que Railway cuenta como actividad. Se dejan activos por costo (< USD 1/mes según Railway Usage; el proyecto completo ~USD 3–4/mes, límite USD 15) y disponibilidad |
| 2 | `worker` detenido con el log "Sin trabajos en 15 min: el worker de staging se detiene" | ✅ | *Completed*; log a las 19:43:04, 15 min después de arrancar (19:27:59). Antes, a las 19:33:31, `prisma:error … E57P01 terminating connection due to administrator command`: PostgreSQL cortó la conexión al dormirse. Sin efecto en el worker; no llega a Sentry (ver la nota bajo la tabla) |
| 3 | `https://staging.impulsov.com` funciona; `despertar-staging.yml` levanta el worker | ✅ | 2026-12-01, dueño: carga bien. Ejecutado en T051 (trasladado desde T035): *Despertar staging* #1 (`workflow_dispatch` en `main`, `9baae28`) en verde en **18 s**; el resumen dice "API: `/health` respondió 200" y "Worker: redespliegue solicitado". El worker pasó de detenido a *Online*, con el log `Worker iniciado · versión 9baae2826798…` (14:46:25) y la salida por inactividad activa (15 min). Los 4 servicios de staging, *Online* |
| 4 | Alternativa de R-08 (`dormir-staging.yml`) | ➖ | Descartada por el dueño (2026-12-01): staging siempre disponible y menos piezas por < USD 1/mes |

**E57P01 y Sentry**: Prisma escribe ese error en stdout (`log: [{ emit: 'stdout', level: 'error' }]` en `PrismaService`); no es una excepción. A Sentry solo llegan los 5xx del filtro global (`reportarError`) y las excepciones no capturadas. Sentry no tiene `captureConsoleIntegration`, y la integración de consola por defecto solo guarda *breadcrumbs*. Por tanto, el corte al dormirse PostgreSQL no genera un evento. Comprobación del dueño, opcional: en Sentry, entorno `staging`, ningún *issue* hacia el 2026-11-30 19:33.

---

## §9 · Secretos (US7 · SC-006)

| # | Acción | Resultado | Evidencia |
|---|---|---|---|
| 1 | `gitleaks git --redact` sobre todo el historial | ✅ | T036, 2026-11-30: 0 hallazgos con `.gitleaks.toml` (2 valores de prueba añadidos a la allowlist); detalle en `docs/operacion/secretos.md` §3 |
| 2 | PR de prueba con `AKIA…`: el job `secretos` falla | ✅ | T037, 2026-11-30. **Push protection de GitHub ✅**: el push de la rama `prueba-secretos` con una clave AWS falsa (`AKIA` + 16 y *secret key* de 40) fue **rechazado** (`GH013: Repository rule violations… Push cannot contain secrets`), con *Amazon AWS Access Key ID* y *Amazon AWS Secret Access Key* detectados; no se usaron los enlaces para permitirlos. *Secret Protection* y *Push protection* activados (*Settings → Advanced Security*). **Job `secretos` ✅**: PR #4 (borrador, rama `prueba-secretos`, commit `9d1b288`) con un `generic-api-key` falso, que la push protection no bloquea → **Secretos (gitleaks) falló** y los otros 5 jobs pasaron ([ejecución 46540748502](https://github.com/klissman1018/orientacion-vocacional-unsch/actions/runs/46540748502)). PR cerrado sin fusionar y rama borrada en local y en GitHub. El bloqueo en `main` depende de que `secretos` sea obligatorio (T041) |
| 3 | Secretos de staging y producción distintos | ✅ | T042, dueño. **GitHub ✅** (2026-11-30, por cómo se crearon, sin leer valores): `CLOUDFLARE_API_TOKEN` son dos tokens distintos (`impulsov-workers-staging` e `impulsov-workers-production`); `RAILWAY_TOKEN` son los *project tokens* `github-staging` (entorno staging) y `github-production` (entorno production). **Railway ✅** (2026-12-01, dueño, por `railway ssh`): huellas HMAC-SHA256 recortadas a 12 caracteres, con la misma sal elegida por el dueño, de `JWT_SECRET`, `ORIGEN_BORDE_SECRETO`, `METRICS_TOKEN`, `SENTRY_DSN`, `ADMIN_INICIAL_PASSWORD`, `DATABASE_URL` y `REDIS_URL` en `api` (staging y production) y `worker` (production). Las huellas no se publican: el repositorio es público y una sal débil permitiría probar contraseñas por fuerza bruta. **Ningún secreto se repite entre entornos**, salvo `SENTRY_DSN`, que es igual por diseño (un solo proyecto `impulsov-api`, separado con `SENTRY_ENVIRONMENT`; [variables-y-secretos.md](../contracts/variables-y-secretos.md) §1). Dentro de production, `worker` = `api` en `JWT_SECRET`, `ORIGEN_BORDE_SECRETO`, `METRICS_TOKEN` y `REDIS_URL` (esperado). `DATABASE_URL` difiere por `connection_limit=5` en el worker, y el worker no define `ADMIN_INICIAL_PASSWORD` (solo lo usa el seed). `worker` de staging: contenedor detenido (reposo); sus secretos son referencias `${{api.*}}` de staging. `WORKER_HEARTBEAT_URL` aún no está definida en ningún servicio: pendiente de T090/T091 |
| 4 | API con `NODE_ENV=production` sin `ORIGEN_BORDE_SECRETO` se niega a arrancar | ✅ | 2026-11-30, imagen `844cc95` en local: sale con código 1 y "Configuración inválida: ORIGEN_BORDE_SECRETO es obligatorio en producción" (y la regla de `IP_CLIENTE_CABECERA`) |
| 5 | Rotación de prueba de `ORIGEN_BORDE_SECRETO` en staging sin 403 | ✅ | T041, 2026-11-30, dueño, según `docs/operacion/secretos.md` §4.2: `--verificar` previo coincide (valores vigentes correctos); comprobación del borde (`POST /api/v1/auth/refresh` con el `Origin` de staging) → `401` al inicio; `A,N` en Railway → `401`; `ORIGEN_BORDE_STAGING=N` en `infra` y `borde.mjs aplicar` (fase `late_transform`, 2 reglas) → staging `401` y producción `401`; solo `N` en Railway → `401`; `--verificar` final: "La zona coincide con borde.json". Ningún 403 |
