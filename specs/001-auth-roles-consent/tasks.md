---

description: "Lista de tareas de F01 · Autenticación, roles, perfiles y consentimiento"
---

# Tasks: F01 · Autenticación, roles, perfiles y consentimiento

**Input**: documentos de diseño en `specs/001-auth-roles-consent/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: son **obligatorios**, por el principio VIII de la constitución v1.1.0. Cada historia escribe primero sus pruebas y las ve fallar antes de implementar.
- **Backend unitarias**: Jest.
- **Backend integración**: Jest + Supertest contra PostgreSQL y Redis reales.
- **Frontend**: Vitest.
- **E2E**: Playwright + axe.
- **Carga**: k6.

**Organization**: las tareas se agrupan por historia de usuario (US1–US6 de spec.md) para poder implementar y probar cada una por separado.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (otro archivo y sin depender de tareas pendientes).
- **[Story]**: historia a la que pertenece (US1…US6).
- Rutas relativas a la raíz del monorepo: `backend/`, `frontend/`, `tests/`.

## Path Conventions

- Backend: `backend/src/shared/…`, `backend/src/modules/{auth,catalogo,administracion}/{api,application,domain,infrastructure,jobs}/…`
- Pruebas unitarias del backend junto al código (`*.spec.ts`); integración en `backend/test/*.e2e-spec.ts`.
- Frontend: `frontend/src/{app,features,shared}/…`; pruebas Vitest junto al código (`*.test.ts(x)`); E2E en `frontend/e2e/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: monorepo, herramientas y entornos locales.

- [x] T001 Crear `package.json` raíz con npm workspaces (`backend`, `frontend`), `engines.node >=22.12` y los scripts `dev` (API + worker + Vite con `concurrently`), `lint`, `format`, `build`, `test:unit`, `test:integration` y `test:e2e`; además `.nvmrc` (22) y `.editorconfig`.
- [x] T002 [P] Crear `.prettierrc` (singleQuote, trailingComma all, printWidth 100) y `.prettierignore` en la raíz.
- [x] T003 Crear `eslint.config.mjs` en la raíz con typescript-eslint, eslint-plugin-react-hooks, eslint-config-prettier y una regla `no-restricted-imports` que impida importar `backend/src/modules/*/{api,application,domain,infrastructure}/**` desde otro módulo (solo su `index.ts`); también impide que `domain/` importe `@nestjs/*` o `@prisma/*` (principio I).
- [x] T004 [P] Crear `docker-compose.yml` con `postgres:16` (BD `orientacion`, healthcheck) y `redis:7` (healthcheck, `appendonly yes`), más el perfil `replicas` con 2 servicios API y `nginx` como balanceador, usando `docker/nginx-replicas.conf`.
- [x] T005 [P] Crear `docker-compose.test.yml` con PostgreSQL (BD `orientacion_test`, tmpfs) y Redis efímeros en los puertos 5433 y 6380.
- [x] T006 [P] Crear `.env.example` con todas las variables y comentarios:
  - **Base**: `NODE_ENV`, `PORT`, `DATABASE_URL` (con `connection_limit`), `REDIS_URL`, `CORS_ORIGINS`, `TRUST_PROXY_HOPS`.
  - **Tokens**: `JWT_SECRET`, `JWT_ACCESS_TTL=900`, `REFRESH_TTL_DIAS=7`, `REFRESH_FAMILIA_MAX_DIAS=30`, `COOKIE_SECURE`, `BCRYPT_COST=12`, `UV_THREADPOOL_SIZE=8`.
  - **Bloqueo y eliminación**: `LOGIN_PAR_MAX=5`, `LOGIN_IP_MAX=20`, `LOGIN_EMAIL_MAX_HORA=50`, `LOGIN_BLOQUEO_SEG=900`, `LOGIN_RETRASO_MS=2000`, `LOGIN_LOCK_DISABLED`, `GRACIA_ELIMINACION_DIAS=7`.
  - **Universidad y administrador inicial**: `UNIVERSIDAD_POR_DEFECTO=unsch`, `ADMIN_INICIAL_EMAIL`, `ADMIN_INICIAL_PASSWORD`.
  - **Observabilidad y documentación**: `SENTRY_DSN`, `METRICS_TOKEN`, `SWAGGER_HABILITADO`, `WORKER_HEALTH_PORT`.
  - **Frontend**: `VITE_API_URL`.
- [x] T007 Crear el proyecto NestJS 11 en `backend/`:
  - `package.json` con todas las dependencias de plan.md y los scripts `start:dev`, `start:worker:dev`, `start:prod`, `build`, `db:migrate`, `db:seed`, `test:unit`, `test:integration`, `legal:publicar` y `worker:anonimizar-ahora`.
  - `tsconfig.json` con `strict: true` y `tsconfig.build.json`.
  - `nest-cli.json` y un `src/main.ts` mínimo.
- [x] T008 [P] Crear `backend/jest.config.ts` (unitarias `src/**/*.spec.ts`, con `coverageThreshold` global del 70 % en `src/modules/**/domain/**` y `src/modules/**/application/**`), `backend/jest.integration.config.ts` (`test/**/*.e2e-spec.ts`, `runInBand`, `globalSetup` que ejecuta `prisma migrate deploy` sobre `orientacion_test`) y `backend/test/setup-integracion.ts`.
- [x] T009 Crear el proyecto Vite 7 + React 19 + TypeScript en `frontend/`: `package.json` con las dependencias de plan.md, `tsconfig.json` estricto, `index.html` (`lang="es"`, viewport, theme-color `#FF8A3D`) y `vite.config.ts` con proxy de `/api` a `http://localhost:3000`.
- [x] T010 [P] Crear `frontend/vitest.config.ts` (jsdom, `setupFiles: src/test/setup.ts`) y `frontend/src/test/setup.ts` con `@testing-library/jest-dom`.
- [x] T011 [P] Crear `frontend/playwright.config.ts` con el proyecto `Pixel 7` (Chromium), `webServer` que levanta la API compilada (`npm run start:prod -w backend`) y `vite preview`, `baseURL` y reporter HTML.
- [x] T012 [P] Actualizar `.gitignore` en la raíz: `node_modules/`, `dist/`, `coverage/`, `.env`, `playwright-report/`, `test-results/` y `*.log`.
- [x] T013 [P] Crear `tests/fixtures/reglas-validacion.json` con los casos válidos e inválidos de cada campo de [contracts/reglas-validacion.md](./contracts/reglas-validacion.md) (email, password, anioNacimiento con `anioActual` fijo, nombres, colegio, ciclo, emailTutor y q).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: infraestructura transversal, esquema de datos, sesión base y estructura del frontend que todas las historias necesitan.

**⚠️ CRITICAL**: ninguna historia puede empezar hasta terminar esta fase.

### Backend · shared

- [x] T014 Implementar la validación de variables de entorno al arrancar en `backend/src/shared/config/configuracion.ts` y `backend/src/shared/config/config.module.ts`:
  - clase de variables con class-validator;
  - la API falla si falta `JWT_SECRET` o si tiene menos de 32 caracteres;
  - la API se niega a arrancar si `LOGIN_LOCK_DISABLED=true` y `NODE_ENV=production`.
- [x] T015 [P] Implementar el logger en `backend/src/shared/logger/logger.module.ts` con nestjs-pino en JSON:
  - `genReqId` desde `X-Request-Id` o un UUID v7, devuelto en la cabecera de la respuesta;
  - ocultar `req.headers.authorization`, `cookie`, `set-cookie` y los campos `*.password*`, `*.email*`, `*.emailTutor` y `*.passwordTemporal`.
- [x] T016 [P] Implementar los errores RFC 9457 en `backend/src/shared/errores/`:
  - `codigos.ts`: enum con todos los `code` de contracts/api-v1.md y su HTTP;
  - `problema.exception.ts`;
  - `global-exception.filter.ts`: `application/problem+json` con `type`, `title`, `status`, `detail`, `instance`, `requestId`, `code` y `errors[]`; convierte P2002 de Prisma en 409 y reporta los 5xx a Sentry;
  - `validation.pipe.ts`: `whitelist`, `forbidNonWhitelisted` y `transform`, y devuelve 422 con `errors[{campo, mensaje}]`.
- [x] T017 [P] Implementar `backend/src/shared/prisma/prisma.service.ts` y `prisma.module.ts` (global, `enableShutdownHooks`).
- [x] T018 [P] Implementar `backend/src/shared/redis/redis.service.ts` y `redis.module.ts` con ioredis (reconexión con backoff, `defineCommand` para scripts Lua y `ping()` para la salud).
- [x] T019 Escribir `backend/prisma/schema.prisma` con los modelos `Universidad`, `Carrera`, `Usuario`, `Perfil`, `DocumentoLegal`, `Consentimiento`, `RefreshToken` y `Auditoria`, los enums `Rol`, `EstadoCuenta`, `AreaAcademica`, `TipoDocumentoLegal`, `TipoConsentimiento`, `MotivoRevocacion` y `AccionAuditoria`, `@@map`/`@map` en snake_case, `@default(uuid(7))`, `@db.Timestamptz(6)` y todos los índices y UNIQUE de [data-model.md](./data-model.md), incluidos `@@index([usuarioId])` en `Auditoria`, `@@index([documentoId])` en `Consentimiento` y `@@index([carreraId])` en `Perfil` (principio VI).
- [x] T020 Generar la migración inicial `backend/prisma/migrations/<timestamp>_f01_init/migration.sql` con `prisma migrate dev`. Añadir a mano en el mismo SQL:
  - `CREATE EXTENSION IF NOT EXISTS pg_trgm`;
  - un índice GIN trigram sobre `usuarios.email`;
  - un índice GIN trigram sobre `(coalesce(nombres,'') || ' ' || coalesce(apellidos,''))` en `perfiles`;
  - un índice parcial sobre `usuarios(anonimizar_desde) WHERE estado = 'pendiente_eliminacion'`.
