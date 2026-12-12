# Quickstart · Validación de F01

Esta guía sirve para levantar el entorno y comprobar, de punta a punta, que F01 cumple la especificación. Los detalles de cada endpoint están en [contracts/api-v1.md](./contracts/api-v1.md) y los de las tablas en [data-model.md](./data-model.md).

## Requisitos previos

- Node.js ≥ 22.12 y npm ≥ 10
- Docker Desktop (con Docker Compose v2)
- Navegadores de Playwright: `npx playwright install chromium`
- k6 (solo para la prueba de carga)

## 1. Levantar el entorno local

```bash
cp .env.example .env          # completar ADMIN_INICIAL_EMAIL, ADMIN_INICIAL_PASSWORD y JWT_SECRET
docker compose up -d          # PostgreSQL 16 en :5432 y Redis 7 en :6379
npm ci                        # instala los workspaces backend y frontend
npm run db:migrate -w backend # prisma migrate dev
npm run db:seed -w backend    # UNSCH, carreras, administrador inicial y documentos legales v1
npm run dev                   # API :3000 + worker + Vite :5173 (con proxy de /api)
```

**Resultado esperado**:
- `GET http://localhost:3000/health` → 200 con `database: up` y `redis: up`.
- `http://localhost:3000/api/docs` muestra Swagger con los endpoints de [contracts/api-v1.md](./contracts/api-v1.md).
- Los logs salen en JSON con `requestId`.

## 2. Pruebas automáticas

```bash
npm run lint                               # ESLint + Prettier + tsc --noEmit
npm run test:unit -w backend -- --coverage # Jest; dominio y aplicación ≥ 70 %
npm run test:unit -w frontend              # Vitest; esquemas Zod con los mismos casos y cliente HTTP
docker compose -f docker-compose.test.yml up -d
npm run test:integration -w backend        # Supertest contra PostgreSQL y Redis reales
npm run test:e2e -w frontend               # Playwright (perfil Pixel 7) + axe
```

**Resultado esperado**: todo en verde, sin pruebas omitidas; el reporte de cobertura de Jest supera el umbral.

**Bases de datos de las pruebas** (nunca la de desarrollo):
- Integración: `orientacion_test` en el PostgreSQL de `docker-compose.test.yml` (:5433) y Redis :6380 base 0.
- E2E: `orientacion_e2e` en ese mismo PostgreSQL y Redis :6380 base 1 (`frontend/e2e/entorno.ts`). Antes de arrancar la API de las E2E se crea la base si no existe, se migra, se siembra y se vacían los usuarios; al terminar se vuelven a vaciar. Las E2E levantan su propia API en :3100 y `vite preview` en :4174, así que no chocan con `npm run dev`.
- Si quedaran cuentas de prueba antiguas en la base de desarrollo: `npx tsx scripts/limpiar-usuarios-prueba.ts` (en `backend/`) muestra cuántas `*@prueba.local` hay y `--confirmar` las borra.

## 3. Validación manual por historia (desde el celular o con DevTools en 390 × 844)

