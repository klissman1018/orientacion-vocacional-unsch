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

## Ejecución 1 · AAAA-MM-DD

| Atributo | Valor |
|---|---|
| Fecha y hora (UTC) | |
| Versión (`sha`) | |
| Ejecución de Actions | (enlace) |
| Configuración de staging | API: 2 réplicas, `NODE_ENV=loadtest`, `LOGIN_LOCK_DISABLED=true`, `BCRYPT_COST=12`; recursos por réplica (vCPU/RAM) según el panel; PostgreSQL y Redis administrados |
| Origen de la carga | Runner `ubuntu-latest` de GitHub (región: …, 4 vCPU) |
| Escenario | 500 VU · rampa 2m · meseta 3m · bajada 30s; catálogo 50 peticiones/s por escenario durante 1 min |

**p95 por operación** (copiar la tabla del resumen de la ejecución)

| Operación | p95 | Umbral | ¿Cumple? |
|---|---|---|---|
| login | | < 1000 ms | |
| registro | | < 1000 ms | |
| password | | < 1000 ms | |
| sesion | | < 500 ms | |
| refresh | | < 500 ms | |
| catálogo con caché del borde (`cache:si`) | | < 500 ms | |
| catálogo sin caché del borde (`cache:no`) | | < 500 ms | |
| `http_req_failed` | | < 1 % | |
| `checks` | | > 99 % | |

- Proporción de `HIT` del borde en `con_cache` (`cache_hit`):
- CPU y memoria de las réplicas durante la meseta (panel de Railway, *Metrics*):
- Conclusión (¿umbrales? cuello de botella):

**Limpieza**
- [ ] Regla `prueba-carga` borrada (paso del workflow en verde; `borde.mjs --verificar` sin diferencias).
- [ ] Staging restaurado: 1 réplica, `NODE_ENV=production`, `LOGIN_LOCK_DISABLED=false` (`railway.mjs verificar` en verde).
- [ ] Cuentas `k6-*@prueba.local` eliminadas (número borrado: …).
- [ ] Costo puntual de la prueba (Railway, *Usage*): … USD.

Si no se cumplen los umbrales: analizar el cuello de botella (la CPU de bcrypt se resuelve con más réplicas o más vCPU, **nunca** bajando `BCRYPT_COST`), ajustar, repetir y añadir aquí una sección «Ejecución 2».