- [x] T021 [P] Escribir pruebas unitarias en `backend/src/modules/auth/domain/politica-contrasena.spec.ts` y `backend/src/modules/auth/domain/correo.spec.ts` que lean `tests/fixtures/reglas-validacion.json` (deben fallar).
- [x] T022 [P] Implementar `backend/src/modules/auth/domain/politica-contrasena.ts`, una función pura `validarContrasena(p)` que devuelve las reglas incumplidas (≥ 8 caracteres, ≤ 72 bytes en UTF-8, una letra `\p{L}`, un número `\p{N}`).
- [x] T023 [P] Implementar `backend/src/modules/auth/domain/correo.ts` con `normalizarCorreo` (trim + minúsculas) y `esCorreoValido` (≤ 254 caracteres).
- [x] T024 [P] Escribir la prueba unitaria `backend/src/modules/auth/domain/avance-perfil.spec.ts`: postulante con solo los nombres → 25 % y `faltantes` correctos; estudiante completo → 100 %; las preferencias sin `sede` cuentan como incompletas; orientador y administrador → `null`.
- [x] T025 [P] Implementar `backend/src/modules/auth/domain/avance-perfil.ts` con `calcularAvance(rol, perfil)` → `{ porcentaje, faltantes } | null` (campos por rol de [data-model.md](./data-model.md), sección *Avance del perfil*).
- [x] T026 [P] Crear `backend/prisma/seed-data/carreras-unsch.ts` con una **lista provisional** de las carreras profesionales de la UNSCH (nombre, slug, `areaAcademica`), con un comentario `// PROVISIONAL: pendiente de verificar con el prospecto de admisión vigente de la UNSCH` y la constante exportada `CARRERAS_VERIFICADAS = false`. El seed muestra un *warning* mientras sea `false`. La verificación contra el prospecto queda registrada en T167.
- [x] T027 [P] Redactar en Markdown `backend/prisma/legal/terminos-v1.md` y `backend/prisma/legal/privacidad-v1.md`:
  - lenguaje sencillo para adolescentes, en tú;
  - qué datos se recogen (correo, año de nacimiento, nombres, colegio o carrera y ciclo, preferencias), para qué se usan, derechos ARCO, eliminación con 7 días de gracia, menores de 14 a 17 con autorización del tutor y menores de 14 excluidos;
  - Ley N.° 29733;
  - un encabezado "Borrador v1 pendiente de aprobación por la universidad".
- [x] T028 Implementar `backend/prisma/seed.ts`, idempotente con `upsert`:
  - universidad UNSCH (`slug unsch`), carreras de T026 y documentos legales v1 de T027 (`publicado_at = now()`);
  - administrador inicial desde `ADMIN_INICIAL_EMAIL` y `ADMIN_INICIAL_PASSWORD` con `validarContrasena`, bcrypt de costo `BCRYPT_COST`, `debe_cambiar_password = true` y un perfil vacío (sin año de nacimiento), igual que el personal creado por el administrador en US5;
  - si faltan las variables o la contraseña no cumple la política, el script termina con código 1.
- [x] T029 [P] Implementar el contexto por petición en `backend/src/shared/tenant/contexto-peticion.ts` (AsyncLocalStorage con `universidadId`, `usuarioId`, `requestId` e `ip`) y `backend/src/shared/tenant/tenant.interceptor.ts`.
- [x] T030 [P] Crear los decoradores en `backend/src/shared/auth/decoradores.ts`: `@Public()`, `@Roles(...roles)`, `@PermitirPendientes()`, `@PermitirScope('cancelar_eliminacion')` y `@UsuarioActual()` (que devuelve `{ sub, uid, rol, sid, scope }`). Añadir `backend/src/shared/auth/politica-cache.decorator.ts` con `@PoliticaCache('no-store' | { edge: segundos, swr: segundos })`.
- [x] T031 Implementar `backend/src/modules/auth/application/tokens.service.ts`:
  - firma el access JWT HS256 con `sub`, `uid`, `rol`, `sid`, `scope` y `pend` (`{ dcp: debeCambiarPassword, docs: documentosPendientes>0 }`), con TTL `JWT_ACCESS_TTL`;
  - genera el refresh token opaco de 32 bytes en base64url y calcula su `sha256`;
  - incluye un helper `backend/src/shared/auth/cookie-refresh.ts` para poner y borrar la cookie `rt` (`HttpOnly`, `Secure` según `COOKIE_SECURE`, `SameSite=Strict`, `Path=/api/v1/auth`, `Max-Age` de 7 días).
- [x] T032 Implementar `backend/src/modules/auth/infrastructure/refresh-tokens.repository.ts` con `crearFamilia`, `rotar` (un `UPDATE … WHERE id AND revocado_at IS NULL` atómico; si afecta 0 filas devuelve `reutilizado`), `revocarFamilia(familiaId, motivo)`, `revocarTodasDelUsuario(usuarioId, motivo, exceptoFamilia?)` y `borrarVencidos(antesDe)`.
- [x] T033 Implementar `backend/src/modules/auth/infrastructure/revocacion.store.ts` en Redis: `revocarSesion(sid)` (`ses:rev:{sid}`, TTL igual al del access token), `revocarUsuarioDesde(usuarioId, epoch)` (`usr:rev:{id}`) y `estaRevocado(sid, usuarioId, iat)` con un solo `MGET`.
- [x] T034 Implementar el guard global `backend/src/shared/auth/jwt-auth.guard.ts`:
  - omite las rutas `@Public`;
  - responde 401 `token_expirado` si el token venció y 401 `sesion_invalida` si es inválido o está revocado (vía `revocacion.store`);
  - rechaza `scope = cancelar_eliminacion` salvo en las rutas `@PermitirScope`;
  - si Redis falla, responde 503 `servicio_no_disponible`.
- [x] T035 Implementar `backend/src/shared/auth/roles.guard.ts` (403 `sin_permiso` si el rol no está en `@Roles`) y `backend/src/shared/auth/estado-cuenta.guard.ts` (con los claims `pend`: 403 `cambio_password_requerido` o 403 `consentimiento_requerido`, salvo en las rutas `@PermitirPendientes`).
- [x] T036 Implementar `backend/src/shared/auth/verificar-rutas.ts`: al arrancar recorre los controladores con `DiscoveryService` y lanza un error si una ruta no tiene `@Public` ni `@Roles` (denegación por defecto, R-07).
- [x] T037 [P] Implementar `backend/src/shared/cache/cache.service.ts` (`obtenerOCalcular(clave, ttl, fn)` e `invalidar(clave | prefijo)`) y `backend/src/shared/cache/cache-headers.interceptor.ts`, que aplica `@PoliticaCache` y usa `Cache-Control: no-store` por defecto.
- [x] T038 [P] Implementar `backend/src/shared/salud/salud.controller.ts`: `GET /health` (`@Public`, fuera del prefijo) con `@nestjs/terminus`, que revisa Prisma (`SELECT 1`) y Redis (`ping`).
- [x] T039 [P] Implementar `backend/src/shared/metricas/metricas.module.ts` con prom-client (histograma `http_request_duration_seconds{metodo,ruta,estado}`, contador de errores e interceptor) y `GET /metrics` protegido con `Bearer METRICS_TOKEN`.
- [x] T040 [P] Implementar `backend/src/shared/observabilidad/sentry.ts` con `@sentry/nestjs`; se activa solo si existe `SENTRY_DSN` y elimina las cookies y el cuerpo de las peticiones de auth.
- [x] T041 Implementar `backend/src/modules/auth/infrastructure/auditoria.repository.ts` y `backend/src/modules/auth/application/auditoria.service.ts`. `registrar(accion, { usuarioId?, entidadId?, cambios? })` toma `universidadId`, `ip` y `requestId` del contexto y rechaza en `cambios` las claves `email`, `password` y `nombres`.
- [x] T042 Configurar el throttler en `backend/src/app.module.ts` con `ThrottlerModule` y `ThrottlerStorageRedisService` (límite por defecto de 100/min por IP; nombres `registro` y `login` para los límites por ruta). Registrar los guards globales en este orden: Throttler → JwtAuth → EstadoCuenta → Roles. Registrar también `TenantInterceptor`, `CacheHeadersInterceptor` y el filtro global.
- [x] T043 Implementar `backend/src/main.ts`:
  - `helmet()`, CORS con `CORS_ORIGINS` y `credentials: true`, `cookie-parser` y `trust proxy` (`TRUST_PROXY_HOPS`);
  - prefijo global `api/v1` excluyendo `health` y `metrics`, y `ValidationPipe` de T016;
  - Swagger en `/api/docs` (desactivado en producción salvo con `SWAGGER_HABILITADO`), `verificar-rutas` y `enableShutdownHooks`.
- [x] T044 Implementar las colas en `backend/src/shared/colas/colas.module.ts` (`@nestjs/bullmq`, conexión `REDIS_URL`, cola `cuentas` con `removeOnComplete: 1000` y `removeOnFail: 5000`), y el worker en `backend/src/worker.ts` y `backend/src/worker.module.ts` (`createApplicationContext` con un servidor HTTP mínimo `GET /health` en `WORKER_HEALTH_PORT`).
- [x] T045 Implementar el módulo catálogo mínimo:
  - `backend/src/modules/catalogo/infrastructure/catalogo.repository.ts`;
  - `backend/src/modules/catalogo/application/catalogo.service.ts`;
  - `backend/src/modules/catalogo/index.ts`, que exporta `CatalogoFacade` con `resolverUniversidad(slug)` y `validarCarrera(universidadId, carreraId)`;
  - `backend/src/modules/catalogo/api/carreras.controller.ts`: `GET /carreras/opciones` paginado (`pagina` ≥ 1; `tamano` de 1 a 100, por defecto 100; respuesta con `items`, `pagina`, `tamano` y `total`; `tamano` > 100 → 422), `@Public`, `@PoliticaCache({ edge: 300, swr: 60 })` y Redis 5 min con la clave `catalogo:{slug}:opciones:p{pagina}:t{tamano}`. Incluye la prueba de integración `backend/test/carreras-opciones.e2e-spec.ts` (paginación, `total`, límite de 100 y cabecera de caché).
- [x] T046 Crear la base de las pruebas de integración en `backend/test/utils/`:
  - `crear-app.ts` (levanta `AppModule` con la configuración de prueba);
  - `limpiar.ts` (`TRUNCATE … CASCADE` de las tablas de F01 y `FLUSHDB` de Redis, conservando UNSCH, carreras y documentos v1 sembrados);
  - `fabricas.ts` (`crearUsuario({rol, estado, anio})`, `iniciarSesionComo(rol)` que devuelve el access token y la cookie, y `crearSegundaUniversidad()`).