| # | Pasos | Resultado esperado | Spec |
|---|---|---|---|
| 1 | En `/`, CREAR MI CUENTA → "Estoy por postular" → correo y contraseña `clave1234` → año 2010 → marcar tutor, términos y privacidad → CREAR MI CUENTA | Llega a `/inicio` con el saludo de Wari en menos de 2 minutos. En la BD hay 3 filas en `consentimientos` (terminos, privacidad y tutor) | US1, SC-001, SC-003 |
| 2 | Repetir con el año 2013 | Pantalla `/registro/menor`; en la BD no hay ningún usuario nuevo | FR-005a |
| 3 | Repetir con el mismo correo en otra pestaña | Mensaje "Ya existe una cuenta con este correo" | FR-002 |
| 4 | Cerrar sesión e ingresar 5 veces con una contraseña incorrecta, y una sexta con la correcta; después, desde otra red o con otra `X-Forwarded-For`, ingresar con la contraseña correcta | Las 5 primeras muestran el mensaje genérico; la sexta muestra el bloqueo con cuenta regresiva de 15 min; desde el otro origen entra sin bloqueo | US2, SC-005 |
| 5 | Ingresar bien, esperar más de 15 minutos (o poner `JWT_ACCESS_TTL=60s` en `.env`) y navegar | No se pide la contraseña; en Red se ve `/auth/refresh` 200 | FR-013, SC-006 |
| 6 | Copiar el access token, cerrar sesión y llamar `GET /api/v1/perfil` con ese token | 401 | FR-014, SC-007 |
| 7 | Como postulante, abrir `/admin/usuarios` y llamar `GET /api/v1/admin/usuarios` | `/sin-permiso` y 403 | US3, SC-004 |
| 8 | En `/perfil`, guardar solo los nombres, salir y volver | El nombre sigue ahí y el avance muestra lo que falta | US4 |
| 9 | "Ya ingresé, ahora soy estudiante" → elegir carrera y ciclo 1 | El rol cambia sin aprobación; `auditoria` registra `cambio_rol` | FR-023 |
| 10 | Con el administrador inicial: ingresar | Se pide cambiar la contraseña antes de continuar | FR-022 |
| 11 | Crear un orientador, buscarlo, suspenderlo e intentar ingresar con él; reactivarlo | Aviso de cuenta suspendida; tras reactivarlo, entra | US5 |
| 12 | Intentar dejar a la universidad sin administradores activos: con el único administrador, buscar su propia fila en `/admin/usuarios` y pedir la eliminación de su cuenta en `/cuenta/eliminar` | Su propia fila no ofrece "Suspender" (la API responde 409 `no_puede_suspenderse_a_si_mismo`); al eliminar su cuenta: "La universidad necesita al menos un administrador activo." | FR-029 |
| 13 | Como postulante, eliminar la cuenta; volver a ingresar dentro del plazo y cancelar | La cuenta vuelve intacta | US6, FR-031a |
| 14 | Volver a eliminarla y forzar el vencimiento: `npm run worker:anonimizar-ahora -w backend -- --vencer` | `usuarios.email` es `NULL` y `perfiles` está vacío; los consentimientos se conservan sin `ip` ni `email_tutor`; se puede registrar el mismo correo de nuevo | FR-031b, FR-032, SC-008 |
| 15 | Publicar la versión 2 de los términos: `npm run legal:publicar -w backend -- --tipo=terminos --archivo=prisma/legal/terminos-v2.md` e ingresar | Se pide aceptar la nueva versión antes de continuar | FR-009 |

## 4. Carga (k6)

El script es `tests/k6/auth.js` (registro, inicio de sesión, `GET /auth/sesion`, refresh, `PUT /auth/password` y cierre de sesión, con pausas de 1 s). k6 no necesita instalarse: se puede usar su imagen de Docker.

**Umbrales del script**:
- `http_req_duration{endpoint:login}`, `{endpoint:registro}` y `{endpoint:password}`: p95 < 1000 ms (SC-009; constitución v1.1.0, principio IV).
- `{endpoint:sesion}` y `{endpoint:refresh}`: p95 < 500 ms (constitución).
- `http_req_failed` < 1 % y `checks` > 99 %.
- Escenario `ramping-vus` hasta `MAX_VUS` (500 por defecto): rampa de 2 min, meseta de 3 min y bajada de 30 s.

**Perfil `loadtest` de la API** (obligatorio): `NODE_ENV=loadtest` y `LOGIN_LOCK_DISABLED=true`. La API se niega a arrancar con `LOGIN_LOCK_DISABLED=true` en cualquier otro `NODE_ENV`. Cada usuario virtual envía su propia `X-Forwarded-For` (como 500 celulares distintos), así que la API debe confiar en ese salto: `TRUST_PROXY_HOPS=1` si k6 llega directo a la API y `2` detrás del nginx del perfil `replicas`. **Usa siempre una base propia**: el script crea cuentas `k6-*@prueba.local`.

### 4.1 En local (escala reducida)

