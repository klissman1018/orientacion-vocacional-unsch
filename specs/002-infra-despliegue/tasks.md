---

description: "Lista de tareas de F02 · Infraestructura y despliegue"
---

# Tasks: F02 · Infraestructura y despliegue

**Input**: documentos de diseño en `specs/002-infra-despliegue/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: son **obligatorios** (principio VIII de la constitución). Todo cambio de código escribe primero su prueba y la ve fallar.
- **Backend**: Jest (unitarias) y Supertest (integración).
- **Frontend**: Vitest.
- **Scripts de `infra/`**: `node --test`, con `fetch` simulado.
- **Despliegue**: humo con k6 y Playwright.
- **Borde**: `tests/validacion/borde-f02.mjs`.

La infraestructura en la nube se valida con las ejecuciones reales descritas en [quickstart.md](./quickstart.md).

**Organization**: por historia de usuario de spec.md. El orden de las fases sigue la prioridad: primero las P1 (US1, US7, US2, US3), luego las P2 (US4, US5, US6, US8).
- US7 (secretos) va antes que US2, porque el despliegue continuo no debe empezar sin el escaneo de secretos.

**[DUEÑO]**: tarea que **solo puede hacer el dueño de las cuentas** (crear cuentas y tokens, conectar el dominio, aprobar acciones en producción).
- Se describe paso a paso en `docs/operacion/runbook.md`.
- No se marca `[x]` hasta que el dueño confirme que la hizo.
- Las tareas que dependen de ella esperan.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (otro archivo y sin depender de tareas pendientes).
- **[Story]**: historia a la que pertenece (US1…US8).
- Rutas relativas a la raíz del monorepo.

## Path Conventions

- **Infraestructura**:
  - `infra/railway/`, `infra/cloudflare/`, `infra/respaldos/`;
  - `docker/respaldo/`;
  - `.github/workflows/`.
- **Backend**: `backend/src/shared/…`; pruebas unitarias junto al código (`*.spec.ts`); integración en `backend/test/*.e2e-spec.ts`.
- **Frontend**: `frontend/src/shared/…`; Vitest junto al código; E2E en `frontend/e2e/`.
- **Operación**: `docs/operacion/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: carpetas, herramientas, gobernanza y cuentas.

- [x] T001 [DUEÑO] Aprobar y aplicar la enmienda MINOR v1.1.0 → v1.2.0 (**aprobada por el dueño el 2026-11-29 con el texto de R-20, sin cambios**; la aplica el agente) de [research R-20](./research.md) en `.specify/memory/constitution.md`, con su *Sync Impact Report*:
  - Flujo de trabajo: promoción de `main` a staging y luego a producción.
  - Principio IV y Restricciones Tecnológicas: Cloudflare Workers (archivos estáticos) en lugar de Pages; R2 también para respaldos cifrados.
  - "Last Amended" con la fecha de hoy.
  - Revisar las plantillas de `.specify/templates/`.
- [x] T002 [P] Crear `infra/railway/`, `infra/cloudflare/`, `infra/respaldos/`, `docker/respaldo/` y `docs/operacion/`. Escribir `docs/operacion/runbook.md` con el índice y la sección "Tareas del dueño de las cuentas", una casilla por cada tarea [DUEÑO] de este archivo (T005, T006, T022, T023, T024, T037, T041, T042, T064, T081, T090, T091, T093, T102, T111), con pasos numerados y capturas opcionales.
- [x] T003 [P] Añadir bloques en `eslint.config.mjs` para `infra/**/*.mjs` (globales de Node, `no-console` desactivado), igual que `docker/**/*.mjs`. Añadir a `package.json` raíz el script `test:infra` (`node --test "infra/**/*.test.mjs"`: con un patrón explícito, Node 22 y 24 buscan las pruebas de forma recursiva y terminan en 0 si aún no hay ninguna).
- [x] T004 [P] Añadir `wrangler` (versión exacta) a las `devDependencies` de `frontend/package.json` y decidir sus scripts de instalación en `allowScripts` del `package.json` raíz (`workerd`, `esbuild`). Ejecutar `npm audit --omit=dev` y actualizar `docs/seguridad-dependencias.md` con las dependencias nuevas.
- [x] T005 [DUEÑO] Crear o confirmar las cuentas según `docs/operacion/runbook.md`:
  - **Railway**, plan Hobby, con los límites de uso: alerta de correo en 10 USD y límite duro en 15 USD.
  - **Cloudflare**: zona `impulsov.com` activa y el `Account ID`.
  - **Sentry**: proyectos `impulsov-api` e `impulsov-web`.
  - **Better Stack**: cuenta gratuita con el correo del equipo.
  - **GitHub**: activar el *secret scanning* y la *push protection* del repositorio.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: cliente de Railway, imagen desplegable y los cambios de seguridad del backend sin los que ningún entorno puede ponerse en línea (FR-020, FR-026).

**⚠️ CRITICAL**: ninguna historia empieza antes de terminar esta fase.

### Railway

- [x] T006 [DUEÑO] Crear el proyecto de Railway `impulsov` (región US East) y sus servicios en los entornos `production` y `staging`, según [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §1–§3:
  - `api`, `worker`, `postgres` (imagen 16 fijada) y `redis`, con el TCP proxy público desactivado;
  - un *project token* por entorno;
  - los GitHub Environments `staging` y `production` (solo la rama `main`), con `RAILWAY_TOKEN` y las variables de ids.
- [x] T007 Verificar contra el esquema vivo de Railway (`railway api describe ServiceInstanceUpdateInput` y una prueba en staging con el token del entorno):
  - si `serviceInstanceUpdate` acepta `source.image` y `preDeployCommand`;
  - si un *project token* puede usarlo;
  - si `railway ssh --service api --environment staging -- node -e "console.log(1)"` funciona con el *project token* (operaciones puntuales, R-04), o si hace falta el comando puntual de Railway.

  Registrar el resultado en [research.md](./research.md) R-04 y R-05 y elegir el camino principal o la alternativa con `crane` y etiquetas por entorno.
- [x] T008 [P] Escribir `infra/railway/railway.test.mjs` (`node --test`, `fetch` simulado) para los comandos de [contracts/pipeline-despliegue.md](./contracts/pipeline-despliegue.md):
  - `desplegar` espera hasta `SUCCESS` y falla con `FAILED`, `CRASHED`, `REMOVED` o al agotarse el tiempo;
  - `vigente` devuelve el último `SUCCESS`;
  - `revertir` llama a `deploymentRollback`;
  - `despertar` reintenta los 502 hasta recibir 200;
  - `escalar` cambia `numReplicas`;
  - `verificar` informa las diferencias;
  - un error GraphQL dentro de una respuesta HTTP 200 se trata como fallo;
  - nunca imprime el token.
- [x] T009 Implementar `infra/railway/railway.mjs` (ESM, sin dependencias, Node 22) con los comandos del contrato, según la variante elegida en T007, y la configuración esperada por entorno para `verificar`, hasta que pase T008.

### Imagen de la API y del worker

- [x] T010 [P] Mover `prisma` de `devDependencies` a `dependencies` en `backend/package.json` (misma versión) y regenerar `package-lock.json`.
  - En `backend/Dockerfile`, añadir `ARG APP_VERSION` y `ENV APP_VERSION` en la etapa `runtime`.
  - Comprobar `docker build -f backend/Dockerfile --build-arg APP_VERSION=local .` y `docker run --rm <img> npx prisma --version`.
  - Actualizar el comentario del encabezado: el comando previo de Railway es `npx prisma migrate deploy`.
- [x] T011 [P] Prueba en `backend/src/shared/observabilidad/sentry.spec.ts`: `release` toma `APP_VERSION` y `environment` toma `SENTRY_ENVIRONMENT` (por defecto `NODE_ENV`).
  - Implementarlo en `backend/src/shared/observabilidad/sentry.ts`.
  - Añadir `APP_VERSION` al log de arranque de `backend/src/main.ts` y `backend/src/worker.ts`.

- [x] T012 Compilar los scripts puntuales dentro de la imagen ([research R-04](./research.md)):
  - crear `backend/tsconfig.scripts.json` (incluye `prisma/seed.ts` y `scripts/*.ts`; salida `dist/scripts/`) y el script `build:scripts`, encadenado en `build` de `backend/package.json`; *(hecho con esbuild en lugar de `tsconfig.scripts.json`: `tsc` no deja la salida plana porque los scripts importan `../src`; ver R-04)*
  - en `backend/Dockerfile`, copiar `dist/scripts/` a la etapa `runtime`;
  - los scripts leen `DATABASE_URL` del entorno y no dependen de `tsx`; los comandos de desarrollo (`db:seed`, `legal:publicar`…) siguen con `tsx`.

  Prueba: `docker run --rm <img> node dist/scripts/seed.js --ayuda` y `node dist/scripts/anonimizar-ahora.js --ayuda` muestran su uso y salen con código 0. Documentar en `docs/operacion/runbook.md` la sección "Operaciones puntuales" (`railway ssh --service api --environment <entorno> -- node dist/scripts/<script>.js …` o el comando puntual).

### Configuración y seguridad del backend (tests first)

- [x] T013 [P] Ampliar `backend/src/shared/config/configuracion.spec.ts` con las reglas de [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §7:
  - `ORIGEN_BORDE_SECRETO` es obligatorio en `production`, con cada valor (separados por coma) de 32 caracteres o más;
  - `IP_CLIENTE_CABECERA` sin `ORIGEN_BORDE_SECRETO` → error;
  - `IP_CLIENTE_CABECERA` es obligatoria en `production`;
  - `WORKER_REPOSO_MIN` se rechaza con `SENTRY_ENVIRONMENT=produccion`;
  - `SENTRY_ENVIRONMENT`, `APP_VERSION` y `WORKER_HEARTBEAT_URL` (URL `https`) son opcionales.
- [x] T014 Implementar esas variables y reglas en `backend/src/shared/config/configuracion.ts` (`reglasDeSeguridad`) y documentarlas en `.env.example`, hasta que pase T013.
- [x] T015 [P] Prueba unitaria en `backend/src/shared/seguridad/origen-borde.middleware.spec.ts`:
  - sin secreto configurado → deja pasar;
  - con secreto y sin cabecera `X-Origen-Borde`, o con un valor incorrecto → 403 Problem Details `origen_no_permitido`;
  - acepta cualquiera de los dos valores durante una rotación;
  - `GET /health` siempre pasa;
  - la comparación es en tiempo constante.
- [x] T016 [P] Prueba unitaria en `backend/src/shared/seguridad/ip-cliente.spec.ts`:
  - con un origen de borde válido e `IP_CLIENTE_CABECERA=cf-connecting-ip` → usa esa cabecera;
  - sin un origen válido → no la usa;
  - `NODE_ENV=loadtest` → primera IP de `X-Forwarded-For`;
  - sin configuración → `trust proxy` con `TRUST_PROXY_HOPS`, como en F01.
- [x] T017 Implementar `backend/src/shared/seguridad/origen-borde.middleware.ts` y `backend/src/shared/seguridad/ip-cliente.ts`, y registrarlos en `backend/src/configurar-app.ts` antes de los limitadores. La IP resuelta debe ser la que usan `@nestjs/throttler` y el bloqueo por intentos de F01. Hasta que pasen T015 y T016.
- [x] T018 Prueba de integración en `backend/test/origen-borde.e2e-spec.ts`:
  - 403 sin la cabecera;
  - 200 con ella;
  - `/health` 200 sin ella;
  - 5 intentos fallidos con el mismo `CF-Connecting-IP` y distintas `X-Forwarded-For` bloquean el par correo + IP de esa IP;
  - un `CF-Connecting-IP` falso sin la cabecera de origen no cambia la IP.
- [x] T019 [P] Prueba en `backend/src/shared/redis/opciones-redis.spec.ts`: las opciones de ioredis usan `family: 0` (o lo respetan si viene en `REDIS_URL`), para la API, el throttler y BullMQ. Implementarlo en `backend/src/shared/redis/opciones-redis.ts`.

**Checkpoint**: `npm run lint`, `npm run test:unit -w backend`, `npm run test:integration -w backend` y `npm run test:infra` en verde. La imagen se construye con el CLI de Prisma. Railway queda listo para recibir imágenes.

---

## Phase 3: User Story 1 - El sistema está en línea en su dominio, solo por HTTPS (Priority: P1) 🎯 MVP

**Goal**:
- `https://impulsov.com` y `https://api.impulsov.com` (producción) y `https://staging.impulsov.com` y `https://api-staging.impulsov.com` funcionan solo por HTTPS.
- `www` redirige al dominio raíz.
- Hay sesión entre la aplicación y la API de cada entorno, sin que una sesión de un entorno valga en el otro.
- Staging no se indexa, muestra un aviso visible y duerme cuando no se usa.

**Independent Test**: [quickstart.md](./quickstart.md) §4 (filas 1–3 y 8 de `borde-f02.mjs`, y la prueba desde el celular) y §6 (staging duerme).

### Tests for User Story 1 ⚠️

- [x] T020 [P] [US1] Prueba en `frontend/src/shared/config/entorno.test.ts`:
  - `impulsov.com` → `https://api.impulsov.com/api/v1` y `produccion`;
  - `staging.impulsov.com` → `https://api-staging.impulsov.com/api/v1` y `staging`;
  - `localhost` y cualquier otro host → `/api/v1` y `local`;
  - `VITE_API_URL` sobrescribe en desarrollo;
  - la versión sale de `VITE_APP_VERSION`.
- [x] T021 [P] [US1] Prueba en `frontend/src/shared/ui/AvisoStaging.test.tsx`:
  - se muestra solo en `staging`, con `role="status"` y el texto "Entorno de pruebas: los datos no son reales";
  - no tapa la navegación (sin `position: fixed` sobre el contenido);
  - no se muestra en `produccion` ni en `local`.

### Implementation for User Story 1

- [x] T022 [US1] [DUEÑO] Conectar el dominio de la API en Railway, según [research R-11](./research.md):
  - añadir `api.impulsov.com` (production) y `api-staging.impulsov.com` (staging) como dominios propios del servicio `api`, sin generar `*.up.railway.app`;
  - copiar el destino del `CNAME` y el `TXT` de verificación a `infra/cloudflare/borde.json` (no son secretos).
- [x] T023 [US1] [DUEÑO] Cargar las variables y la configuración de los servicios `api` y `worker` de cada entorno en Railway, según [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §1–§2:
  - secretos sellados (`JWT_SECRET`, `ORIGEN_BORDE_SECRETO`, `METRICS_TOKEN`, `ADMIN_INICIAL_*`), distintos por entorno;
  - comando previo, healthcheck, réplicas, comando de inicio del worker, `WORKER_HEALTH_PORT=${{PORT}}`;
  - *Serverless* en los cuatro servicios de staging;
  - `ORIGEN_BORDE_PROD` y `ORIGEN_BORDE_STAGING` en el GitHub Environment `infra`.

  Comprobarlo con `node infra/railway/railway.mjs verificar`.
- [x] T024 [US1] [DUEÑO] Crear en Cloudflare el token `CLOUDFLARE_BORDE_TOKEN` (alcance de [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §5, environment `infra`) y el token de despliegue de Workers para los environments `staging` y `production`.
- [x] T025 [P] [US1] Escribir `infra/cloudflare/borde.test.mjs` (`node --test`, `fetch` simulado):
  - `aplicar` hace `PATCH` de los ajustes de zona;
  - `aplicar` hace `PUT` de cada fase de rulesets con las reglas de `borde.json` (por `ref`);
  - crea o actualiza los registros DNS sin duplicar;
  - sustituye `${VAR}` desde el entorno y falla si falta alguna;
  - `--verificar` no escribe y falla con las diferencias;
  - nunca imprime valores sustituidos.
- [x] T026 [US1] Crear `infra/cloudflare/borde.json` con las secciones 1, 2, 3 y 7 de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) (DNS, ajustes de zona, redirección `www` y transformaciones de origen y `noindex`). Implementar `infra/cloudflare/borde.mjs` (`aplicar` y `--verificar`) hasta que pase T025.
- [x] T027 [US1] Implementar `frontend/src/shared/config/entorno.ts` (T020) y usarlo en `frontend/src/shared/http/apiClient.ts` en lugar de `import.meta.env.VITE_API_URL ?? '/api/v1'`. Actualizar `frontend/src/vite-env.d.ts` (`VITE_APP_VERSION`, `VITE_SENTRY_DSN`).
- [x] T028 [US1] Implementar `frontend/src/shared/ui/AvisoStaging.tsx` y su CSS module según DESIGN.md (contraste AA, 44 px si tiene acción) y montarlo en el layout raíz de `frontend/src/app/layouts/`, hasta que pase T021.
- [x] T029 [P] [US1] Crear `frontend/wrangler.jsonc`:
  - Worker `impulsov`, solo de archivos estáticos: `assets.directory: "./dist"`, `not_found_handling: "single-page-application"`, `routes: [{ pattern: "impulsov.com", custom_domain: true }]`;
  - `env.staging`: nombre `impulsov-staging` y dominio `staging.impulsov.com`;
  - `compatibility_date` fijada;
  - scripts `deploy:staging` y `deploy:produccion` en `frontend/package.json`.
- [x] T030 [US1] Aplicar el borde **antes del primer despliegue**: `node infra/cloudflare/borde.mjs aplicar`, con el `CNAME` de `api*` primero en nube gris hasta que Railway muestre la marca verde del certificado, y luego naranja con *Full (strict)* (runbook, R-11). *(Hecho el 2026-11-30 en local: `--verificar --sin-proxy` dio 14 diferencias en la zona vacía; `aplicar --sin-proxy` aplicó 12 cambios; Railway mostró el certificado en `api` y `api-staging`; `aplicar` pasó los 2 `CNAME` a naranja y `--verificar` final dio conforme. Después se renovaron `CLOUDFLARE_BORDE_TOKEN` y `CLOUDFLARE_LECTURA_TOKEN` en el environment `infra`.)*
- [x] T031 [US1] Primer despliegue manual, documentado en `docs/operacion/runbook.md` ("Primer despliegue"):
  1. construir y publicar la imagen en GHCR (paquete público);
  2. `railway.mjs desplegar api` y `desplegar worker` en staging, y comprobar que terminan en `SUCCESS`;
  3. ejecutar el seed **dentro del contenedor `api` de staging**: `railway ssh --service api --environment staging -- node dist/scripts/seed.js` (o el comando puntual de R-04), con el administrador sintético;
  4. `wrangler deploy --env staging`;
  5. lo mismo en producción, con el administrador real;
  6. **réplicas de `api` en producción**: tras T023, `railway.mjs verificar` informó `api.numReplicas` esperado 2, actual 1, aunque el panel muestra 2 réplicas en US East ("Num Replicas us-east4: 1 → 2") y no hay cambios pendientes. Ejecutar `node --env-file=<archivo.env> infra/railway/replicas-diagnostico.mjs` en producción. Según la salida:
     - si `config.deploy.multiRegionConfig` muestra 2 réplicas y `numReplicas` es null: corregir `verificar` para leer las réplicas de `Environment.config` (`multiRegionConfig`, sumando regiones, con `numReplicas` como respaldo), y `escalar` para escribir `multiRegionConfig`; actualizar `railway.test.mjs` y la nota de [research R-05](./research.md);
     - si `serviceInstance.numReplicas` ya es 2 tras el despliegue: no cambiar el script;
     - en cualquier caso, borrar `replicas-diagnostico.mjs` al cerrar la duda.

     *(Resultado: `multiRegionConfig` = `{"us-east4-eqdc4a":{"numReplicas":2}}` y `numReplicas` null, antes y después del despliegue. Se corrigieron `verificar` y `escalar`, se actualizaron `railway.test.mjs` y R-05, y se borró el script.)*

  Comprobar `GET /health` por los dominios de los dos entornos (el DNS y el certificado ya existen por T030). *(Hecho el 2026-11-30 con la imagen `sha256:84126582…` (commit `844cc95`): `api` y `worker` en `SUCCESS` en los dos entornos, seed aplicado, frontend publicado en `staging.impulsov.com` e `impulsov.com`, `/health` correcto y `verificar` conforme. Detalle y problemas encontrados en el runbook, "Primer despliegue".)*
- [x] T032 [P] [US1] Crear `tests/validacion/borde-f02.mjs` con las filas 1, 2, 3 y 8 de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) §8:
  - salida por fila ✓/✗ y código de salida;
  - opción `--base` para apuntar a staging;
  - sin dependencias, con `fetch` y `redirect: 'manual'`.

  Ejecutarlo contra los dos entornos. *(Ejecutado el 2026-11-30 tras T031: staging, filas 1, 3 y 8 ✓; producción, filas 1, 2, 3 y 8 ✓.)*
- [x] T033 [P] [US1] Prueba en `backend/src/worker-reposo.spec.ts`:
  - con `WORKER_REPOSO_MIN=15`, tras 15 min simulados sin trabajos completados, el worker cierra las colas, Prisma y Redis y sale con código 0, con un log claro;
  - cualquier trabajo reinicia el contador;
  - sin la variable, nunca sale.
- [x] T034 [US1] Implementar la salida por inactividad en `backend/src/worker.ts` (y un servicio en `backend/src/shared/colas/`) hasta que pase T033. Crear `.github/workflows/despertar-staging.yml` (`workflow_dispatch`, environment `staging`): `railway.mjs despertar https://api-staging.impulsov.com/health` y redespliegue del worker.
- [x] T035 [US1] Validar [quickstart.md](./quickstart.md) §4 (sin la caché ni el límite) y §6, y registrarlo en `specs/002-infra-despliegue/checklists/validacion-f02.md`:
  - redirecciones, HSTS, sesión en staging, sin sesión cruzada, `noindex` y el aviso;
  - staging pasa a `SLEEPING` tras 30 min sin uso; si la API no se duerme, aplicar la alternativa de R-08 (`dormir-staging.yml`) y registrar la desviación.
  *(§4 ✅, 2026-11-30. §6, 2026-12-01: el worker y PostgreSQL duermen; la API y Redis quedan activos por las conexiones persistentes a Redis, desviación aceptada por el dueño por costo (< USD 1/mes) y disponibilidad; `dormir-staging.yml` descartado (R-08). Cerrada el 2026-12-01; la ejecución de `despertar-staging.yml` (fila 3 de §6) pasa a T051, porque el workflow solo se puede lanzar desde `main`.)*

**Checkpoint**: los dos entornos están en línea por HTTPS en sus dominios; producción tiene 2 réplicas de la API, el worker separado y los servicios administrados (MVP desplegable a mano).

---

## Phase 4: User Story 7 - Ningún secreto en el repositorio (Priority: P1)

**Goal**: cero secretos en el repositorio y su historial, un bloqueo automático en los PR, el inventario de secretos y el procedimiento de rotación.

**Independent Test**: [quickstart.md](./quickstart.md) §9.

### Tests for User Story 7 ⚠️

- [x] T036 [US7] Ejecutar `gitleaks git --redact` (versión fijada) sobre todo el historial y registrar el resultado en `docs/operacion/secretos.md`. *(2026-11-30, gitleaks 8.30.1: 55 commits; 2 hallazgos, los dos valores de prueba, sin nada que rotar; 0 con `.gitleaks.toml`. Registrado en `docs/operacion/secretos.md` §3.)*
  - Si encuentra algo: rotar el secreto, documentarlo y añadir solo los valores de prueba conocidos a `.gitleaks.toml`.
  - Nunca reescribir el historial sin aprobación del dueño.

### Implementation for User Story 7

- [x] T037 [US7] [DUEÑO] Abrir un PR de prueba con una clave falsa con formato real (por ejemplo, `AKIA` + 16 caracteres) en un archivo temporal. Confirmar que el job `secretos` falla y que la *push protection* de GitHub lo detecta. Después, cerrar el PR y borrar la rama. *(2026-11-30: la push protection rechazó una clave AWS falsa (`GH013`); con un `generic-api-key` falso, el PR #4 tuvo `secretos` en rojo. PR cerrado y rama borrada. Detalle en `checklists/validacion-f02.md` §9.)*
- [x] T038 [P] [US7] Crear `.gitleaks.toml` (`[extend] useDefault = true`) con una *allowlist* mínima para los valores de prueba de `.github/workflows/ci.yml` (`secreto-de-ci-solo-para-pruebas-…`, `AdminCi2026`), los de `frontend/e2e/entorno.ts` y los de `docker-compose*.yml`, cada uno con un comentario de por qué no es secreto. *(Allowlist de valores exactos `^…$`, no de rutas; incluye también los dos valores de prueba que encontró T036.)*
- [x] T039 [US7] Añadir a `.github/workflows/ci.yml` el job `secretos`: *(gitleaks 8.30.1 con SHA-256 del tar de linux_x64.)*
  - descarga de gitleaks con suma SHA-256 verificada;
  - `gitleaks git --redact --log-opts="origin/main..HEAD"`;
  - `fetch-depth: 0`.
- [x] T040 [P] [US7] Escribir `docs/operacion/secretos.md`:
  - inventario completo de [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §6 (nombre, dónde vive, propósito, efecto de rotarlo, frecuencia), sin valores;
  - procedimiento de rotación paso a paso para cada uno, incluida la rotación sin corte de `ORIGEN_BORDE_SECRETO` (dos valores) y de la clave de age (conservar la anterior 30 días);
  - qué hacer si se filtra un secreto.
- [x] T041 [US7] [DUEÑO] Configurar en GitHub: *(2026-11-30: `staging`, `production` e `infra` solo `main` sin revisores; `restauracion` se crea en T081 con la misma política. `main`: PR obligatorio con 0 aprobaciones, los 6 checks de la CI obligatorios, *up to date*, sin bypass, sin force push ni borrado. Rotación de prueba sin 403, ver `checklists/validacion-f02.md` §9 fila 5.)*
  - la *deployment branch policy* = `main` en los environments `staging`, `production`, `restauracion` e `infra`;
  - la *branch protection* de `main`: los checks de CI (incluido `secretos`) obligatorios y "Require branches to be up to date".

  Ejecutar la fila 5 de [quickstart.md](./quickstart.md) §9 (rotación de prueba en staging).

- [x] T042 [US7] [DUEÑO] Validar [quickstart.md](./quickstart.md) §9 completo (filas 1–5): el dueño compara en Railway los valores de los secretos de staging y producción (ninguno se repite, FR-033). Registrar el resultado de cada fila, sin valores, en `checklists/validacion-f02.md` (SC-006). *(2026-12-01: filas 1–5 ✅. En Railway, huellas HMAC-SHA256 de `api` y `worker`: ningún secreto se repite entre entornos salvo `SENTRY_DSN`, igual por diseño; `WORKER_HEARTBEAT_URL` pendiente de T090/T091. Fase 4 (US7) cerrada.)*

**Checkpoint**: la CI bloquea secretos y el inventario está completo.

---

## Phase 5: User Story 2 - Un merge a `main` llega solo a producción, o no llega (Priority: P1)

**Goal**: `deploy.yml` lleva cada merge de staging a producción en menos de 15 min. Si algo falla, producción queda intacta o vuelve sola a la versión anterior, y se avisa.

**Independent Test**: [quickstart.md](./quickstart.md) §3, filas 1–9.

### Tests for User Story 2 ⚠️

- [x] T043 [P] [US2] Escribir `tests/k6/humo.js` (1 usuario virtual, umbral `checks==1.0`): *(2026-12-01, `grafana/k6:1.3.0` contra la API local: `completo` 16/16 checks, `lectura` con `DURACION=5s` 30/30, `HUMO_FORZAR_FALLO=1` sale con 99. Tras la eliminación, el `logout` final usa el token restringido de un nuevo login, porque la eliminación cierra todas las sesiones.)*
  - **Modo `completo`**: `/health` con `database` y `redis` en `up`, catálogo, documentos legales, registro de `smoke-<sha>-<n>@prueba.local`, `GET /auth/sesion`, `POST /auth/logout`, `POST /auth/login` (inicio de sesión, FR-014), `GET /auth/sesion`, `POST /auth/refresh` (con `Origin`), `POST /cuenta/eliminacion` y `logout`.
  - **Modo `lectura`**: solo los `GET` públicos y `/health`.
  - Opción `DURACION`, que repite en bucle (para §5).
  - `HUMO_FORZAR_FALLO=1` hace fallar un `check` (prueba de reversión).
  - Cabecera opcional `x-humo` desde `CABECERA_HUMO`, por si Cloudflare desafía las IP de los runners (R-09).
  - Nunca imprime cuerpos.
- [x] T044 [P] [US2] Escribir `frontend/e2e/humo.spec.ts` y `frontend/playwright.humo.config.ts` (sin `webServer`, `baseURL` desde `BASE_URL`, Pixel 7, `testMatch: humo.spec.ts`), y excluir `humo.spec.ts` de `frontend/playwright.config.ts`. Comprobaciones:
  - la página principal con su único `<h1>`;
  - `/ingresar` carga;
  - el primer paso del registro carga sin errores de consola ni violaciones de CSP;
  - las peticiones a la API van al host esperado según `ENTORNO`;
  - el aviso de staging se ve solo con `ENTORNO=staging`;
  - todo de solo lectura.

  *(2026-12-01: 3/3 contra `https://staging.impulsov.com` (`ENTORNO=staging`) y `https://impulsov.com` (`produccion`); con staging y `ENTORNO=produccion` falla (aviso y host). Se ignora solo el 401 de `POST /auth/refresh` al abrir sin sesión. `ENTORNO=local` admite un `vite preview` con la API en el mismo origen.)*

### Implementation for User Story 2

- [x] T045 [P] [US2] Prueba en `frontend/src/app/recarga-chunk.test.ts`, e implementación en `frontend/src/app/recarga-chunk.ts`, registrada en `frontend/src/main.tsx` ([research R-16](./research.md)):
  - ante `vite:preloadError`, recarga una sola vez;
  - usa una marca en `sessionStorage`, envuelta en `try/catch`;
  - no recarga en bucle.

  *(2026-12-01: la marca guarda la hora; dentro de 60 s no se recarga otra vez, y pasado ese tiempo un despliegue posterior sí puede recargar. Sin `sessionStorage` no se recarga. 5 pruebas.)*
- [x] T046 [US2] Crear `.github/workflows/deploy.yml` según [contracts/pipeline-despliegue.md](./contracts/pipeline-despliegue.md):
  - disparadores `push` a `main` y `workflow_dispatch` con la entrada `sha`;
  - `concurrency: deploy` sin cancelar la ejecución en curso;
  - `permissions` mínimos por job;
  - job `construir`: imagen con caché `gha`, `APP_VERSION` y digest de salida; bundle con `VITE_APP_VERSION` como artefacto;
  - job `staging`: despertar → `api` → `worker` y frontend en paralelo → humo con k6 (imagen `grafana/k6` fijada) y Playwright (contenedor `mcr.microsoft.com/playwright` fijado).
- [x] T047 [US2] Añadir a `deploy.yml` el job `produccion` (environment `production`):
  - guarda los despliegues vigentes de `api`, `worker` y el Worker (`wrangler deployments status`);
  - despliega `api`, luego `worker` y el frontend;
  - ejecuta la comprobación en modo lectura;
  - paso `revertir` con `if: failure()`: `railway.mjs revertir` ×2 y `wrangler rollback <versión> -y`, y repite la comprobación;
  - el resultado final (`promovida`, `revertida` o `fallo-reversion`) y la duración por paso van a `$GITHUB_STEP_SUMMARY`.
- [x] T048 [US2] Añadir a `deploy.yml` el job `avisar` (`if: failure()`, `issues: write`): crea o comenta el issue con la etiqueta `despliegue-fallido` (paso, sha, resultado y enlace), sin logs ni datos.

  *(T046–T048, 2026-12-01: `deploy.yml` escrito y validado con actionlint 1.7.7 (con shellcheck). Detalles de la implementación en [contracts/pipeline-despliegue.md](./contracts/pipeline-despliegue.md) (`deploy.yml`, *Implementación*). Se añadió el resultado `fallo-previo` ([data-model §4](./data-model.md)). Aún no se ha ejecutado: se valida en T051.)*
- [x] T049 [P] [US2] Escribir `docs/operacion/migraciones.md` (regla de "expandir y luego contraer", con ejemplos de cambios seguros e inseguros, y `prisma migrate resolve` ante una migración fallida en producción) y añadir `.github/pull_request_template.md` con la casilla "Las migraciones son compatibles con la versión anterior (docs/operacion/migraciones.md)".
- [x] T050 [P] [US2] Escribir en `docs/operacion/runbook.md` las secciones:
  - "Cómo se despliega";
  - "Reversión manual" (`railway.mjs revertir` y `wrangler rollback`, en menos de 10 min);
  - "Desplegar una versión concreta" (`workflow_dispatch` con `sha`);
  - "Qué hacer con un issue `despliegue-fallido`";
  - "Desafíos de Cloudflare a los runners": cómo reconocerlos (403 o página de *challenge* en el humo) y la regla *Skip* por la cabecera `x-humo` (R-09).
- [x] T051 [US2] Validar [quickstart.md](./quickstart.md) §3, filas 1–9: un merge real, 4 fallos provocados antes de producción (build, arranque, migración y humo) y el fallo de la comprobación de producción con `HUMO_FORZAR_FALLO` (y su retirada). Registrar las duraciones y los resultados en `checklists/validacion-f02.md` (SC-001, SC-002).
  - Además (trasladado de T035, §6 fila 3): con `despertar-staging.yml` ya en `main`, ejecutarlo con el worker de staging detenido (*Completed*) y comprobar que termina en verde, que la API responde y que el worker arranca (log "Worker iniciado"). Registrarlo en la fila 3 de §6. *(✅ 2026-12-01: *Despertar staging* #1 en 18 s; worker de nuevo en marcha con la versión `9baae28`.)*

**Checkpoint**: despliegue continuo funcionando, con reversión automática probada.

---

## Phase 6: User Story 3 - El sistema aguanta la temporada de admisión (Priority: P1)

**Goal**: los archivos estáticos inmutables se sirven desde el borde; el catálogo y los documentos legales, desde la caché del borde; nada personal se guarda en caché; producción sigue respondiendo si cae una réplica.

**Independent Test**: [quickstart.md](./quickstart.md) §4 (caché) y §5 (réplica caída).

### Tests for User Story 3 ⚠️

- [x] T052 [P] [US3] Prueba en `frontend/src/shared/http/apiClient.test.ts`: con sesión iniciada, las peticiones a las rutas públicas (`/carreras/opciones`, `/documentos-legales/vigentes`) **no** llevan `Authorization`, y las privadas (`/auth/sesion`, `/perfil`) sí.
- [x] T053 [P] [US3] Ampliar `tests/validacion/borde-f02.mjs` con las filas 4–6 de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) §8:
  - `/assets/*` con `immutable`;
  - 20 peticiones al catálogo y a los documentos legales con al menos 18 `HIT`;
  - `/auth/sesion`, un error 404 de la API y `/api/v1/perfil` sin token nunca son `HIT` y responden `no-store`;
  - fila 12: el catálogo pedido con `Authorization` nunca es `HIT`.
- [x] T054 [P] [US3] Prueba de integración en `backend/test/cache-borde.e2e-spec.ts`:
  - `GET /api/v1/carreras/opciones` y `GET /api/v1/documentos-legales/vigentes` responden `public, s-maxage…` y sin `Set-Cookie`;
  - cualquier respuesta de error de esas rutas responde `no-store`;
  - `GET /auth/sesion` responde `no-store`.

  Corregir el backend solo si falla.

### Implementation for User Story 3

- [x] T055 [US3] Implementar en `frontend/src/shared/http/apiClient.ts` la opción `publica` (o una lista de rutas públicas) que omite `Authorization`, y usarla en las llamadas al catálogo y a los documentos legales de `frontend/src/features/`, hasta que pase T052. *(2026-12-02: ya se cumplía con `autenticar: false` en `catalogo/api.ts` y `legal/api.ts`; sin cambios de código. T052 falla si se quita.)*
- [x] T056 [US3] Añadir a `infra/cloudflare/borde.json` la sección 6 de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) (`cache-publico-api` con la exclusión de las peticiones con `Authorization`, y `sin-cache-api`), con su caso en `infra/cloudflare/borde.test.mjs`, y aplicar con `borde.mjs aplicar`. Si Cloudflare rechaza `http.request.headers.names` en el plan gratuito, usar la alternativa del contrato y registrarlo.
- [x] T057 [P] [US3] Crear `frontend/public/_headers` con la regla `/assets/*` → `Cache-Control: public, max-age=31536000, immutable`. Comprobar con `vite build` que se copia a `dist/` y que `index.html` conserva la cabecera por defecto.
- [x] T058 [US3] Ejecutar `node infra/railway/railway.mjs verificar` en los dos entornos y confirmar `api` con 2 réplicas en producción y 1 en staging (la configuración la carga T023 y la esperada la define T009). Depende del paso 6 de T031 (lectura de réplicas multi-región). *(2026-11-30: `verificar` conforme en production y en staging, con la lectura de `multiRegionConfig`.)*
- [x] T059 [US3] Validar [quickstart.md](./quickstart.md) §4 (caché, SC-004) y §5 (reiniciar una réplica con `humo.js` en bucle, al menos el 99 % de `checks`, SC-009), y registrarlo en `checklists/validacion-f02.md`. *(2026-12-02: §4 ✅; §5 con Redeploy ✅, 1260/1260 checks. 2026-12-11: pérdida de una sola réplica en staging con 2 réplicas ✅, 594/594 checks, sesión abierta; p(95) 5.23 s tras el `kill`, sin errores.)*

**Checkpoint**: caché del borde medida y disponibilidad con réplicas comprobada.

---

## Phase 7: User Story 4 - El borde de red frena el abuso (Priority: P2)

**Goal**: WAF, límite de peticiones en las rutas sensibles, el origen accesible solo por el borde, cabeceras de seguridad, SSL A o superior y un límite de registro de la API que no bloquea a las aulas.

**Independent Test**: [quickstart.md](./quickstart.md) §4 (filas 7, 9, 10 y 11).

### Tests for User Story 4 ⚠️

- [x] T060 [P] [US4] Ampliar `tests/validacion/borde-f02.mjs` con las filas 7 (`--incluir-limite`, solo staging), 9, 10 (petición directa al destino de Railway con `Host` propio: 403 y `/health` 200) y 11 (`--ssllabs`: consulta la API pública de SSL Labs hasta `READY` y exige `A` o `A+` en `impulsov.com`, `api.impulsov.com`, `staging.impulsov.com` y `api-staging.impulsov.com`). *(2026-12-11: fila 9 exige un 403 sin `x-request-id`, es decir, sin llegar a la API, y también cubre `/api/docs`; el destino de la fila 10 sale de `borde.json`. Contra los dos entornos: fila 10 ✓, fila 9 ✗ hasta T065.)*
- [x] T061 [P] [US4] Escribir `infra/cloudflare/certificado-origen.test.mjs`:
  - con un certificado simulado: válido para el nombre y con al menos 21 días → éxito;
  - con un nombre distinto o menos de 21 días → fallo con un mensaje claro.

  *(2026-12-11: escritas; fallan hasta T067 porque `certificado-origen.mjs` no existe. Fijan la interfaz: `evaluar`, `comprobar`, `destinosDe` y `ejecutar`.)*
- [x] T062 [P] [US4] Ampliar `backend/src/shared/limites/limites.spec.ts` (créalo si no existe) y `backend/src/shared/config/configuracion.spec.ts`:
  - el limitador `registro` usa `LIMITE_REGISTRO_IP_MIN` (por defecto 60, rango 1–1000, con el valor inválido rechazado al arrancar).

  Ampliar `backend/test/registro.e2e-spec.ts`: la petición 61 de la misma IP en un minuto devuelve 429 y la 60 no (con `LIMITE_REGISTRO_IP_MIN` por defecto).

  *(2026-12-11: escritas en rojo (límite fijo en 10); en verde desde T063. `crearLimitadores(config)` recibe la configuración.)*

### Implementation for User Story 4

- [x] T063 [US4] Implementar `LIMITE_REGISTRO_IP_MIN` en `backend/src/shared/config/configuracion.ts` y usarlo en `crearLimitadores()` de `backend/src/shared/limites/limites.ts` (antes `registro: { limit: 10 }` fijo), hasta que pase T062. *(2026-12-11: unitarias 378/378 e integración 152/152 en verde; `crearLimitadores(config)` recibe `Configuracion` en `app.module.ts`.)*
  - Actualizar `.env.example`.
  - Actualizar `specs/001-auth-roles-consent/contracts/api-v1.md` (`POST /auth/registro` · throttle 60/min por IP, configurable con `LIMITE_REGISTRO_IP_MIN`).
  - Añadir en `specs/001-auth-roles-consent/research.md` (R-06) una nota con el cambio y su motivo (F02, R-12).
- [x] T064 [US4] [DUEÑO] Revisar en el panel de Cloudflare que el *Cloudflare Free Managed Ruleset* está activo y que *Bot Fight Mode* está desactivado (R-12). Confirmar en Railway que no existe ningún dominio `*.up.railway.app` en `api`. *(2026-12-11: ruleset activo, Bot Fight Mode desactivado; solo dominios propios en `api`, en los dos entornos. Registrado en `checklists/validacion-f02.md` §4.)*
- [x] T065 [US4] Añadir a `infra/cloudflare/borde.json` las secciones 4 (`bloquear-internos`) y 5 (`limite-auth`: 50 cada 10 s por IP, respuesta 429 en JSON) de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md), con sus casos en `borde.test.mjs`, y aplicar. *(2026-12-11: aplicado por el dueño; fila 9 en verde. Corrección posterior: `/api/docs` se bloquea solo en producción (R-10), pendiente de volver a aplicar.)*
- [x] T066 [US4] Añadir a `frontend/public/_headers` las cabeceras de seguridad de [contracts/borde-cloudflare.md](./contracts/borde-cloudflare.md) §6 (CSP, `Referrer-Policy`, `Permissions-Policy`, `X-Content-Type-Options`).
  - Ajustar la CSP hasta que `npm run test:e2e -w frontend` y `humo.spec.ts` pasen sin violaciones (escuchar `securitypolicyviolation` en el humo).
  - Quitar `'unsafe-inline'` de `style-src` si el build no lo necesita.

  *(2026-12-11: sin `'unsafe-inline'`. `vite preview` sirve las cabeceras de `_headers`; el humo halló una violación de `script-src` por la comprobación de `eval` de Zod 4, corregida con `z.config({ jitless: true })`. E2E 16/16, humo local 3/3 sin violaciones, unitarias del frontend 280/280. En producción se verá tras el despliegue.)*
- [x] T067 [US4] Implementar `infra/cloudflare/certificado-origen.mjs` (`node:tls` con `servername` = host propio contra el destino del `CNAME`) hasta que pase T061. Crear `.github/workflows/verificar-borde.yml` (semanal y `workflow_dispatch`, environment `infra` con el token de lectura) con:
  - `borde.mjs --verificar`;
  - `certificado-origen.mjs`;
  - `borde-f02.mjs` en modo solo lectura;
  - un issue con la etiqueta `borde` si falla.

  *(2026-12-11: T061 15/15 en verde. Contra los orígenes reales, los dos certificados son válidos y les quedan 78 días. `borde-f02.mjs --solo-lectura` rechaza `--incluir-limite`. El workflow solo se puede lanzar cuando esté en `main`.)*
- [x] T068 [US4] Escribir en `docs/operacion/runbook.md` la sección "Certificado de origen (526)": la nube gris para reemitir y la *Configuration Rule* temporal a *Full* solo para el host afectado, registrada como incidente (R-11). *(2026-12-11: sección 7 del runbook. La nube gris queda como último recurso porque corta la API: sin el borde no llega `X-Origen-Borde`.)*
- [x] T069 [US4] Validar [quickstart.md](./quickstart.md) §4 (filas 7, 9, 10 y 11). Guardar en `checklists/validacion-f02.md` la calificación de SSL Labs de los cuatro hosts de los dos entornos (SC-005) y la prueba de un aula simulada: 40 registros desde una IP en 1 min contra staging → 0 respuestas 429. *(2026-12-11: filas 7, 9 y 10 ✅; SSL Labs A+ en los cuatro hosts; aula simulada tras el despliegue #22: 40 × 201, ninguna 429. El primer intento lo frenó el límite de 10/min de la API todavía desplegada. Las cuentas `aula-*@prueba.local` de staging se limpian en T098.)*

**Checkpoint**: borde endurecido y verificado cada semana.

---

## Phase 8: User Story 5 - Los datos se pueden recuperar (Priority: P2)

**Goal**: respaldo diario cifrado en R2 (30 días), aviso si falla, ensayo de restauración en una base temporal que mide RPO y RTO, y reconciliación de eliminaciones.

**Independent Test**: [quickstart.md](./quickstart.md) §7.

### Tests for User Story 5 ⚠️

- [ ] T070 [P] [US5] Escribir `docker/respaldo/prueba-local.sh` (prueba de integración del respaldo):
  1. levanta `docker-compose.test.yml`;
  2. siembra una base `orientacion_respaldo_prueba`;
  3. ejecuta `respaldar.sh` con un *remote* de rclone local (`R2_REMOTO=local:/tmp/r2`), una clave de age de prueba y `HEARTBEAT_URL` hacia un servidor `nc` que registra los pings;
  4. verifica el objeto, su `.sha256`, el descifrado y el `pg_restore --list`, y que el ping fue de éxito;
  5. repite con una `DATABASE_URL` inválida y espera el ping a `/fail` y un código ≠ 0;
  6. ejecuta `restaurar.sh <objeto>` contra una base vacía y comprueba que `restauracion.sql` da todo en `true`.
- [ ] T071 [P] [US5] Prueba en `backend/scripts/reconciliar-eliminaciones.spec.ts`:
  - `--vencidas` anonimiza las cuentas `pendiente_eliminacion` con el plazo vencido (reutiliza `anonimizar-cuenta.service`);
  - `--ids archivo` vuelve a solicitar la eliminación o a anonimizar según el estado que conste en la lista;
  - ignora los ids inexistentes;
  - es idempotente;
  - solo imprime conteos.
- [ ] T072 [P] [US5] Pruebas de los eventos de log:
  - en `backend/src/modules/auth/application/solicitar-eliminacion.service.spec.ts`: registra `cuenta.eliminacion_solicitada` con solo `usuarioId`;
  - en `anonimizar-cuenta.service.spec.ts`: registra `cuenta.anonimizada` con solo `usuarioId`, sin correo.

### Implementation for User Story 5

- [ ] T073 [US5] Implementar los eventos de log en `backend/src/modules/auth/application/solicitar-eliminacion.service.ts` y `anonimizar-cuenta.service.ts` hasta que pase T072.
- [ ] T074 [US5] Implementar `backend/scripts/reconciliar-eliminaciones.ts` (script `reconciliar-eliminaciones` en `backend/package.json`) hasta que pase T071.
- [ ] T075 [US5] Crear `docker/respaldo/Dockerfile` (`postgres:16-alpine` fijado por digest, más `age` y `rclone` con versiones fijadas, usuario no root) y `docker/respaldo/respaldar.sh` y `docker/respaldo/restaurar.sh` (este último para la restauración real como servicio temporal, §5), según [contracts/respaldos.md](./contracts/respaldos.md) §1 (`set -euo pipefail`, el volcado nunca se escribe sin cifrar, un *trap* que hace ping a `/fail`), hasta que pase T070.
- [ ] T076 [P] [US5] Crear `tests/validacion/restauracion.sql` con las comprobaciones de [contracts/respaldos.md](./contracts/respaldos.md) §4. Solo puede devolver conteos y booleanos.
- [ ] T077 [US5] Crear `.github/workflows/respaldo-imagen.yml`: con cambios en `docker/respaldo/**`, construye `…/respaldo:<sha>`, la publica y ejecuta `railway.mjs desplegar respaldo <digest>` en `production`.
- [ ] T078 [US5] Crear `.github/workflows/restauracion.yml` (`workflow_dispatch` con `objeto` y `schedule` el primer lunes del mes, environment `restauracion`, servicio `postgres:16`), con las etapas de [contracts/respaldos.md](./contracts/respaldos.md) §3:
  - tiempos por etapa en el resumen;
  - `shred` del volcado;
  - **sin** `upload-artifact`;
  - cada `psql` filtrado para mostrar solo los resultados de `restauracion.sql`.
- [ ] T079 [P] [US5] Escribir `docs/operacion/respaldos.md`, con:
  - qué se respalda, cuándo, dónde y por cuánto tiempo;
  - cómo comprobar el último respaldo;
  - qué hacer ante el aviso de Better Stack;
  - la restauración real en producción paso a paso ([contracts/respaldos.md](./contracts/respaldos.md) §5);
  - cómo obtener la lista de ids desde los logs de Railway.

  Crear también `docs/operacion/restauraciones.md`, con la tabla de ensayos vacía.
- [ ] T080 [US5] Publicar una versión nueva de la política de privacidad, `backend/prisma/legal/privacidad-v2.md`: los datos de una cuenta eliminada pueden permanecer en respaldos cifrados hasta 30 días (FR-029).
  - Copia de v1 con ese párrafo añadido y la tabla de cambios.
  - El seed la registra.
  - Los usuarios verán "Actualizamos nuestras reglas…" al ingresar (F01).
  - Ampliar `backend/test/legal.e2e-spec.ts` o la prueba equivalente.
  - Publicarla en staging y después en producción **dentro del contenedor `api`**: `railway ssh --service api --environment <entorno> -- node dist/scripts/publicar-documento-legal.js privacidad 2` (o el comando puntual de R-04).
- [ ] T081 [US5] [DUEÑO] Crear la infraestructura de los respaldos:
  1. Bucket R2 privado `impulsov-respaldos`, con la regla de ciclo de vida de 30 días para `produccion/`.
  2. Token R2 de **lectura y escritura** (solo ese bucket) para Railway y token de **solo lectura** para el GitHub Environment `restauracion`.
  3. Par de claves `age-keygen`: la pública en `infra/respaldos/age-publica.txt` (por PR) y la privada en el gestor del dueño y como `AGE_CLAVE_PRIVADA` en `restauracion`.
  4. Heartbeat de Better Stack (24 h, 2 h de gracia).
  5. Servicio cron `respaldo` en el entorno `production` con las variables de [contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md) §4.
- [ ] T082 [US5] Validar [quickstart.md](./quickstart.md) §7: primer respaldo en R2, aviso ante un fallo provocado, ensayo con `restauracion.yml` (revisando que el log no tenga datos) y acceso público inexistente. Registrar el primer ensayo en `docs/operacion/restauraciones.md` y en `checklists/validacion-f02.md` (SC-007).

**Checkpoint**: respaldos diarios con aviso y una restauración probada.

---

## Phase 9: User Story 6 - El equipo se entera antes que los usuarios (Priority: P2)

**Goal**: aviso de caída en menos de 5 minutos, errores de los tres servicios en Sentry sin datos personales, logs consultables por `requestId` y página de estado.

**Independent Test**: [quickstart.md](./quickstart.md) §8.

### Tests for User Story 6 ⚠️

- [ ] T083 [P] [US6] Prueba en `frontend/src/shared/observabilidad/sentry.test.ts`:
  - `init` solo con DSN y fuera de `local`, con `environment` según `entorno.ts` y `release=VITE_APP_VERSION`, y `sendDefaultPii: false`;
  - `beforeSend` elimina los cuerpos, la cabecera `Authorization` y los correos de las URL y los mensajes.
- [ ] T084 [P] [US6] Prueba en `backend/src/shared/observabilidad/error-prueba.controller.spec.ts`: `GET /api/v1/__error-prueba` lanza un error controlado solo con `SENTRY_ENVIRONMENT=staging`, y 404 en cualquier otro entorno.

- [ ] T085 [P] [US6] Prueba en `backend/src/worker-heartbeat.spec.ts`: con `WORKER_HEARTBEAT_URL`, el worker hace `GET` a esa URL cada 5 min solo si Redis y PostgreSQL responden; un fallo de red no tumba el worker; sin la variable no hace nada; nunca registra la URL en los logs.

### Implementation for User Story 6

- [ ] T086 [US6] Implementar el heartbeat del worker en `backend/src/worker.ts` (un servicio en `backend/src/shared/salud/`) hasta que pase T085. Añadir `WORKER_HEARTBEAT_URL` a `.env.example`.
- [ ] T087 [US6] Añadir `@sentry/react` y `@sentry/vite-plugin` (versiones exactas) al frontend. Implementar `frontend/src/shared/observabilidad/sentry.ts` e iniciarlo en `frontend/src/main.tsx`, hasta que pase T083. En staging, `?probar-sentry=1` muestra un botón que lanza un error.
- [ ] T088 [US6] Configurar `frontend/vite.config.ts`:
  - `build.sourcemap: 'hidden'`;
  - `@sentry/vite-plugin` activo solo con `SENTRY_AUTH_TOKEN`, que sube los mapas y los borra de `dist/`.

  Añadir esas variables al job `construir` de `.github/workflows/deploy.yml`.
- [ ] T089 [US6] Implementar `backend/src/shared/observabilidad/error-prueba.controller.ts` y registrarlo solo si `SENTRY_ENVIRONMENT=staging`, hasta que pase T084.
- [ ] T090 [US6] [DUEÑO] Configurar Better Stack:
  - monitor `https://impulsov.com` (palabra clave "Ruta Wari", cada 3 min);
  - monitor `https://api.impulsov.com/health` (200 y `"status":"ok"`);
  - heartbeat del worker de producción (cada 5 min, aviso a los 10 min sin señal), con su URL en `WORKER_HEARTBEAT_URL` del worker de producción en Railway;
  - aviso por correo al equipo, también al recuperarse;
  - página de estado pública de producción con la aplicación, la API y el worker (US6, escenario 4).
- [ ] T091 [US6] [DUEÑO] Cargar `SENTRY_DSN` y `SENTRY_ENVIRONMENT` en Railway (los dos entornos), y `VITE_SENTRY_DSN` y `SENTRY_AUTH_TOKEN` en GitHub. En Sentry: alertas por correo para los errores nuevos de producción y el *data scrubbing* del servidor activado.
- [ ] T092 [P] [US6] Escribir en `docs/operacion/runbook.md` la sección "Observabilidad":
  - dónde ver los logs de cada servicio;
  - consultas de ejemplo en Railway (`@requestId:<id>`, `@level:error`, por servicio y fecha);
  - qué hacer ante cada aviso (caída, error nuevo en Sentry, respaldo fallido, `verificar-borde` fallido);
  - enlace a la página de estado;
  - tabla "De dónde sale cada métrica" (principio X, [research R-15](./research.md)):
    - latencia: logs HTTP de Railway y `responseTime` de los logs de acceso, más el tiempo de respuesta de Better Stack;
    - tasa de error: logs HTTP de Railway filtrados por 5xx y Sentry;
    - throughput: panel de métricas de Railway y conteo de logs HTTP, más `/metrics` bajo demanda con `railway ssh`.

    Para cada una, la consulta concreta.
- [ ] T093 [US6] [DUEÑO] Aprobar y ejecutar con el equipo la simulación de caída de [quickstart.md](./quickstart.md) §8, paso 1 (en una ventana de bajo uso).
- [ ] T094 [US6] Validar el resto de [quickstart.md](./quickstart.md) §8 (errores de prueba en Sentry sin datos personales; búsqueda por `requestId`) y registrarlo en `checklists/validacion-f02.md` (SC-008).

**Checkpoint**: monitoreo y errores operativos.

---

## Phase 10: User Story 8 - Prueba de carga de 500 usuarios documentada (Priority: P2)

**Goal**: la prueba de F01 (quickstart §4.3) con 500 usuarios virtuales contra staging, con la capacidad de producción, resultados documentados y staging restaurado.

**Independent Test**: [quickstart.md](./quickstart.md) §10.

### Tests for User Story 8 ⚠️

- [x] T095 [P] [US8] Ampliar `infra/cloudflare/borde.test.mjs` con:
  - `regla-carga crear <secreto>`, que añade la regla `prueba-carga` (*Skip* de `http_ratelimit`) sin tocar las demás reglas personalizadas;
  - `regla-carga borrar`, que la quita;
  - `--verificar`, que informa una regla `prueba-carga` sobrante;
  - la variante por IP (`--ip`).
- [x] T096 [P] [US8] Ampliar `infra/railway/railway.test.mjs` con `variables <servicio> CLAVE=valor…` (`variableCollectionUpsert` o la mutación vigente, sin redesplegar dos veces) y `escalar`.
- [x] T097 [P] [US8] Prueba para `backend/scripts/limpiar-usuarios-prueba.ts`:
  - `--patron k6-` borra solo `k6-*@prueba.local`;
  - se niega a ejecutarse si `SENTRY_ENVIRONMENT=produccion` o si la base no es de staging ni local.

### Implementation for User Story 8

- [x] T098 [US8] Implementar los subcomandos `regla-carga` en `infra/cloudflare/borde.mjs`, `variables` y `escalar` en `infra/railway/railway.mjs`, y `--patron` y la protección en `backend/scripts/limpiar-usuarios-prueba.ts` (compilado a `dist/scripts/limpiar-usuarios-prueba.js` por T012, para ejecutarlo dentro del contenedor `api` de staging), hasta que pasen T095–T097. *(Pendiente desde T069, resuelto el 2026-12-12: el dueño borró en staging las 50 cuentas `aula-*@prueba.local` del aula simulada y las 1414 `k6-*` con `--patron`.)*
- [x] T099 [P] [US8] Ajustar `tests/k6/auth.js`: cabecera opcional `x-prueba-carga` desde `CABECERA_CARGA`. Crear `tests/k6/catalogo.js` (catálogo y documentos legales con y sin `Cache-Control: no-cache`, p95 por escenario).
- [x] T100 [US8] Crear `.github/workflows/carga.yml` según [contracts/pipeline-despliegue.md](./contracts/pipeline-despliegue.md):
  - entradas `max_vus`, `rampa`, `meseta` y `bajada`;
  - regla temporal, perfil `loadtest`, 2 réplicas, despertar, k6 `auth.js` y `catalogo.js`;
  - un paso `if: always()` que restaura las variables y 1 réplica, borra la regla y limpia las cuentas `k6-*` con `railway ssh --service api --environment staging -- node dist/scripts/limpiar-usuarios-prueba.js --patron k6- --confirmar` (o el comando puntual de R-04);
  - el resumen como artefacto (solo métricas).
  - *Desviación (2026-12-12)*: la limpieza de `k6-*` queda como paso manual del runbook con `railway ssh`, porque el *project token* no sirve para `railway ssh` (T031) y el comando puntual de R-04 no compensa antes de la entrega. El resumen la recuerda como pendiente.
- [x] T101 [US8] Escribir `docs/operacion/carga-500.md` con la plantilla del informe ([data-model §9](./data-model.md)). Actualizar `specs/001-auth-roles-consent/quickstart.md` §4.3 para que remita a `carga.yml` y a ese documento.
- [x] T102 [US8] [DUEÑO] Aprobar y lanzar `carga.yml` con `max_vus=500` en una ventana acordada (staging no debe estar en uso; la sesión T166 no coincide).
- [x] T103 [US8] Registrar los resultados en `docs/operacion/carga-500.md` y `tests/k6/resultados/staging-500vu.txt`:
  - p95 por endpoint, errores, catálogo con y sin caché, réplicas y CPU, y si se cumplen los umbrales (SC-003).
  - Si no se cumplen: analizar, ajustar la capacidad (nunca `BCRYPT_COST`), repetir y documentar cada intento.

  Comprobar que staging volvió a su configuración normal.

**Checkpoint**: SC-003 medido y documentado.

---

## Phase 11: Polish & Cross-Cutting Concerns

- [ ] T104 [P] Actualizar `docs/02-arquitectura-alto-nivel.md` según [research R-21](./research.md):
  - §5 diagrama (Workers, `impulsov.com`, `node:22-bookworm-slim`, respaldo → R2, réplica de lectura como futura);
  - §5.1 entornos;
  - §8: DNS real; límite de 50 cada 10 s solo en inicio de sesión, registro y contraseña, que reemplaza "100/min en `/auth/*`"; R2 para respaldos; SSL strict con vigilancia;
  - §9 pipeline real;
  - ADR-002 modificado, ADR-010 y ADR-011 nuevos.
- [ ] T105 [P] Actualizar `README.md`: sección "Despliegue" (entornos, cómo llega un cambio a producción, enlaces a `docs/operacion/`) y los scripts nuevos (`test:infra`, `deploy:*`).
- [ ] T106 [P] Escribir `docs/operacion/costos.md`:
  - estimación de [research R-18](./research.md);
  - límites de uso (10 USD de alerta, 15 USD de límite duro, qué pasa al alcanzarlo y cuándo subirlo en temporada de admisión);
  - tabla para el costo medido.
- [ ] T107 Revisar que ningún workflow imprime secretos ni datos:
  - `set -x` prohibido;
  - `::add-mask::` en los valores derivados de secretos;
  - ningún `upload-artifact` con datos;
  - `permissions` mínimos y acciones fijadas por SHA o versión exacta en todos los archivos de `.github/workflows/`.
- [ ] T108 Ejecutar `npm run lint`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e -w frontend`, `npm run test:infra` y `docker/respaldo/prueba-local.sh` (todo en verde). Ejecutar `npm audit --omit=dev` y actualizar `docs/seguridad-dependencias.md`.
- [ ] T109 [P] Añadir a `docs/operacion/runbook.md` la sección "Temporada de admisión": subir réplicas o vCPU (`UV_THREADPOOL_SIZE`), revisar el límite duro de gasto y los límites de la API (100/min general, 20/min login) con los logs de 429.
- [ ] T110 Validar [quickstart.md](./quickstart.md) §1, §2 y §11 (costo medido tras 7 días, SC-010). Medir SC-001 con las duraciones de las ejecuciones de `deploy.yml` de esa semana (al menos 9 de cada 10 en < 15 min, con `gh run list --workflow deploy.yml --json`) y cerrar `checklists/validacion-f02.md` con una fila por sección, la evidencia (enlaces a ejecuciones) y las desviaciones.
- [ ] T111 [DUEÑO] Validar [quickstart.md](./quickstart.md) §12 (SC-011): una persona del equipo que no hizo F02 completa una reversión manual y un ensayo de restauración solo con el runbook. Corregir el runbook con sus observaciones.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (fase 1)**: sin dependencias. T005 ([DUEÑO]) bloquea todo lo que use cuentas.
- **T001 (enmienda de la constitución)**: T029 (Workers en lugar de Pages) y T046 (despliegue desde `main`) **no empiezan** sin T001 aplicada.
- **Foundational (fase 2)**: depende de T005.
  - T006 [DUEÑO] → T007 → T009.
  - Los cambios del backend (T010–T019) pueden avanzar en paralelo con T006–T009.
- **US1 (fase 3)**: depende de la fase 2. Es el MVP (despliegue manual).
- **US7 (fase 4)**: depende de la fase 1. Puede ir en paralelo con US1, y **debe terminar antes de US2**.
- **US2 (fase 5)**: depende de US1 (entornos y borde) y de US7 (gitleaks y *branch protection*).
- **US3 (fase 6)**: depende de US1. Su validación usa el humo en bucle de US2 (T043).
- **US4 (fase 7)**: depende de US1. T066 (CSP) usa el humo de US2 (T044).
- **US5 (fase 8)**: depende de la fase 2 y de US1 (producción en línea). Es independiente de US2–US4.
- **US6 (fase 9)**: depende de US1. T088 modifica `deploy.yml` (US2).
- **US8 (fase 10)**: depende de US2 (staging se despliega solo) y de US4 (regla del borde y límite de la API).
- **Polish (fase 11)**: al final. T110 necesita 7 días de producción.

### User Story Dependencies

| Historia | Depende de | Se puede probar sola |
|---|---|---|
| US1 | Fase 2 | Sí: quickstart §4 y §6 |
| US7 | Fase 1 | Sí: quickstart §9 |
| US2 | US1, US7 | Sí: quickstart §3 |
| US3 | US1 (+ T043) | Sí: quickstart §4 (caché) y §5 |
| US4 | US1 (+ T044) | Sí: quickstart §4 (filas 7, 9–11) |
| US5 | US1 | Sí: quickstart §7 |
| US6 | US1 | Sí: quickstart §8 |
| US8 | US2, US4 | Sí: quickstart §10 |

### Within Each User Story

- Las pruebas, antes que la implementación, y deben fallar primero.
- Las tareas [DUEÑO] de una historia, antes de su validación.
- La validación del quickstart cierra cada historia y se registra en `checklists/validacion-f02.md`.

### Parallel Opportunities

- **Fase 2**: T008, T010, T011, T013, T015, T016 y T019 en paralelo (archivos distintos).
- **US1**: T020, T021, T025, T029, T032 y T033 en paralelo.
- **US7**: T038 y T040 en paralelo; US7 completa en paralelo con US1.
- **US2**: T043, T044, T045, T049 y T050 en paralelo antes de `deploy.yml`.
- **Tras US2**: US3, US4, US5 y US6 pueden avanzar en paralelo (archivos distintos, salvo `borde.json`, `_headers` y `deploy.yml`, que se editan en serie).

---

## Parallel Example: Phase 2

```text
Task: "T008 infra/railway/railway.test.mjs"
Task: "T013 configuracion.spec.ts (reglas de ORIGEN_BORDE_SECRETO, IP_CLIENTE_CABECERA…)"
Task: "T015 origen-borde.middleware.spec.ts"
Task: "T016 ip-cliente.spec.ts"
Task: "T019 opciones-redis.spec.ts (family=0)"
Task: "T010 prisma a dependencies + APP_VERSION en el Dockerfile"
```

## Parallel Example: User Story 2

```text
Task: "T043 tests/k6/humo.js (modos completo/lectura)"
Task: "T044 frontend/e2e/humo.spec.ts + playwright.humo.config.ts"
Task: "T045 recarga-chunk.ts (+ prueba)"
Task: "T049 docs/operacion/migraciones.md + plantilla de PR"
Task: "T050 runbook: despliegue y reversión"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Fase 1 (con T005 [DUEÑO]) y fase 2.
2. US1: los dos entornos en línea por HTTPS, desplegados a mano (T030), con el borde básico.
3. **Parar y validar** con quickstart §4 y §6. El sistema ya es usable en `impulsov.com` y la sesión de usabilidad T166 se puede hacer en staging.

### Incremental Delivery

1. US7: secretos bajo control antes de automatizar.
2. US2: despliegue continuo. Desde aquí, cada cambio de F02 llega solo a producción.
3. US3 y US4: caché, capacidad y endurecimiento del borde.
4. US5 y US6: recuperación y observabilidad.
5. US8: la prueba de 500 usuarios, que cierra SC-009 de F01.
6. Polish: documentación, costo medido y validación por una persona ajena a F02.

### Commits

Un commit por tarea o por grupo coherente, con Conventional Commits y alcance `f02`:
- `feat(f02): …`;
- `ci(f02): …` para los workflows;
- `docs(f02): …`;
- `chore(f02): …`.

Las tareas [DUEÑO] no generan commits salvo cuando producen archivos (por ejemplo, `infra/respaldos/age-publica.txt` o los destinos de DNS en `borde.json`).

---

## Notes

- **Nunca imprimir secretos ni datos personales**: el repositorio es público y sus logs de Actions también.
- **Nunca ejecutar la prueba de carga ni pruebas que escriben contra producción.**
- **No bajar `BCRYPT_COST`** para cumplir latencias (principio IX).
- **Si una verificación de la documentación resulta distinta al implementar** (T007, el campo de cabeceras del WAF gratuito, la salida por inactividad de staging), se aplica la alternativa de research.md y se registra la desviación en `checklists/validacion-f02.md`.