- [x] T047 [P] Escribir la prueba de integración `backend/test/salud.e2e-spec.ts`: `GET /health` 200 con `database` y `redis` up, cabecera `X-Request-Id`, formato Problem Details en una ruta inexistente (404) y `Cache-Control: no-store` por defecto.
- [x] T048 [P] Escribir la prueba unitaria `backend/src/shared/auth/verificar-rutas.spec.ts`: un controlador falso sin metadatos hace fallar el arranque.
- [x] T049 [P] Escribir la prueba unitaria `backend/src/shared/logger/redaccion.spec.ts`: un log con `password`, `email` y una cookie no contiene esos valores.

### Frontend · shared y app

- [x] T050 [P] Crear `frontend/src/shared/ui/tokens.css` con todos los tokens de color, tipografía, espaciado, radios y bordes de DESIGN.md §2–4, y `frontend/src/shared/ui/global.css` (reset, `body` con `--fondo`, Nunito 600–900 desde `@fontsource/nunito`, foco visible, `prefers-reduced-motion`).
- [x] T051 [P] Crear `frontend/src/shared/ui/wari/Wari.tsx` (vicuña en SVG con chullo naranja, franja turquesa y pompón amarillo; prop `expresion: 'normal' | 'celebra'`; `role="img"`; `aria-label="Wari, la vicuña guía"`) y `frontend/src/shared/ui/wari/BurbujaWari.tsx` (Wari a la izquierda y burbuja con borde de 2 px y radio de 16 px).
- [x] T052 [P] Crear `frontend/src/shared/ui/boton/BotonPrimario.tsx`, `BotonSecundario.tsx` y `boton.module.css` (borde inferior de 5 px con `--naranja-700`, texto `--sobre-naranja` en MAYÚSCULAS, `:active` con `translateY(3px)`, alto mínimo de 52 px, estado `cargando` con `aria-busy`).
- [x] T053 [P] Crear `frontend/src/shared/ui/campos/CampoTexto.tsx`, `Casilla.tsx` y `campos.module.css` (`label` asociado, error con `aria-describedby` y `role="alert"`, fondo `--fondo-sutil`, alto ≥ 48 px y `font-size` ≥ 16 px para que iOS no haga zoom).
- [x] T054 [P] Crear `frontend/src/shared/ui/Aviso.tsx` (variantes `carga`, `error` con botón "Reintentar", `vacio` y `exito`), `frontend/src/shared/ui/BarraPasos.tsx` ("PASO n DE 3" y barra turquesa) y `frontend/src/shared/ui/OpcionTarjeta.tsx` (radio accesible y estado elegido con borde e icono, no solo color).
- [x] T055 Crear `frontend/src/shared/validacion/reglas.ts` con los esquemas Zod de [contracts/reglas-validacion.md](./contracts/reglas-validacion.md) y los mensajes en español, y la prueba `frontend/src/shared/validacion/reglas.test.ts`, que recorre `tests/fixtures/reglas-validacion.json`.
- [x] T056 [P] Crear `frontend/src/shared/ui/campos/CampoContrasena.tsx`: botón mostrar u ocultar con `aria-pressed` y lista de reglas ("Al menos 8 caracteres", "Al menos una letra", "Al menos un número") que se marcan en vivo con `validarContrasena` de `reglas.ts` y se anuncian con `aria-live="polite"`.
- [x] T057 Implementar el cliente HTTP en `frontend/src/shared/http/`:
  - `token.ts`: access token solo en memoria (`obtener`, `guardar`, `limpiar`);
  - `problema.ts`: parsea Problem Details y expone `ErrorApi { code, status, errors }`;
  - `apiClient.ts`: fetch con `credentials: 'include'` y `Authorization`; ante un 401 `token_expirado` hace un solo `POST /auth/refresh` compartido (*single-flight*) y reintenta una vez; si el refresh falla, emite el evento `sesion-terminada`.
- [x] T058 [P] Escribir la prueba Vitest `frontend/src/shared/http/apiClient.test.ts`: tres peticiones concurrentes con el token vencido provocan **un** solo refresh y las tres se reintentan; si el refresh falla, se emite `sesion-terminada` y no hay bucle.
- [x] T059 [P] Crear `frontend/src/shared/errores/mensajes.ts`, que traduce cada `code` de contracts/api-v1.md al mensaje amable en español.
- [x] T060 Implementar la sesión del frontend en `frontend/src/app/`:
  - `providers/AppProviders.tsx`: `QueryClient` con `retry` solo para errores de red y 5xx;
  - `auth/AuthProvider.tsx`: al arrancar hace `POST /auth/refresh` y expone `usuario`, `estado` (`cargando` | `anonimo` | `autenticado`), `iniciarSesion(sesionDto)` y `cerrarSesion()`, y escucha `sesion-terminada`, ante el cual limpia el estado y navega a `/ingresar?motivo=sesion`;
  - `auth/redirecciones.ts`: orden de contracts/ui-rutas.md.
- [x] T061 Implementar `frontend/src/app/router.tsx` (React Router 7, `createBrowserRouter`, `React.lazy` por grupo de rutas), `frontend/src/app/auth/RutaProtegida.tsx` (`roles`; sin sesión → `/ingresar?volver=`; rol no permitido → `/sin-permiso`), los layouts `frontend/src/app/layouts/LayoutPublico.tsx`, `LayoutUsuario.tsx` (navegación inferior Inicio/Perfil/Cuenta) y `LayoutAdmin.tsx`, y `frontend/src/main.tsx`.
- [x] T062 [P] Crear la página 404 en `frontend/src/app/paginas/NoEncontrado.tsx`.
- [x] T063 Crear `.github/workflows/ci.yml` para `pull_request` hacia `main`, con los trabajos:
  - `lint`: `npm ci`, ESLint, Prettier `--check` y `tsc --noEmit` en ambos workspaces;
  - `unit`: Jest con cobertura en el backend y Vitest en el frontend;
  - `integration`: servicios `postgres:16` y `redis:7`, `prisma migrate deploy` y Supertest;
  - `build`: backend y frontend;
  - `e2e`: servicios, migraciones, seed, `npx playwright install --with-deps chromium` y Playwright, subiendo `playwright-report` como artefacto.

**Checkpoint**: `npm run dev` levanta la API, el worker y el frontend; `/health` responde 200; la CI corre en verde con las pruebas de esta fase.

---

## Phase 3: User Story 1 - Registro con consentimiento (Priority: P1) 🎯 MVP

**Goal**: un postulante o estudiante de 14 años o más crea su cuenta en 3 pasos, acepta términos y privacidad (y la autorización del tutor si tiene de 14 a 17), queda con la sesión iniciada y llega a su inicio. Los menores de 14 años no pueden registrarse. Si se publica una versión nueva de los documentos, se pide aceptarla.

**Independent Test**: desde el celular, registrar un postulante nacido en 2010 y un estudiante adulto; ambos llegan a `/inicio` y en la BD tienen 3 y 2 consentimientos con versión y fecha. Con el año 2013 no se crea nada (quickstart §3, filas 1–3 y 15).

### Tests for User Story 1 ⚠️

> Escribirlas primero y comprobar que fallan.

- [x] T064 [P] [US1] Escribir la prueba unitaria `backend/src/modules/auth/domain/politica-edad.spec.ts` (año actual inyectado: 2012 → 14 años, permitido con tutor; 2013 → `menor_de_14`; 2008 → adulto; 1925 → inválido; casos del archivo de fixtures).
- [x] T065 [P] [US1] Escribir la prueba unitaria `backend/src/modules/auth/domain/consentimientos.spec.ts` (`documentosPendientes(vigentes, aceptados)` devuelve solo los tipos cuya última versión aceptada es menor que la vigente).
- [x] T066 [P] [US1] Escribir la prueba de integración `backend/test/registro.e2e-spec.ts`:
  - **Casos de éxito:**
    - adulto → 201 con `SesionDto`, cookie `rt` y 2 consentimientos con `version_documento` y `aceptado_at`;
    - 2010 con tutor y `emailTutor` → 3 consentimientos;
    - el usuario queda en la universidad UNSCH;
    - `auditoria` registra `registro` sin correo.
  - **Rechazos:**
    - 2010 sin tutor → 422 `tutor_requerido`;
    - 2013 → 422 `menor_de_14` y **0 filas** en `usuarios`;
    - el mismo correo con mayúsculas y espacios → 409 `correo_registrado`;
    - `rol: administrador` → 422;
    - un campo extra `dni` → 422;
    - versiones antiguas → 409 `version_desactualizada`;
    - contraseña `solotexto` → 422.
  - **Concurrencia y límites:**
    - dos peticiones simultáneas con el mismo correo → una 201 y una 409;
    - el registro número 11 en un minuto → 429.
- [x] T067 [P] [US1] Escribir la prueba de integración `backend/test/consentimientos.e2e-spec.ts`: `GET /documentos-legales/vigentes` es público y tiene `Cache-Control: public, s-maxage=600`; tras insertar `terminos` v2, `GET /auth/sesion` muestra `documentosPendientes`, `GET /perfil` responde 403 `consentimiento_requerido`, `POST /consentimientos` con v2 → 200 con `SesionDto` (ver contracts/api-v1.md), y el token renovado ya no tiene pendientes y se conservan las filas anteriores.
- [x] T068 [P] [US1] Escribir la prueba Vitest `frontend/src/features/auth/registro/PasoDatos.test.tsx`: la casilla de tutor aparece solo si la edad es de 14 a 17; las casillas de términos y privacidad empiezan sin marcar; con 2013 se navega a `/registro/menor` sin llamar a la API.
- [x] T069 [P] [US1] Escribir la prueba E2E `frontend/e2e/registro-menor.spec.ts` (Pixel 7): Bienvenida → rol postulante → correo y contraseña → año 2010, tutor, términos y privacidad → `/inicio` con el saludo de Wari, más axe sin violaciones serious ni critical en cada paso. Mide la duración desde la carga de `/` hasta que `/inicio` es visible y falla si supera **60 s** (SC-001); registra la duración en el reporte con `testInfo.annotations`. Segundo caso: con el año 2013 llega a `/registro/menor`.