```bash
# Base de la prueba en el PostgreSQL de pruebas (no la de desarrollo)
docker compose -f docker-compose.test.yml up -d
cd backend
echo 'CREATE DATABASE "orientacion_carga";' | npx prisma db execute --stdin --url postgresql://orientacion:orientacion@localhost:5433/postgres
export DATABASE_URL=postgresql://orientacion:orientacion@localhost:5433/orientacion_carga
npx prisma migrate deploy && npx tsx prisma/seed.ts && unset DATABASE_URL
cd ..

# a) Sin réplicas: la imagen de la API en un solo contenedor
docker build -f backend/Dockerfile -t orientacion-api:local .
docker run -d --rm --name orientacion-api-carga -p 3300:3000 --add-host=host.docker.internal:host-gateway \
  -e NODE_ENV=loadtest -e LOGIN_LOCK_DISABLED=true -e TRUST_PROXY_HOPS=1 -e JWT_SECRET=<el de tu .env> \
  -e CORS_ORIGINS=http://localhost:5173 -e COOKIE_SECURE=false \
  -e "DATABASE_URL=postgresql://orientacion:orientacion@host.docker.internal:5433/orientacion_carga?connection_limit=20" \
  -e REDIS_URL=redis://host.docker.internal:6380/2 orientacion-api:local
docker run --rm -i -v "$PWD/tests/k6:/scripts" grafana/k6:1.3.0 run /scripts/auth.js \
  -e BASE_URL=http://host.docker.internal:3300 -e MAX_VUS=50 -e RAMPA=1m -e MESETA=2m -e BAJADA=20s

# b) Con 2 réplicas detrás de nginx (:8080), apuntadas a la misma base de carga
export REPLICAS_DATABASE_URL="postgresql://orientacion:orientacion@host.docker.internal:5433/orientacion_carga?connection_limit=10"
export REPLICAS_REDIS_URL=redis://host.docker.internal:6380/2 REPLICAS_NODE_ENV=loadtest
export REPLICAS_LOGIN_LOCK_DISABLED=true REPLICAS_TRUST_PROXY_HOPS=2
docker compose --profile replicas up -d --build
docker run --rm -i -v "$PWD/tests/k6:/scripts" grafana/k6:1.3.0 run /scripts/auth.js \
  -e BASE_URL=http://host.docker.internal:8080 -e MAX_VUS=50 -e RAMPA=1m -e MESETA=2m -e BAJADA=20s

# Al terminar: docker stop orientacion-api-carga; docker compose --profile replicas down;
# DROP DATABASE orientacion_carga
```

Con las réplicas levantadas (y `REPLICAS_TRUST_PROXY_HOPS=1`), `node docker/verificar-replicas.mjs` comprueba que la sesión (login en una réplica y refresh en la otra), el bloqueo por intentos y el rate limiting se comparten entre ambas (T158).

### 4.2 Resultados en local (2026-11-29)

PC de desarrollo con Windows 11, 16 hilos y 16 GB; la API, PostgreSQL, Redis y k6 en la misma máquina. bcrypt de costo 12: ~210 ms por hash y ~36 hash/s con 8 hilos. Resúmenes completos en `tests/k6/resultados/`.

| Escenario | VU | login p95 | registro p95 | password p95 | sesion p95 | refresh p95 | Errores | ¿Umbrales? |
|---|---|---|---|---|---|---|---|---|
| 1 API, Node nativo en Windows | 50 | 850 ms | 1250 ms ✗ | 1990 ms ✗ | 23 ms | 40 ms | 0 % | No |
| 1 API en Docker (Linux) | 50 | 236 ms | 249 ms | 438 ms | 15 ms | 29 ms | 0 % | Sí |
| 2 réplicas + nginx | 50 | 232 ms | 241 ms | 431 ms | 15 ms | 27 ms | 0 % | Sí |
| 1 API en Docker (Linux) | 150 | 839 ms | 1980 ms ✗ | 2740 ms ✗ | 19 ms | 36 ms | 0 % | No |
| 2 réplicas + nginx | 150 | 360 ms | 395 ms | 622 ms | 47 ms | 84 ms | 0 % | Sí |

**Lectura**: las rutas que usan bcrypt (login, registro y, sobre todo, el cambio de contraseña, que hace dos) son las que se degradan; sesión y refresh siguen muy por debajo de 500 ms. Una sola réplica (con su *threadpool* de 8 hilos) se satura entre 50 y 150 VU; con 2 réplicas, 150 VU cumplen todos los umbrales. Node nativo en Windows rinde bastante menos con bcrypt que la misma API en Linux, así que las cifras representativas son las de los contenedores. La meta de 500 VU no se puede medir en esta PC (el generador de carga y la API comparten la CPU): se mide después del despliegue.

