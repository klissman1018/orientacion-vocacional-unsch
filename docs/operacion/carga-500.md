# Prueba de carga de 500 usuarios (F02 · US8 · SC-003)

Resultados de la prueba de 500 usuarios simultáneos contra **staging** con la capacidad de producción. Plantilla: [data-model §9](../../specs/002-infra-despliegue/data-model.md). Cómo se lanza: [runbook, T102](runbook.md). Nunca se ejecuta contra producción (FR-041).

**Umbrales (SC-003)**
- p95 < 1000 ms en `login`, `registro` y `password` (bcrypt de costo 12);
- p95 < 500 ms en `sesion`, `refresh` y el catálogo (con y sin caché del borde);
- `http_req_failed` < 1 % y `checks` > 99 %.

**Cómo se arma la prueba** (`.github/workflows/carga.yml`)
- La carga sale de **un** runner de GitHub Actions, es decir, de una sola IP. El límite del borde `limite-auth` (50 peticiones cada 10 s por IP en login, registro y contraseña) la cortaría enseguida. Por eso, mientras dura la prueba, existe una regla `prueba-carga` que **solo** en `api-staging.impulsov.com`, y solo con la cabecera secreta efímera `x-prueba-carga`, salta la fase `http_ratelimit`. Producción no se toca, y la regla se borra al terminar aunque la prueba falle.
- Los límites propios de la API (login 20/min, registro 60/min, general 100/min por IP) siguen activos. Con `NODE_ENV=loadtest`, la API toma la IP de la primera `X-Forwarded-For`: cada usuario virtual simula la suya, como 500 celulares distintos.
- El bloqueo por intentos se desactiva solo con el perfil `loadtest` (`LOGIN_LOCK_DISABLED=true`). La API se niega a arrancar con esa variable en cualquier otro perfil, y `railway.mjs` rechaza el perfil fuera de staging.
- El catálogo sin caché se mide con `Cache-Control: no-cache` y una cabecera `Authorization` ficticia. La regla `sin-cache-api` envía a la API toda petición que lleve `Authorization`, y las rutas son públicas, así que la API ignora esa cabecera.

---

## Ensayo · 2026-12-12 (run 48984327249, 20 VU)

- Infraestructura correcta: la regla temporal se creó y se borró, hubo 2 réplicas y la restauración salió bien.
- `catalogo.js` cumplió: checks 100 %, 0 % de fallos, p95 de 83 ms sin caché y de 42 ms con caché.
- `auth.js` **no** cumplió: checks 54,31 % y `http_req_failed` 45,03 %, aunque todos los p95 estaban dentro del umbral.
- **Diagnóstico (hipótesis principal):** el límite del borde `limite-auth` cortó las rutas de autenticación, es decir, la exención no se aplicó.
  - Con 20 VU, `auth.js` pide unas 5 rutas limitadas por segundo (login en cada iteración, password en 1 de cada 3, registro en 1 de cada 4, con iteraciones de unos 6–7 s). Desde la única IP del runner eso son unas 50 cada 10 s: justo el umbral. El borde bloquea durante 10 s, luego se libera, y así sucesivamente. Eso explica cerca de la mitad de fallos y que los p95 sigan bien, porque el 429 del borde es rápido.
  - Si la causa fuera que la API no toma la IP simulada, los límites de la API (login 20/min y general 100/min por IP) habrían hecho fallar cerca del 90 %, incluidas sesion y refresh.
  - Falta confirmarlo: en el ensayo no se registraron los códigos de estado.
- **Arreglo** (rama `002-t102-diagnostico`):
  - `auth.js` registra cada fallo con su endpoint, su status y su origen (API o borde);
  - el resumen lista los checks con fallos;
  - la regla temporal también exceptúa la IP del runner y registra sus saltos en *Security → Events*;
  - `carga.yml` comprueba la exención (`exencion-borde.js`) antes de lanzar la carga.

## Ensayo 2 · 2026-12-12 (20 VU)

- Exención del borde correcta. Los 36 `[fallo]` registrados son todos `endpoint=login status=429 origen=api codigo=demasiadas_peticiones`.
- Solo falla `login 200` (484 de 659 intentos, 73,4 %); registro, password, sesion y refresh cumplen. **Se descarta el borde: es el límite `login` de la API** (20/min, contado con `req.ip`).
- **Causa:**
  - El script antiguo hacía unos 9–10 inicios de sesión por minuto por usuario virtual (ciclo completo cada ~6,6 s) y, tras un 429, reintentaba cada segundo (60/min). Ese reintento deja bloqueado para siempre a un usuario que ya cayó en el límite.
  - En local, con el mismo script y 20 VU, hay **0 %** de fallos (1547 peticiones): con una IP simulada distinta por usuario, ese ritmo no llega a 20/min.
  - Por lo tanto, en staging el límite no contaba por la IP simulada: algún proxy de la cadena Cloudflare → Railway cambia la primera `X-Forwarded-For`, varias IP simuladas acaban en la misma clave y basta un primer 429 para que el reintento lo propague.
- **Arreglo** (rama `002-t102-ritmo`):
  1. **Ritmo realista** en `auth.js`: cada iteración es una visita (login, 5 pantallas con 3–8 s de lectura, refresh, logout y 10–20 s hasta la siguiente), unos 1,3 logins por minuto por usuario. Tras un 429 se espera lo que indica `Retry-After` (como mucho 60 s).
  2. **IP simulada en una cabecera propia** (`x-ip-simulada`), que la API usa **solo** con `NODE_ENV=loadtest`, un perfil que la configuración rechaza en producción. Ningún proxy la toca.
  3. La comprobación previa añade el escenario `misma_ip`: 25 logins con la misma IP simulada deben producir algún 429 de la API. La métrica `login_restantes` (umbral `min>=10`) confirma durante la prueba que cada usuario tiene su propia clave.