### Implementation for User Story 1

- [x] T070 [P] [US1] Implementar `backend/src/modules/auth/domain/politica-edad.ts` con `evaluarEdad(anioNacimiento, anioActual)` → `'menor_de_14' | 'requiere_tutor' | 'adulto' | 'invalido'`, y `anioActualLima(now)`.
- [x] T071 [P] [US1] Implementar `backend/src/modules/auth/domain/consentimientos.ts` con `documentosPendientes` y `consentimientosDeRegistro(edad, versiones, emailTutor)`.
- [x] T072 [P] [US1] Implementar `backend/src/modules/auth/infrastructure/documentos-legales.repository.ts` (`vigentes(universidadId)`, la versión mayor con `publicado_at <= now()`) y `backend/src/modules/auth/infrastructure/consentimientos.repository.ts` (`insertarVarios` y `ultimasAceptadas(usuarioId)`).
- [x] T073 [US1] Implementar `backend/src/modules/auth/infrastructure/usuarios.repository.ts`: `crearConPerfil(tx, datos)`, `buscarPorEmail` y `buscarPorId` con su perfil.
- [x] T074 [US1] Implementar `backend/src/modules/auth/application/documentos-legales.service.ts`: vigentes con `CacheService` (clave `legal:{universidadId}:vigentes`, 10 min) e invalidación al publicar.
- [x] T075 [US1] Implementar `backend/src/modules/auth/application/sesion.service.ts`:
  - `abrirSesion(usuario, ua)` crea la familia y devuelve `SesionDto` y la cookie;
  - `construirUsuarioSesion(usuarioId)` devuelve `UsuarioSesionDto` con `documentosPendientes` y el avance real del perfil calculado con `calcularAvance` (fase 2), que es `null` para orientador y administrador.
- [x] T076 [US1] Implementar `backend/src/modules/auth/application/registrar.service.ts`:
  - normaliza el correo y evalúa la edad **antes** de cualquier escritura;
  - compara las versiones vigentes;
  - hace bcrypt con `BCRYPT_COST`;
  - crea usuario, perfil, consentimientos y auditoría `registro` en una transacción `$transaction`;
  - si el correo pertenece a una cuenta `pendiente_eliminacion`, responde 409 `eliminacion_en_curso`;
  - termina con `abrirSesion`.
- [x] T077 [US1] Implementar `backend/src/modules/auth/application/consentimientos.service.ts`: `aceptar(usuarioId, versiones)` inserta solo los pendientes, registra `consentimiento_aceptado` y devuelve un access token nuevo sin `pend.docs`.
- [x] T078 [US1] Crear los DTOs `backend/src/modules/auth/api/dto/registro.dto.ts` (con anidado `consentimientos`), `sesion.dto.ts`, `usuario-sesion.dto.ts` y `aceptar-consentimientos.dto.ts`, con class-validator según [contracts/reglas-validacion.md](./contracts/reglas-validacion.md) y anotaciones `@ApiProperty`.
- [x] T079 [US1] Implementar en `backend/src/modules/auth/api/auth.controller.ts` los endpoints `POST /auth/registro` (`@Public`, `@Throttle({ registro: 10/min })`, 201, cookie) y `GET /auth/sesion` (`@Roles(todos)`, `@PermitirPendientes`, `@PermitirScope`).
- [x] T080 [US1] Implementar `backend/src/modules/auth/api/legal.controller.ts` con `GET /documentos-legales/vigentes` (`@Public`, `@PoliticaCache({ edge: 600, swr: 60 })`) y `POST /consentimientos` (`@Roles(todos)`, `@PermitirPendientes`), y registrar los controladores en `backend/src/modules/auth/auth.module.ts`.
- [x] T081 [US1] Implementar el script `backend/scripts/publicar-documento-legal.ts` (`--tipo`, `--archivo`, `--universidad`): inserta la versión siguiente e invalida la caché de Redis. Añadir `backend/prisma/legal/terminos-v2.md` como ejemplo para el quickstart.
- [x] T082 [P] [US1] Crear `frontend/src/features/auth/api.ts` (`registrar` y `obtenerSesion`) y `frontend/src/features/legal/api.ts` (`obtenerVigentes` y `aceptarDocumentos`) con TanStack Query.
- [x] T083 [P] [US1] Crear la página `frontend/src/features/auth/Bienvenida.tsx`: `BurbujaWari` con "¡Hola! Soy Wari. Descubramos juntos tu camino.", CREAR MI CUENTA (primario), "Ya tengo cuenta" (secundario) y enlaces a los documentos legales.
- [x] T084 [US1] Crear `frontend/src/features/auth/registro/RegistroLayout.tsx` y `frontend/src/features/auth/registro/borrador.ts`: estado compartido de los 3 pasos, guardado en `sessionStorage` **sin la contraseña** y borrado al terminar; el foco va al `<h1>` al cambiar de paso.
- [x] T085 [P] [US1] Crear `frontend/src/features/auth/registro/PasoRol.tsx`: dos `OpcionTarjeta`, "Estoy por postular" y "Ya estudio en la universidad".
- [x] T086 [P] [US1] Crear `frontend/src/features/auth/registro/PasoCuenta.tsx`: correo y `CampoContrasena`, con React Hook Form y `zodResolver` usando `reglas.ts`.
- [x] T087 [US1] Crear `frontend/src/features/auth/registro/PasoDatos.tsx`:
  - selector del año de nacimiento;
  - casilla de tutor y correo del tutor opcional (solo de 14 a 17 años);
  - casillas de términos y privacidad, cada una con enlace que abre el documento en una hoja inferior accesible (`role="dialog"`);
  - CREAR MI CUENTA envía el registro, traduce los errores con `mensajes.ts`, muestra el estado de error de red con "Reintentar" sin perder lo escrito, llama a `iniciarSesion` y navega a `/inicio`.
- [x] T088 [P] [US1] Crear `frontend/src/features/auth/registro/RegistroMenor.tsx`: Wari con "Para usar Ruta Wari necesitas tener al menos 14 años. ¡Te esperamos pronto!" y un botón para volver al inicio.
- [x] T089 [P] [US1] Crear `frontend/src/features/legal/DocumentoLegal.tsx` para `/legal/terminos` y `/legal/privacidad`: react-markdown, versión y fecha, y estados de carga y error.
- [x] T090 [P] [US1] Crear `frontend/src/features/legal/AceptarDocumentos.tsx`: lista de documentos pendientes, enlaces al texto completo, casillas, ACEPTAR Y CONTINUAR, y luego actualizar la sesión y volver a la ruta pedida.
- [x] T091 [US1] Crear `frontend/src/features/inicio/InicioUsuario.tsx` para `/inicio`: `BurbujaWari` con "¡Hola, {nombre}!" (o "¡Hola!" si aún no hay nombre), tarjeta turquesa con el avance **real** del perfil (`usuario.perfil.porcentaje` y la lista de `faltantes`; recién registrado muestra 0 %) con "Completar mi perfil", tarjeta "Muy pronto: descubre tu carrera" y estados de carga y error. Registrar las rutas de US1 en `frontend/src/app/router.tsx`.

**Checkpoint**: US1 funciona por sí sola: registro, consentimiento e inicio, con T064–T069 en verde.

---

## Phase 4: User Story 2 - Inicio y cierre de sesión seguros (Priority: P1)

**Goal**: iniciar sesión con correo y contraseña, renovar la sesión sin pedir la contraseña, cerrar sesión de forma que no pueda reutilizarse, mostrar siempre un mensaje genérico ante credenciales incorrectas y bloquear 15 minutos tras 5 fallos. Incluye el cambio de contraseña.

**Independent Test**: quickstart §3, filas 4–6. Iniciar sesión, superar los 15 minutos sin que se pida la contraseña, cerrar sesión y comprobar que el token anterior ya no sirve, y que 5 fallos producen un 429.

### Tests for User Story 2 ⚠️

- [x] T092 [P] [US2] Escribir la prueba unitaria `backend/src/modules/auth/domain/politica-intentos.spec.ts`: par correo + IP con 5 fallos → bloqueo de 900 s; IP con 20 fallos en total → bloqueo de 900 s; correo con 50 fallos en 3600 s → `retrasoMs = 2000` y `alerta = true`, sin bloqueo; un éxito reinicia el par y conserva el contador por correo.
- [x] T093 [P] [US2] Escribir la prueba de integración `backend/test/login.e2e-spec.ts`:
  - **Credenciales:**
    - correctas → 200 con `SesionDto` y cookie, y se actualiza `ultimo_acceso`;
    - correo inexistente y contraseña incorrecta → 401 `credenciales_invalidas` con un cuerpo idéntico; la diferencia de la mediana de tiempos en 10 intentos es < 100 ms;
    - cuenta suspendida con la contraseña correcta → 403 `cuenta_suspendida`.
  - **Límite correo + IP:**
    - 5 fallos con el correo A desde la IP 1 (`X-Forwarded-For`) → el sexto intento con A desde la IP 1, aunque sea correcto, responde 429 `cuenta_bloqueada_temporalmente` con `Retry-After`;
    - **sin bloqueo para el titular:** con ese bloqueo activo, el titular entra con A desde la IP 2 → 200;
    - desde la IP 1, otro correo B (correcto) → 200, porque el par A + IP 1 no bloquea a B;
    - un éxito reinicia el contador del par.
  - **Límite por IP:**
    - 20 fallos desde la IP 3 repartidos entre 20 correos distintos → el siguiente intento desde la IP 3 con cualquier correo → 429;
    - el titular de esos correos entra desde la IP 4 → 200.
  - **Límite por correo desde todas las IP:**
    - 50 fallos con el correo C desde 50 IP distintas en menos de 1 hora → ningún 429 por correo;
    - el titular entra con C desde una IP nueva → **200** con un tiempo ≥ 2 s (retraso, no bloqueo);
    - existe exactamente una fila `alerta_intentos_masivos` con `emailHash` y sin el correo.
  - **Auditoría:**
    - registra `login_fallido` y `login_bloqueado` sin el correo.