### 4.3 Prueba completa de 500 VU (después del despliegue)

> **F02:** la prueba en staging se lanza con el workflow `.github/workflows/carga.yml`, que aplica los pasos 1–3 y 6 por sí solo (excepto borrar las cuentas `k6-*`). Instrucciones en [docs/operacion/runbook.md](../../docs/operacion/runbook.md) (T102) y resultados en [docs/operacion/carga-500.md](../../docs/operacion/carga-500.md). Lo que sigue describe la prueba manual.

1. Usa un entorno de *staging* con la misma infraestructura que producción (Railway: API con 2 o más réplicas y el worker; PostgreSQL y Redis gestionados), **nunca producción**: el script crea cuentas.
2. Despliega la API con `NODE_ENV=loadtest`, `LOGIN_LOCK_DISABLED=true`, `BCRYPT_COST=12` y el `TRUST_PROXY_HOPS` que haga respetar la `X-Forwarded-For` de k6. Si delante hay Cloudflare (que sobrescribe la cabecera), lanza la prueba contra el dominio de Railway sin Cloudflare o reparte la carga entre varias máquinas.
3. Agrega a `CORS_ORIGINS` el origen que enviará k6 (`-e ORIGEN=...`).
4. Corre k6 desde una máquina distinta de la API, cerca de la región del despliegue (o con Grafana Cloud k6):
   ```bash
   k6 run tests/k6/auth.js -e BASE_URL=https://<api-staging> -e ORIGEN=https://<app-staging> \
     --summary-export=tests/k6/resultados/staging-500vu.json
   ```
   Los valores por defecto ya son `MAX_VUS=500`, `RAMPA=2m`, `MESETA=3m` y `BAJADA=30s`.
5. Si `password`, `registro` o `login` superan p95 < 1000 ms, la palanca es la CPU para bcrypt: más réplicas o más vCPU por réplica (con `UV_THREADPOOL_SIZE` ≈ número de vCPU). No bajes el costo de bcrypt para pasar la prueba (principio IX).
6. Al terminar, vuelve a `NODE_ENV=production` y `LOGIN_LOCK_DISABLED=false`, y borra la base de *staging* o las cuentas `k6-*@prueba.local`.

## 5. Accesibilidad

Las pruebas E2E ejecutan `checkA11y` (`frontend/e2e/utils/a11y.ts`) en cada pantalla de [contracts/ui-rutas.md](./contracts/ui-rutas.md): axe sin violaciones `serious` ni `critical` (WCAG 2.1 A y AA, contraste incluido), un solo `<h1>` y controles táctiles de al menos 44 × 44 px. `pantallas.spec.ts` comprueba además que el foco va al primer campo con error. Lighthouse en `/`, `/registro/datos`, `/ingresar` y `/perfil` debe dar Accesibilidad ≥ 90 (SC-010).

**Resultados de Lighthouse 13 (perfil móvil, categoría Accesibilidad), 2026-11-29**, sobre el build de producción servido con `vite preview`:

| Pantalla | Modo | Puntaje | Auditorías fallidas |
|---|---|---|---|
| `/` | navigation | 100 | — |
| `/ingresar` | navigation | 100 | — |
| `/registro/datos` | snapshot (se llega recorriendo los pasos 1 y 2: la contraseña vive solo en memoria) | 100 | — |
| `/perfil` | snapshot (con la sesión iniciada desde `/ingresar`) | 100 | — |

## 6. Validación automatizada de la tabla del §3

`node tests/validacion/quickstart-f01.mjs` recorre las filas 1 a 15 en un celular emulado contra un entorno **aislado** (base `orientacion_validacion`, API en :3500 con `JWT_ACCESS_TTL=60`, `vite preview` en :4175); el encabezado del script explica cómo levantarlo. Resultado y desviaciones: [checklists/validacion-f01.md](./checklists/validacion-f01.md).