- **Validación local** (API en Docker con `loadtest`):
  - comprobación previa: 0 de 80 cortadas y 5 de 25 limitadas con la misma IP;
  - `auth.js` con 20 VU: 0 % de fallos y `login_restantes` mínimo de 13;
  - con una `X-Forwarded-For` fija, como un proxy que la reemplaza, y `x-ip-simulada` distinta: 0 respuestas 429 en 25 logins.

## Ejecución 1 · 2026-12-12 · 500 VU · **cumple SC-003** (T102/T103)

| Atributo | Valor |
|---|---|
| Fecha | 2026-12-12 |
| Versión (`sha`) | `b048835` (`main` tras el PR #27) |
| Ejecución de Actions | [run 48990906689](https://github.com/klissman1018/orientacion-vocacional-unsch/actions/runs/48990906689) |
| Configuración de staging | API: 2 réplicas, `NODE_ENV=loadtest`, `LOGIN_LOCK_DISABLED=true`, `BCRYPT_COST=12`; PostgreSQL y Redis administrados |
| Origen de la carga | Runner `ubuntu-latest` de GitHub Actions (una IP; región no registrada) |
| Escenario | `auth.js`: 500 VU, rampa 2m, meseta 3m, bajada 30s. Ritmo realista (`PENSAR=3-8`, `NAVEGACIONES=5`, `ENTRE_VISITAS=10-20`): una visita por VU cada ~45–50 s. `catalogo.js`: 50 peticiones/s por escenario durante 1 min |

**Resultados de k6**

| Operación | p95 | Umbral | ¿Cumple? |
|---|---|---|---|
| login | 409 ms | < 1000 ms | ✅ |
| registro | 431 ms | < 1000 ms | ✅ |
| password | 614 ms | < 1000 ms | ✅ |
| sesion | 62 ms | < 500 ms | ✅ |
| refresh | 100 ms | < 500 ms | ✅ |
| catálogo con caché del borde (`cache:si`) | 21 ms | < 500 ms | ✅ |
| catálogo sin caché del borde (`cache:no`) | 56 ms | < 500 ms | ✅ |
| `http_req_failed` (auth y catálogo) | 0 % | < 1 % | ✅ |
| `checks` (auth) | 100 % | > 99 % | ✅ |
| `login_restantes` (mínimo) | 17 | ≥ 10 | ✅ |

- **`login_restantes` mínimo de 17**: cada usuario virtual tuvo su propia clave en el límite `login` de la API, gracias a `x-ip-simulada`. Los límites por IP de la API estuvieron activos durante toda la prueba.
- **Caché del borde**: el catálogo tarda 21 ms en el p95 servido desde Cloudflare, frente a 56 ms desde la API (unas 2,7 veces menos).

**Métricas de Railway (servicio `api`, durante la prueba)**

| Métrica | Valor |
|---|---|
| Peticiones | ~27 600 (~84 req/s) |
| Error HTTP | 0 % |
| Latencia p50 / p90 / p99 | 24 ms / 273 ms / 504 ms |
| CPU máxima | ~5,7 de 8 vCPU |
| Memoria máxima | ~620 MiB |

**Conclusión**
- Se cumplen todos los umbrales de SC-003 con 500 usuarios simultáneos.
- La operación más cercana a su umbral es `password` (614 ms de 1000), seguida de `registro` y `login`: son las que usan bcrypt de costo 12.
- La CPU llegó a unas 5,7 de 8 vCPU, sin saturarse. Si hiciera falta más margen, la palanca es más réplicas o más vCPU, **nunca** bajar `BCRYPT_COST`.
- El p99 de Railway (504 ms) corresponde sobre todo a las operaciones con bcrypt. Las de lectura quedan muy por debajo (p50 de 24 ms).

**Limpieza**
- [x] Regla `prueba-carga` borrada (paso del workflow en verde).
- [x] Staging restaurado: 1 réplica, `NODE_ENV=production` y `LOGIN_LOCK_DISABLED=false` (`railway.mjs verificar` en verde).
- [x] Cuentas `k6-*@prueba.local` eliminadas con `railway ssh` (runbook, T102, paso 6): **1414 cuentas**, con 2828 consentimientos y 8378 filas de auditoría. Son las de los tres runs (los dos ensayos de 20 VU y la prueba de 500). En la misma sesión se borraron también las 50 cuentas `aula-*` de T069 (con 100 consentimientos y 50 filas de auditoría).
- [x] Costo puntual de la prueba (Railway, *Usage* del proyecto `impulsov`): de 1,92 USD antes a 1,95 USD después, unos **0,03 USD por los tres runs**. La estimación de R-18 era de unos 0,3 USD. El estimado del mes queda en 3,51 USD, por debajo del objetivo de 5–10 USD y lejos del límite de 15 USD (SC-010).

Si no se cumplen los umbrales: analizar el cuello de botella (la CPU de bcrypt se resuelve con más réplicas o más vCPU, **nunca** bajando `BCRYPT_COST`), ajustar, repetir y añadir aquí una sección «Ejecución 2».