- [x] T094 [P] [US2] Escribir la prueba de integración `backend/test/sesion.e2e-spec.ts`:
  - **Rotación y reutilización:**
    - `POST /auth/refresh` rota la cookie y el token anterior queda `revocado_motivo = rotacion`;
    - reutilizar la cookie anterior → 401 y la familia entera queda revocada (`reutilizacion`);
    - 5 renovaciones seguidas con el TTL corto de prueba mantienen la sesión sin pedir la contraseña y cada access token nuevo funciona (SC-006).
  - **Cierre de sesión:**
    - `POST /auth/logout` → 204; el access token anterior en `GET /auth/sesion` → 401 `sesion_invalida`; la cookie anterior en refresh → 401;
    - con dos sesiones (dos logins), el logout de una no afecta a la otra.
  - **Vencimiento y origen:**
    - un refresh con `expira_at` vencido → 401;
    - una familia de más de 30 días → 401;
    - `Origin` no permitido → 403;
    - un access token vencido (TTL de 1 s en la prueba) → 401 `token_expirado`.
- [x] T095 [P] [US2] Escribir la prueba de integración `backend/test/password.e2e-spec.ts`: `PUT /auth/password` con la contraseña actual incorrecta → 422 `password_actual_incorrecta`; igual a la actual → 422; correcta → 204, la otra sesión del usuario queda revocada, la actual sigue y se registra `cambio_password`.
- [x] T096 [P] [US2] Escribir la prueba E2E `frontend/e2e/sesion.spec.ts`: ingresar con un usuario sembrado → `/inicio`; recargar la página y la sesión se restaura sin pedir la contraseña; cerrar sesión desde `/cuenta` → `/ingresar`; el botón atrás no muestra datos privados; axe en `/ingresar` y `/cuenta`.

### Implementation for User Story 2

- [x] T097 [P] [US2] Implementar `backend/src/modules/auth/domain/politica-intentos.ts` con `decidir({ falloPar, falloIp, falloEmail, bloqueoPar, bloqueoIp }, config)` → `{ bloqueado, retryAfterSeg, retrasoMs, alerta }` que lee la configuración `LOGIN_PAR_MAX`, `LOGIN_IP_MAX`, `LOGIN_EMAIL_MAX_HORA`, `LOGIN_BLOQUEO_SEG` y `LOGIN_RETRASO_MS` definida en `.env.example` (T006).
- [x] T098 [US2] Implementar `backend/src/modules/auth/infrastructure/intentos.store.ts`:
  - script Lua atómico `registrarFallo(eh, ip)`: `INCR` de `login:fail:par:{eh}:{ip}` (TTL 900 s), `login:fail:ip:{ip}` (TTL 900 s) y `login:fail:email:{eh}` (TTL 3600 s), con `EXPIRE` en el primer fallo; crea `login:lock:par:{eh}:{ip}` al llegar a 5 y `login:lock:ip:{ip}` al llegar a 20; al llegar a 50 por correo hace `SET NX login:alerta:{eh}` (TTL 3600 s) y devuelve `alertaNueva`;
  - `consultar(eh, ip)` devuelve `{ bloqueadoSeg, retrasoMs }` con un solo `MGET` (el bloqueo es por par o por IP y **nunca solo por correo**);
  - `registrarExito(eh, ip)` borra el contador y el bloqueo del par, y conserva el contador por correo;
  - respeta `LOGIN_LOCK_DISABLED` (solo con `NODE_ENV=loadtest`).
- [x] T099 [US2] Implementar `backend/src/modules/auth/application/iniciar-sesion.service.ts`:
  - consulta los límites con `intentos.store.consultar`: si hay bloqueo, 429 con `retryAfter`; si el correo está bajo un ataque masivo, espera `retrasoMs` (2 s) sin bloquear el *event loop*; luego busca el usuario por el correo normalizado;
  - si no existe o la cuenta está anonimizada, compara contra un **hash ficticio** precalculado al arrancar;
  - si falla, llama a `registrarFallo`, registra `alerta_intentos_masivos` en auditoría si `alertaNueva` y responde 401 genérico; si la cuenta está suspendida, 403;
  - si todo es correcto, limpia los contadores, actualiza `ultimo_acceso`, registra en auditoría y llama a `abrirSesion`.
- [x] T100 [US2] Implementar `backend/src/modules/auth/application/renovar-sesion.service.ts` (rotación, detección de reutilización con revocación de la familia y `revocarSesion(sid)`, comprobación de estado activo y de vencimiento de 30 días, emisión del access token con los `pend` actualizados) y `backend/src/modules/auth/application/cerrar-sesion.service.ts` (`revocarFamilia(logout)` + `revocarSesion(sid)`, idempotente).
- [x] T101 [US2] Implementar `backend/src/modules/auth/application/cambiar-password.service.ts`: verifica la contraseña actual, aplica la política, rechaza la contraseña igual a la actual, actualiza el hash, pone `debe_cambiar_password = false`, revoca las demás familias (`cambio_password`), escribe `usr:rev` excepto en la sesión actual (reemitiendo el token), registra en auditoría y devuelve un token nuevo sin `pend.dcp`.
- [x] T102 [US2] Implementar `backend/src/shared/auth/origen.guard.ts`, que exige `Origin` ∈ `CORS_ORIGINS` en las rutas que usan la cookie.
- [x] T103 [US2] Añadir a `backend/src/modules/auth/api/auth.controller.ts` los endpoints:
  - `POST /auth/login` (`@Public`, `@Throttle({ login: 20/min })`, 200, cookie; 429 con `Retry-After`);
  - `POST /auth/refresh` (`@Public`, `OrigenGuard`, lee `req.cookies.rt` y borra la cookie en 401);
  - `POST /auth/logout` (`@Roles(todos)`, `@PermitirScope`, `@PermitirPendientes`, `OrigenGuard`, 204);
  - `PUT /auth/password` (`@Roles(todos)`, `@PermitirPendientes`).
  - Añadir sus DTOs en `backend/src/modules/auth/api/dto/login.dto.ts` y `cambiar-password.dto.ts`.
- [x] T104 [P] [US2] Añadir a `frontend/src/features/auth/api.ts` las funciones `iniciarSesion`, `cerrarSesion` y `cambiarContrasena`.
- [x] T105 [US2] Crear la página `frontend/src/features/auth/Ingresar.tsx`: correo, contraseña, INGRESAR, mensaje genérico y aviso de bloqueo con cuenta regresiva desde `Retry-After` (`aria-live`), aviso de suspensión, el mensaje "Tu sesión terminó. Ingresa de nuevo." cuando llega con `?motivo=sesion` (sesión vencida a los 7 días o al tope de 30), y redirección a `?volver=` o al inicio de su rol.
- [x] T106 [P] [US2] Crear la página `frontend/src/features/auth/CambiarContrasena.tsx` (contraseña actual y nueva con `CampoContrasena`, GUARDAR). Con la prop `obligatorio`, muestra el texto "Por seguridad, cambia tu contraseña antes de continuar" y oculta la navegación.
- [x] T107 [US2] Crear la página `frontend/src/features/cuenta/MiCuenta.tsx` para `/cuenta`: correo, "Cambiar contraseña", "Cerrar sesión" (llama a `cerrarSesion`, limpia el token y la caché de TanStack Query y navega a `/ingresar`) y enlaces legales. Registrar las rutas de US2 en `frontend/src/app/router.tsx`.

**Checkpoint**: US1 y US2 funcionan juntas: registro, cierre de sesión, nuevo ingreso, renovación y bloqueo.

---

## Phase 5: User Story 3 - Acceso restringido por rol (Priority: P1)

**Goal**: cada rol solo accede a sus pantallas y acciones, nadie ve datos de otro usuario y se deniega por defecto.

**Independent Test**: con un token de cada rol se recorren todas las rutas de la API y las pantallas de los demás roles, y todas responden 403, `/sin-permiso` o 401 (SC-004).

### Tests for User Story 3 ⚠️

- [x] T108 [P] [US3] Escribir la prueba unitaria `backend/src/modules/auth/domain/politica-roles.spec.ts`: roles que se registran solos = {postulante, estudiante}; única transición permitida = postulante → estudiante.
- [x] T109 [P] [US3] Escribir la prueba de integración `backend/test/rbac.e2e-spec.ts`:
  - **Matriz de roles:**
    - descubre **todas** las rutas registradas con `DiscoveryService` y sus metadatos `@Roles` y `@Public`;
    - para cada ruta privada × los 4 roles, sin token → 401, rol no listado → 403 `sin_permiso` y rol listado → distinto de 401 y de 403.
  - **Aislamiento:**
    - ninguna ruta bajo `/perfil` o `/cuenta` acepta un parámetro `:id`;
    - un token firmado con otra clave → 401.
  - La matriz crece sola cuando US4, US5 y US6 añaden rutas.
- [x] T110 [P] [US3] Escribir la prueba Vitest `frontend/src/app/auth/RutaProtegida.test.tsx`: sin sesión → `/ingresar?volver=/perfil`; postulante en una ruta de administrador → `/sin-permiso`; administrador en `/admin/usuarios` → se renderiza.
- [x] T111 [P] [US3] Escribir la prueba E2E `frontend/e2e/acceso-por-rol.spec.ts`:
  - un postulante abre `/admin/usuarios` → `/sin-permiso` y una llamada directa a `GET /api/v1/admin/usuarios` → 403;
  - un visitante abre `/perfil` → `/ingresar?volver=/perfil` y, tras ingresar, vuelve a `/perfil`;
  - axe en `/sin-permiso`.

### Implementation for User Story 3

- [x] T112 [P] [US3] Implementar `backend/src/modules/auth/domain/politica-roles.ts` con `rolesRegistrables`, `puedeTransicionar(desde, hacia)` y `ROLES_TODOS`, y usarla en `registro.dto.ts` (`@IsIn(rolesRegistrables)`).
- [x] T113 [US3] Revisar todos los controladores existentes y asignar `@Roles` exactos según [contracts/api-v1.md](./contracts/api-v1.md). Exportar `ROLES_TODOS` y la matriz esperada en `backend/test/utils/matriz-roles.ts` para T109.
- [x] T114 [P] [US3] Crear la página `frontend/src/app/paginas/SinPermiso.tsx`: "No tienes permiso para ver esta página." con el botón "Ir a mi inicio", que lleva al inicio según el rol.
- [x] T115 [P] [US3] Crear la página `frontend/src/features/inicio/InicioOrientador.tsx` para `/orientador`: saludo y tarjeta "Muy pronto: reportes y mentorías".
- [x] T116 [US3] Completar en `frontend/src/app/router.tsx` las rutas por rol (`/inicio` para postulante y estudiante, `/orientador`, `/admin/*` para administrador, y `/sin-permiso`), con `RutaProtegida` y la redirección de `/` al inicio del rol si hay sesión. Asegurar en `frontend/src/app/auth/RutaProtegida.tsx` que se conserve `volver` solo cuando es una ruta interna (`/…`, sin `//`), para evitar redirecciones abiertas.

**Checkpoint**: las 3 historias P1 completas; SC-004 verificado automáticamente.

---

## Phase 6: User Story 4 - Completar y editar el perfil (Priority: P2)

**Goal**: postulantes y estudiantes completan su perfil por partes, ven qué falta y lo editan; el postulante puede pasar a estudiante sin aprobación.

**Independent Test**: guardar solo los nombres, salir y volver: se conservan; completar el resto; pasar de postulante a estudiante (quickstart §3, filas 8–9).

### Tests for User Story 4 ⚠️

- [x] T117 [P] [US4] Escribir la prueba de integración `backend/test/perfil.e2e-spec.ts` (el avance usa `calcularAvance`, de la fase 2):
  - **Lectura y guardado parcial:**
    - `GET /perfil` como postulante → 200 con `avance`;
    - `PATCH { nombres }` → 200 y se conserva en un segundo `GET`;
    - `nombres: null` borra el campo.
  - **Validaciones por rol y valor:**
    - `PATCH { ciclo: 15 }` → 422;
    - un postulante envía `carreraId` → 422;
    - un estudiante con `carreraId` de otra universidad o inactiva → 422;
    - nombres solo con espacios → 422;
    - `anioNacimiento` en el body → 422.
  - **Acceso:**
    - un orientador en `GET /perfil` → 403.
  - **Cambio de rol:**
    - `POST /perfil/rol { rol: estudiante, carreraId, ciclo: 1 }` → 200 con un token nuevo de rol estudiante;
    - el access token anterior → 401;
    - `auditoria` registra `cambio_rol`;
    - el colegio se conserva;
    - un estudiante → postulante → 422 `transicion_rol_no_permitida`.
- [x] T118 [P] [US4] Escribir la prueba Vitest `frontend/src/features/perfil/PerfilPage.test.tsx`: el postulante ve "Tu colegio" y no "Tu carrera"; un error 422 de un campo se muestra junto al campo sin borrar lo demás que se escribió.

### Implementation for User Story 4

- [x] T119 [P] [US4] Implementar `backend/src/modules/auth/infrastructure/perfiles.repository.ts` con `obtener(usuarioId)` y `actualizarParcial(usuarioId, cambios)`.
- [x] T120 [US4] Implementar `backend/src/modules/auth/application/perfil.service.ts`: valida los campos según el rol, valida `carreraId` con `CatalogoFacade.validarCarrera` y devuelve el perfil con su avance.
- [x] T121 [US4] Implementar `backend/src/modules/auth/application/cambiar-rol.service.ts`, en una transacción: `puedeTransicionar`, actualizar el rol y opcionalmente `carreraId` y `ciclo`, registrar `cambio_rol` en auditoría, `revocarUsuarioDesde(now)` y reemitir el access token de la familia actual.
- [x] T122 [US4] Crear los DTOs `backend/src/modules/auth/api/dto/actualizar-perfil.dto.ts` (con `PreferenciasDto` anidado), `perfil.dto.ts` y `cambiar-rol.dto.ts`, e implementar `backend/src/modules/auth/api/perfil.controller.ts` con `GET /perfil` y `PATCH /perfil` (`@Roles(postulante, estudiante)`) y `POST /perfil/rol` (`@Roles(postulante)`).
- [x] T123 [P] [US4] Crear `frontend/src/features/perfil/api.ts` (`obtenerPerfil`, `actualizarPerfil` y `cambiarAEstudiante`, invalidando `['perfil']` y `['sesion']`) y `frontend/src/features/catalogo/api.ts` (`obtenerOpcionesCarreras`, que recorre las páginas mientras `pagina * tamano < total`).
- [x] T124 [US4] Crear la página `frontend/src/features/perfil/PerfilPage.tsx` para `/perfil`:
  - secciones con su propio botón "Guardar": "Sobre ti", "Tu colegio" o "Tu carrera" (selector de carrera y ciclo del 1 al 12) y "Preferencias" (modalidad, sede y notificaciones);
  - barra de avance y lista de lo que falta;
  - estados de carga, error y vacío.
- [x] T125 [US4] Crear el diálogo `frontend/src/features/perfil/CambiarAEstudiante.tsx` ("Ya ingresé, ahora soy estudiante": pide carrera y ciclo y confirma). Al terminar actualiza la sesión con el nuevo token y muestra a Wari celebrando, con animación breve que respeta `prefers-reduced-motion`.
- [x] T126 [US4] Enlazar la tarjeta de avance de `frontend/src/features/inicio/InicioUsuario.tsx` con `/perfil` y asegurar que el avance se actualiza al guardar (invalidar `['sesion']` en `frontend/src/features/perfil/api.ts`); registrar la ruta `/perfil` en `frontend/src/app/router.tsx`.

**Checkpoint**: US4 funciona por sí sola sobre la base de US1 (una cuenta para editar).

---

## Phase 7: User Story 5 - Gestión de usuarios por el administrador (Priority: P2)

**Goal**: el administrador lista, busca y filtra los usuarios de su universidad; crea orientadores y administradores; suspende, reactiva y asigna contraseñas temporales. El administrador inicial debe cambiar su contraseña.

**Independent Test**: quickstart §3, filas 10–12. Con el administrador inicial: cambiar su contraseña, crear un orientador, buscarlo, suspenderlo (no puede entrar), reactivarlo (entra) y comprobar que no se puede suspender al último administrador.

### Tests for User Story 5 ⚠️

- [x] T127 [P] [US5] Escribir la prueba unitaria `backend/src/modules/auth/domain/politica-administradores.spec.ts` (no suspenderse a sí mismo; no suspender ni eliminar al último administrador activo) y `backend/src/modules/auth/domain/cuenta.spec.ts` (todas las transiciones válidas e inválidas de la máquina de estados de data-model.md).
- [x] T128 [P] [US5] Escribir la prueba de integración `backend/test/admin-usuarios.e2e-spec.ts`:
  - **Listado y búsqueda:**
    - `GET /admin/usuarios` → páginas de 20 con `total`; `q` busca por correo y por nombre; los filtros `rol` y `estado` funcionan; excluye las cuentas anonimizadas;
    - la respuesta no incluye `preferencias`, `anioNacimiento`, `colegioProcedencia` ni consentimientos;
    - un usuario de otra universidad no aparece y `POST /admin/usuarios/{idDeOtra}/suspender` → 404.
  - **Creación de cuentas:**
    - `POST /admin/usuarios` crea un orientador con `debe_cambiar_password`;
    - al iniciar sesión, ese orientador recibe 403 `cambio_password_requerido` en `/perfil`, pero puede usar `PUT /auth/password`;
    - un correo repetido → 409.
  - **Suspensión y reactivación:**
    - suspender → su login responde 403 y su access token vigente → 401 de inmediato;
    - reactivar → vuelve a iniciar sesión;
    - suspenderse a sí mismo → 409;
    - el último administrador → 409, incluso con dos suspensiones simultáneas entre dos administradores (al final queda ≥ 1 activo).
  - **Contraseña temporal:**
    - revoca sus sesiones y obliga a cambiarla.
  - **Auditoría:**
    - existen `usuario_creado_por_admin`, `cuenta_suspendida`, `cuenta_reactivada` y `password_temporal_asignada` con `entidad_id` del afectado, `usuario_id` del administrador y sin correo ni nombres en `cambios`.
- [x] T129 [P] [US5] Escribir la prueba de integración `backend/test/seed.e2e-spec.ts`: tras el seed existe exactamente un administrador de la UNSCH con `debe_cambiar_password = true`; ejecutar el seed dos veces no duplica nada; sin `ADMIN_INICIAL_PASSWORD` el seed termina con código 1.
- [x] T130 [P] [US5] Escribir la prueba Vitest `frontend/src/features/admin-usuarios/ListadoUsuarios.test.tsx`: la búsqueda espera 300 ms (*debounce*) antes de llamar a la API, el `Paginador` cambia de página, y se muestran el estado vacío ("No hay usuarios con esos filtros") y el de error con "Reintentar".

### Implementation for User Story 5

- [x] T131 [P] [US5] Implementar `backend/src/modules/auth/domain/cuenta.ts` (`transicionar(estado, accion)` según la máquina de estados) y `backend/src/modules/auth/domain/politica-administradores.ts`.
- [x] T132 [US5] Añadir a `backend/src/modules/auth/infrastructure/usuarios.repository.ts`:
  - `listarParaAdmin(universidadId, filtros, pagina, tamano)`, con trigram sobre el correo y el nombre, orden por `created_at desc` y `count`;
  - `bloquearAdministradoresActivos(tx, universidadId)` con `SELECT … FOR UPDATE`;
  - `actualizarEstado`.
- [x] T133 [US5] Implementar `backend/src/modules/auth/application/gestion-usuarios.service.ts`:
  - `listar`;
  - `crearPersonal(rol ∈ {orientador, administrador})`, con perfil sin año de nacimiento y `debe_cambiar_password`;
  - `suspender` y `reactivar`, en una transacción con bloqueo de los administradores;
  - `asignarPasswordTemporal`.
  - En cada caso: revocar las sesiones (`revocarTodasDelUsuario` + `revocarUsuarioDesde`) y registrar en auditoría.
- [x] T134 [US5] Exportar en `backend/src/modules/auth/index.ts` la fachada `AuthFacade` (`listarUsuarios`, `crearPersonal`, `suspender`, `reactivar` y `asignarPasswordTemporal`), que delega en `GestionUsuariosService`.
- [x] T135 [US5] Implementar el módulo `backend/src/modules/administracion/administracion.module.ts` y `backend/src/modules/administracion/api/usuarios-admin.controller.ts` (`@Roles(administrador)`) con:
  - `GET /admin/usuarios`;
  - `POST /admin/usuarios`;
  - `POST /admin/usuarios/:id/suspender`;
  - `POST /admin/usuarios/:id/reactivar`;
  - `POST /admin/usuarios/:id/password-temporal`.
  - Los DTOs van en `backend/src/modules/administracion/api/dto/`. El controlador solo importa `AuthFacade` desde `modules/auth/index.ts`.
- [x] T136 [P] [US5] Crear `frontend/src/shared/ui/Paginador.tsx` (anterior y siguiente, "Página n de m", `aria-label` y áreas táctiles ≥ 44 px).
- [x] T137 [P] [US5] Crear `frontend/src/features/admin-usuarios/api.ts` (`listar`, `crear`, `suspender`, `reactivar` y `asignarPasswordTemporal`, invalidando `['admin','usuarios']`).
- [x] T138 [US5] Crear la página `frontend/src/features/admin-usuarios/ListadoUsuarios.tsx` para `/admin/usuarios`:
  - búsqueda con *debounce* de 300 ms y filtros de rol y estado reflejados en la URL;
  - tarjetas en el celular y tabla desde 768 px;
  - `Paginador` y estados de carga, error y vacío;
  - por fila, acciones suspender, reactivar y contraseña temporal, cada una con un diálogo de confirmación accesible y el mensaje de error traducido (por ejemplo, `ultimo_administrador`).
- [x] T139 [US5] Crear la página `frontend/src/features/admin-usuarios/CrearUsuario.tsx` para `/admin/usuarios/nuevo` (rol orientador o administrador, correo, nombres, apellidos y contraseña temporal con `CampoContrasena`) y registrar las rutas de administración en `frontend/src/app/router.tsx`.
- [x] T140 [US5] Conectar en `frontend/src/app/auth/redirecciones.ts` la redirección obligatoria a `/cambiar-contrasena` (con `obligatorio`) cuando `debeCambiarPassword`. Tras cambiarla, el usuario va al inicio de su rol (`/admin/usuarios` para el administrador, `/orientador` para el orientador).

**Checkpoint**: US5 funciona con el administrador del seed, independiente de US4 y US6.

---

## Phase 8: User Story 6 - Eliminación de la cuenta (Priority: P3)

**Goal**: el usuario solicita eliminar su cuenta con su contraseña. Durante 7 días puede cancelar la eliminación iniciando sesión; al vencer el plazo, el worker anonimiza sus datos personales y conserva la constancia de los consentimientos.

**Independent Test**: quickstart §3, filas 13–14. Solicitar la eliminación y cancelarla; volver a solicitarla, forzar el vencimiento con `worker:anonimizar-ahora --vencer` y comprobar la anonimización y que el correo queda libre.

### Tests for User Story 6 ⚠️

- [x] T141 [P] [US6] Escribir la prueba unitaria `backend/src/modules/auth/domain/anonimizacion.spec.ts`: `planDeAnonimizacion()` pone en `NULL` exactamente `email`, `password_hash`, `nombres`, `apellidos`, `anio_nacimiento`, `colegio_procedencia`, `carrera_id`, `ciclo`, `email_tutor` y las `ip`, y vacía las preferencias; no toca `tipo`, `version_documento` ni `aceptado_at`.
- [x] T142 [P] [US6] Escribir la prueba de integración `backend/test/eliminacion.e2e-spec.ts`:
  - **Solicitud:**
    - `POST /cuenta/eliminacion` con la contraseña incorrecta → 422;
    - con la correcta → 202 con `fechaAnonimizacion` = ahora + 7 días; las sesiones quedan revocadas y el token anterior → 401;
    - existe un trabajo retrasado `anonimizar-{id}` (BullMQ no admite `anonimizar:{id}`);
    - el último administrador → 409.
  - **Inicio de sesión durante el plazo:**
    - el login → 200 con `scope = cancelar_eliminacion` y sin cookie;
    - ese token en `GET /perfil` → 401 o 403;
    - un registro con el mismo correo → 409 `eliminacion_en_curso`.
  - **Cancelación:**
    - `POST /cuenta/eliminacion/cancelar` → 200 con una sesión normal; el estado vuelve a `activa`, los datos están intactos y el trabajo retrasado se eliminó.
  - **Auditoría:**
    - existen `eliminacion_solicitada` y `eliminacion_cancelada` del titular.
- [x] T143 [P] [US6] Escribir la prueba de integración `backend/test/worker-anonimizacion.e2e-spec.ts`:
  - **Anonimización:**
    - se ejecuta el procesador directamente;
    - una cuenta vencida queda anonimizada (campos en `NULL`, `estado = anonimizada`, `deleted_at`) y sus consentimientos se conservan con `ip` y `email_tutor` en `NULL`;
    - después, `POST /auth/registro` con el mismo correo → 201, con un id nuevo;
    - una cuenta no vencida no se toca;
    - una cuenta cancelada no se toca.
  - **Robustez:**
    - dos ejecuciones simultáneas no procesan dos veces la misma cuenta (`SKIP LOCKED`); se ejecuta dos veces y es idempotente;
    - registra exactamente una fila `cuenta_anonimizada` por cuenta, y las filas de auditoría anteriores del usuario quedan con `ip = NULL`.
  - **Limpieza:**
    - borra los `refresh_tokens` vencidos hace más de 1 día.

### Implementation for User Story 6

- [x] T144 [P] [US6] Implementar `backend/src/modules/auth/domain/anonimizacion.ts` con `planDeAnonimizacion()` y `fechaAnonimizacion(solicitadaAt, diasGracia)`.
- [x] T145 [US6] Implementar `backend/src/modules/auth/application/solicitar-eliminacion.service.ts`:
  - verifica la contraseña y aplica la política del último administrador (en una transacción con bloqueo);
  - pone `estado = pendiente_eliminacion` y las fechas, revoca todas las familias (`eliminacion`), escribe `usr:rev` y registra en auditoría;
  - encola `anonimizar-cuenta` con `delay` y `jobId = anonimizar-{id}`.
- [x] T146 [US6] Implementar `backend/src/modules/auth/application/cancelar-eliminacion.service.ts`: con bloqueo de la fila, comprueba que la cuenta siga `pendiente_eliminacion` (si no, 409 `eliminacion_no_pendiente`), limpia las fechas, pone `activa`, elimina el trabajo por `jobId`, registra en auditoría y llama a `abrirSesion`.
- [x] T147 [US6] Implementar `backend/src/modules/auth/application/anonimizar-cuenta.service.ts`:
  - `anonimizarVencidas(lote = 100)`, con `$queryRaw` `FOR UPDATE SKIP LOCKED` y una transacción por cuenta que aplica `planDeAnonimizacion` sobre usuarios, perfiles y consentimientos, borra sus `refresh_tokens` y deja `auditoria.ip` en `NULL`;
  - `anonimizarSiVencida(usuarioId)`;
  - `limpiarTokensVencidos()`.
- [x] T148 [US6] Ajustar `backend/src/modules/auth/application/iniciar-sesion.service.ts` para que una cuenta `pendiente_eliminacion` con credenciales correctas reciba un access token con `scope = cancelar_eliminacion`, sin familia de refresh ni cookie, y `UsuarioSesionDto.eliminacion.fechaAnonimizacion`.
- [x] T149 [US6] Implementar `backend/src/modules/auth/jobs/anonimizacion.processor.ts` (`@Processor('cuentas')`, que atiende `anonimizar-cuentas-vencidas` y `anonimizar-cuenta` con 5 reintentos y *backoff* exponencial, y registra en el log el número de cuentas procesadas) y `backend/src/modules/auth/jobs/programador.ts` (`upsertJobScheduler('anonimizar-cuentas-vencidas', { pattern: '0 3 * * *', tz: 'America/Lima' })` al arrancar la API). Registrar el procesador solo en `backend/src/worker.module.ts`.
- [x] T150 [US6] Implementar el script `backend/scripts/anonimizar-ahora.ts` (`--vencer` pone `anonimizar_desde = now()` en las cuentas pendientes y luego ejecuta `anonimizarVencidas`), solo para desarrollo y pruebas; termina con un error si `NODE_ENV=production`.
- [x] T151 [US6] Implementar `backend/src/modules/auth/api/cuenta.controller.ts` con `POST /cuenta/eliminacion` (`@Roles(todos)`, 202, borra la cookie) y `POST /cuenta/eliminacion/cancelar` (`@Roles(todos)`, `@PermitirScope('cancelar_eliminacion')`, 200 con cookie), y su DTO `backend/src/modules/auth/api/dto/solicitar-eliminacion.dto.ts`.
- [x] T152 [P] [US6] Crear `frontend/src/features/cuenta/api.ts` con `solicitarEliminacion` y `cancelarEliminacion`.
- [x] T153 [US6] Crear la página `frontend/src/features/cuenta/EliminarCuenta.tsx` para `/cuenta/eliminar`:
  - explica qué se borra y qué se conserva (la constancia del consentimiento, sin datos tuyos);
  - aviso de 7 días para arrepentirse;
  - campo de contraseña y ELIMINAR MI CUENTA, con confirmación;
  - al terminar, una pantalla de despedida con la fecha y cierre de sesión local.
- [x] T154 [US6] Crear la página `frontend/src/features/cuenta/CancelarEliminacion.tsx` para `/cancelar-eliminacion` ("Tu cuenta se eliminará el {fecha}.", CANCELAR LA ELIMINACIÓN y "Salir"), y añadir en `frontend/src/app/auth/redirecciones.ts` la redirección por `scope = cancelar_eliminacion`.
- [x] T155 [US6] Añadir en `frontend/src/features/cuenta/MiCuenta.tsx` una zona separada "Eliminar mi cuenta" (botón neutro, no naranja) que lleve a `/cuenta/eliminar`, y registrar las rutas de US6 en `frontend/src/app/router.tsx`.

**Checkpoint**: las 6 historias funcionan; la matriz de roles T109 cubre también las rutas nuevas.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: rendimiento, contenedor, accesibilidad, pulido visual, documentación y validación final.

- [x] T156 [P] Escribir `tests/k6/auth.js`:
  - escenario `ramping-vus` hasta 500, con `setup` que crea usuarios;
  - flujos: registro, inicio de sesión, `GET /auth/sesion`, refresh y `PUT /auth/password`;
  - umbrales: p95 < 1000 ms con las etiquetas `endpoint:registro`, `endpoint:login` y `endpoint:password`, y p95 < 500 ms con `endpoint:sesion` y `endpoint:refresh` (constitución v1.1.0, principio IV); `http_req_failed` < 1 %.
  - Añadir el perfil `loadtest` (`LOGIN_LOCK_DISABLED=true`) documentado en el encabezado del script.
- [x] T157 [P] Crear `backend/Dockerfile`:
  - *multi-stage* sobre `node:22-bookworm-slim` (`npm ci` del workspace, `prisma generate`, `nest build`);
  - imagen final sin root con `USER node`, `ENV UV_THREADPOOL_SIZE=8` y `HEALTHCHECK` contra `/health`;
  - `CMD ["node","dist/main.js"]`, documentando `node dist/worker.js` para el servicio worker.
  - Añadir `backend/.dockerignore`.
- [x] T158 [P] Crear `docker/nginx-replicas.conf` (*upstream* con 2 réplicas de la API y `proxy_set_header X-Forwarded-For`) y comprobar con `docker compose --profile replicas up` que la sesión, el bloqueo y el rate limiting funcionan entre réplicas: un login en la réplica A, el refresh en la B y los 5 fallos repartidos entre ambas producen el bloqueo.
- [x] T159 Aplicar el pulido visual y de movimiento con los skills `frontend-design` y `emil-design-eng`:
  - presión de botones (`translateY(3px)`, 100–150 ms);
  - transición entre pasos del registro (deslizar con *ease-out* `cubic-bezier(0.23,1,0.32,1)` en 200–300 ms);
  - rebote de Wari al celebrar el cambio de rol;
  - solo `transform` y `opacity`, y `prefers-reduced-motion` respetado, en `frontend/src/shared/ui/**` y `frontend/src/features/auth/registro/**`.
- [x] T160 Revisar la accesibilidad de todas las rutas de [contracts/ui-rutas.md](./contracts/ui-rutas.md) (un `<h1>`, orden del foco, foco en el primer error, contraste AA, áreas táctiles ≥ 44 px) y añadir `checkA11y` con `@axe-core/playwright` en `frontend/e2e/utils/a11y.ts`, usado por todas las pruebas E2E. Registrar en `specs/001-auth-roles-consent/quickstart.md` los resultados de Lighthouse (≥ 90) en `/`, `/registro/datos`, `/ingresar` y `/perfil` (SC-010).
- [x] T161 [P] Revisar que `/api/docs` coincide con [contracts/api-v1.md](./contracts/api-v1.md) (`@ApiTags`, `@ApiResponse` con cada `code`, esquema de Problem Details y cookie `rt` documentada) en todos los controladores.
- [x] T162 [P] Actualizar `docs/03-modelo-datos.md` §3.2 con los cambios de F01 de [data-model.md](./data-model.md): estados de la cuenta, `email` admite `NULL`, `documentos_legales`, campos nuevos en `refresh_tokens`, `consentimientos` y `auditoria`.
- [x] T163 [P] Crear `README.md` en la raíz: descripción, requisitos, arranque rápido (enlace a `specs/001-auth-roles-consent/quickstart.md`), scripts, estructura del monorepo y enlaces a la constitución y a docs/.
- [x] T164 Ejecutar `npm run test:unit -w backend -- --coverage` y añadir las pruebas que falten hasta superar el 70 % en `domain/` y `application/`; ejecutar `npm run lint` sin advertencias.
- [x] T165 Hacer la revisión de seguridad final:
  - ningún log ni respuesta contiene `password_hash`, el refresh token ni un correo ajeno;
  - cookie `rt` con todos sus atributos;
  - `helmet` activo y CORS sin `*`;
  - `LOGIN_LOCK_DISABLED` imposible en producción;
  - `/metrics` protegido y Swagger desactivado en producción.
  - Corregir lo que aparezca en `backend/src/**`.
- [ ] T166 ⏳ **Pendiente: requiere personas reales** (protocolo y plantilla listos en `checklists/usabilidad-f01.md`). Hacer una sesión de usabilidad con 5 a 8 jóvenes (postulantes de 14 a 18 años de colegios de Ayacucho, con la autorización de su tutor si son menores) usando sus propios celulares. Tareas: registrarse, completar el perfil y cerrar y volver a abrir sesión. Medir el tiempo de registro y si lo completan al primer intento sin ayuda (SC-001, SC-002), y anotar las dificultades. Registrar los resultados sin datos personales (solo un código por participante) y las mejoras propuestas en `specs/001-auth-roles-consent/checklists/usabilidad-f01.md`.
- [x] T167 Ejecutar la validación completa de [quickstart.md](./quickstart.md) (secciones 1–5, filas 1 a 15 de la tabla manual) y registrar el resultado y las desviaciones en `specs/001-auth-roles-consent/checklists/validacion-f01.md`, incluida la verificación de la lista de carreras contra el prospecto vigente de la UNSCH (poner `CARRERAS_VERIFICADAS = true` cuando coincida).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y **bloquea** todas las historias.
- **US1 (Phase 3)**: depende de Foundational. Es el MVP.
- **US2 (Phase 4)**: depende de Foundational. Usa `sesion.service.ts` (T075, de US1) para abrir sesiones; si se implementa antes que US1, hay que adelantar T075.
- **US3 (Phase 5)**: depende de Foundational. Para que la matriz de roles (T109) sea significativa conviene hacerla después de US1 y US2; la matriz se amplía sola con las historias siguientes.
- **US4 (Phase 6)**: depende de Foundational y de US1 (cuentas con perfil).
- **US5 (Phase 7)**: depende de Foundational (seed del administrador) y de US2 (inicio de sesión y `PUT /auth/password`).
- **US6 (Phase 8)**: depende de US2 (el login con `scope`).
- **Polish (Phase 9)**: depende de todas las historias.
- **Fuera de F01 · funcionalidad de infraestructura**: los respaldos automáticos de PostgreSQL (principio VI), el despliegue en Railway y Cloudflare, los dominios propios con el mismo *registrable domain* (research R-05) y la configuración de SSL Full Strict y WAF son dependencias de esa funcionalidad. F01 no se despliega a producción hasta que esté lista.

### User Story Dependencies

```text
Setup → Foundational ─┬─> US1 ─┬─> US4
                      │        └─> US2 ─┬─> US3 (verificación transversal)
                      │                 ├─> US5
                      │                 └─> US6
                      └─> (US5 puede empezar su backend con el seed en paralelo a US1)
```

### Within Each User Story

- Pruebas primero, y deben fallar.
- Después, en este orden: dominio, repositorios, servicios de aplicación, DTOs y controladores, API del frontend, páginas y rutas.
- La historia se cierra en su checkpoint antes de pasar a la siguiente prioridad.

### Parallel Opportunities

- **Setup**: T002, T004, T005, T006, T008, T010, T011, T012 y T013 en paralelo después de T001, T007 y T009.
- **Foundational**:
  - backend: T015–T018 juntas; T021–T027 juntas; T029, T030 y T037–T040 juntas;
  - frontend: T050–T054, T056, T058, T059 y T062 en paralelo con todo el backend de la fase.
- Las pruebas marcadas [P] de cada historia se pueden escribir todas a la vez.
- Con más de una persona: después de US1, US2 y US4 pueden ir en paralelo; después de US2, US5 y US6 pueden ir en paralelo.

---

## Parallel Example: User Story 1

```bash
# Pruebas de US1 en paralelo:
Task: "T064 politica-edad.spec.ts en backend/src/modules/auth/domain/"
Task: "T065 consentimientos.spec.ts en backend/src/modules/auth/domain/"
Task: "T066 registro.e2e-spec.ts en backend/test/"
Task: "T067 consentimientos.e2e-spec.ts en backend/test/"
Task: "T068 PasoDatos.test.tsx en frontend/src/features/auth/registro/"
Task: "T069 registro-menor.spec.ts en frontend/e2e/"

# Dominio, repositorios y pantallas independientes en paralelo:
Task: "T070 politica-edad.ts"   Task: "T071 consentimientos.ts"   Task: "T072 repositorios legales"
Task: "T083 Bienvenida.tsx"     Task: "T085 PasoRol.tsx"          Task: "T086 PasoCuenta.tsx"
Task: "T088 RegistroMenor.tsx"  Task: "T089 DocumentoLegal.tsx"   Task: "T090 AceptarDocumentos.tsx"
```

## Parallel Example: User Story 5

```bash
Task: "T127 politica-administradores.spec.ts + cuenta.spec.ts"
Task: "T128 admin-usuarios.e2e-spec.ts"
Task: "T129 seed.e2e-spec.ts"
Task: "T130 ListadoUsuarios.test.tsx"
Task: "T136 Paginador.tsx"   Task: "T137 admin-usuarios/api.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1: Setup.
2. Phase 2: Foundational (incluye la CI).
3. Phase 3: US1, el registro con consentimiento hasta el inicio.
4. **Parar y validar**: quickstart §3, filas 1–3 y 15, y E2E `registro-menor`.
5. El MVP mínimo se completa con US2 (volver a entrar) y US3 (garantía de acceso), las tres historias P1.

### Incremental Delivery

1. Setup + Foundational → base del monorepo lista y CI en verde.
2. US1 → registro (demo).
3. US2 → sesión completa.
4. US3 → acceso por rol verificado. **Fin del bloque P1**: Pull Request a `main`.
5. US4 → perfil.
6. US5 → administración.
7. US6 → eliminación y worker.
8. Polish → k6, Docker, accesibilidad, documentación y validación del quickstart.

### Commits

Un commit con Conventional Commits por tarea o grupo lógico (`feat(auth): …`, `test(auth): …`, `chore: …`), siempre en la rama `001-auth-roles-consent`.

---

## Notes

- [P] = otro archivo y sin dependencias pendientes.
- [USn] = trazabilidad con la historia de spec.md.
- Ninguna prueba se omite ni se marca como `skip` para "hacer pasar" la CI (principio VIII).
- Ningún módulo importa nada de otro módulo salvo su `index.ts` (T003 lo hace cumplir).
- Ningún dato personal se guarda en logs, en Redis (el correo va como hash) ni en `auditoria.cambios`.
