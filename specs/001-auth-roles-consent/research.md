# Research · F01 Autenticación, roles, perfiles y consentimiento

**Fecha**: 2026-11-27 · **Plan**: [plan.md](./plan.md) · **Spec**: [spec.md](./spec.md)

Cada decisión sigue el formato *Decisión → Justificación → Alternativas descartadas*. No quedan puntos marcados como `NEEDS CLARIFICATION`.

---

## R-01 · Versiones de la plataforma

- **Decisión**: Node.js 22 LTS (mínimo `>=22.12`), TypeScript 5.x con `strict: true`, NestJS 11, Prisma 6, React 19, Vite 7, React Router 7 (modo librería), TanStack Query 5, React Hook Form 7 + Zod 4 (`@hookform/resolvers`), BullMQ 5, ioredis 5, PostgreSQL 16, Redis 7. Monorepo con **npm workspaces** (`backend`, `frontend`) y configuración compartida en la raíz (ESLint flat config + Prettier).
- **Justificación**: son versiones estables y con soporte a la fecha; Prisma 6 soporta `@default(uuid(7))` de forma nativa; npm workspaces no añade otra herramienta al stack.
- **Alternativas**: pnpm o Turborepo (otra herramienta para un monorepo de dos paquetes); Prisma 7 (cambia el generador y la configuración; no aporta nada a F01).

## R-02 · Hash de contraseñas e igualación de tiempos

- **Decisión**: librería `bcrypt` 6 (nativa, con binarios precompilados para linux-x64 glibc y musl) con costo 12. Al arrancar se calcula **una vez** un hash ficticio con el mismo costo; si el correo no existe, o la cuenta está anonimizada, se ejecuta `bcrypt.compare` contra ese hash, de modo que la respuesta tarda lo mismo. `UV_THREADPOOL_SIZE=8` porque bcrypt corre en el *thread pool* de libuv y no bloquea el *event loop*.
- **Justificación**: cumple el principio IX (bcrypt) y FR-012 (mensaje y tiempo indistinguibles). Un costo de 12 tarda unos 200–300 ms por verificación en una vCPU, lo que es aceptable para el inicio de sesión.
- **Alternativas**: `bcryptjs` (JavaScript puro, unas 3 veces más lento y bloquea el *event loop*); argon2id (más moderno, pero la constitución fija bcrypt).
- **Impacto en el rendimiento**: con costo 12, los endpoints que calculan hashes (`POST /auth/registro`, `POST /auth/login` y `PUT /auth/password`) no alcanzan p95 < 500 ms bajo 500 usuarios simultáneos con pocas réplicas. La constitución v1.1.0 (principio IV) les fija una meta de p95 < 1 s, que coincide con SC-009; el resto de la API mantiene p95 < 500 ms. Bajar el costo a 10 se descartó porque debilita la protección de las contraseñas de menores de edad.

## R-03 · Modelo de sesión: access token y refresh token rotativo

- **Decisión**:
  - **Access token** JWT HS256 de 15 minutos con `sub` (usuario), `uid` (universidad), `rol`, `sid` (id de la familia de sesión), `scope` (`app` o `cancelar_eliminacion`) e `iat`. El frontend lo guarda **solo en memoria**.
  - **Refresh token**: 32 bytes aleatorios en base64url, enviado en la cookie `rt` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`). En la base de datos se guarda solo su **SHA-256** (`token_hash`), junto con `familia_id`, `expira_at`, `revocado_at` y `reemplazado_por_id`.
  - **Rotación**: cada `POST /auth/refresh` revoca el token presentado y emite uno nuevo de la misma familia, con 7 días de vigencia contados desde ese momento. Así la sesión vence tras **7 días sin uso** (FR-013).
  - **Detección de reutilización**: si llega un refresh token ya revocado de una familia, se revoca **toda la familia**, se registra el evento `sesion_reutilizacion_detectada` y se responde 401.
  - **Duración máxima de una familia**: 30 días; después se pide de nuevo la contraseña.
- **Justificación**: cumple el principio III (JWT, sin estado en memoria del proceso) y FR-013/FR-014. Guardar el hash SHA-256 basta, porque el token tiene 256 bits de entropía y no necesita bcrypt. `Path` restringido reduce el envío de la cookie.
- **Alternativas**: refresh token en `localStorage` (expuesto a XSS); sesiones guardadas en Redis (contradice la orientación JWT de la constitución); JWT sin rotación (no permite detectar el robo de un token).

## R-04 · Invalidación inmediata de sesiones abiertas (logout, suspensión, eliminación, cambio de rol)

- **Decisión**: dos claves en Redis que el `JwtAuthGuard` consulta con un solo `MGET` en cada petición autenticada:
  - `ses:rev:{sid}` (TTL de 15 min): se crea al cerrar sesión o al revocar una familia. Si existe, todo access token con ese `sid` se rechaza.
  - `usr:rev:{usuarioId}` = *timestamp* (TTL de 15 min): se escribe al suspender, solicitar la eliminación, anonimizar, cambiar el rol o cambiar o asignar contraseña. Se rechaza todo access token con `iat` anterior a ese valor.
  - Si Redis no responde, el guard **falla cerrado** (503) en las rutas autenticadas, porque el rate limiting y el bloqueo por intentos también dependen de Redis.
- **Justificación**: un access token de 15 minutos no puede "deshacerse"; sin esta lista, SC-007 ("el 100 % de los intentos de reutilizar la sesión es rechazado") no se cumpliría durante esos 15 minutos. El costo es una consulta a Redis de menos de 1 ms. Los cambios de rol y las suspensiones se aplican al instante, mejor que los 15 minutos que permite la especificación.
- **Alternativas**: esperar a que el access token venza (no cumple SC-007); consultar PostgreSQL en cada petición (más carga y más latencia).

## R-05 · Cookie `SameSite=Strict` entre el frontend y la API

- **Decisión**: el frontend y la API MUST compartir el mismo *registrable domain* (por ejemplo, `orientacion.unsch.edu.pe` y `api.orientacion.unsch.edu.pe`), con dominios propios configurados en Cloudflare Pages y Railway. En desarrollo, Vite hace *proxy* de `/api` a `http://localhost:3000`, de modo que todo es del mismo origen. Las peticiones usan `credentials: 'include'` y CORS con `credentials: true` y una lista blanca (`CORS_ORIGINS`).
- **Justificación**: `SameSite=Strict` solo envía la cookie entre URLs del **mismo sitio**. `*.pages.dev` y `*.up.railway.app` son sitios distintos y la cookie nunca llegaría a `/auth/refresh`. Esto se documenta como requisito para la futura funcionalidad de infraestructura.
- **Protección CSRF**: además de `SameSite=Strict`, `/auth/refresh` y `/auth/logout` exigen que la cabecera `Origin` esté en `CORS_ORIGINS`.
- **Alternativas**: `SameSite=None` (abre la puerta a CSRF y Safari lo bloquea con ITP); Cloudflare Worker como *proxy* bajo el mismo dominio (válido, pero añade una pieza para F01).

## R-06 · Bloqueo por intentos fallidos y rate limiting

- **Decisión**:
  - **Límites de intentos fallidos** (`IntentosLoginService`), con un script Lua atómico en Redis. El correo siempre se guarda como `sha256(correo normalizado)` (`{eh}`), para no dejar datos personales en Redis.
    1. **Correo + IP**: `login:fail:par:{eh}:{ip}` (`INCR`, `EXPIRE 900` en el primer fallo). Al llegar a **5** se crea `login:lock:par:{eh}:{ip}` (TTL 900 s). Mientras exista, ese correo desde esa IP recibe **429** con `Retry-After`, aunque la contraseña sea correcta (SC-005).
    2. **IP sobre cualquier correo**: `login:fail:ip:{ip}` (ventana de 900 s). Al llegar a **20** se crea `login:lock:ip:{ip}` (TTL 900 s): esa IP recibe 429 con cualquier correo. Frena el *credential stuffing* desde un mismo origen.
    3. **Correo desde todas las IP**: `login:fail:email:{eh}` (ventana de 3600 s). Al llegar a **50**, **no se bloquea**: cada intento con ese correo, correcto o no y desde cualquier IP, espera **2 s** antes de responder (`setTimeout` no bloqueante). La primera vez que se supera el umbral en la ventana se registra `alerta_intentos_masivos` en `auditoria` (con `SET NX` en `login:alerta:{eh}` para no repetirla) y un *warning* en el log.
  - Un inicio de sesión exitoso borra el contador **par** y resta su aporte al de la IP. No borra el contador por correo, para que un ataque en curso siga detectándose.
  - **Rate limiting general** con `@nestjs/throttler` y almacenamiento compartido en Redis (`@nest-lab/throttler-storage-redis`): 100 peticiones por minuto por IP en la API; 10 por minuto en `/auth/registro`; 20 por minuto en `/auth/login`.
  - **Cambio en F02 (2026-12-11, research R-12 de F02)**: el límite de `/auth/registro` sube a **60 por minuto** y se configura con `LIMITE_REGISTRO_IP_MIN` (1–1000). Motivo: detrás del borde la API ve la IP real de cada cliente, y un aula detrás de un solo wifi o un grupo detrás del CGNAT de una operadora comparten IP; con 10 por minuto, un aula de 40 tardaba unos 4 minutos en registrarse. El borde añade su propio límite en las rutas de autenticación (50 cada 10 s por IP) contra los abusos.
  - **IP real**: Express con `trust proxy` configurado (`TRUST_PROXY_HOPS`). En producción se usa `CF-Connecting-IP` si la petición viene de Cloudflare.
- **Justificación**: ningún límite depende **solo** del correo, así que un atacante desde otra IP no puede bloquear al titular (caso límite de la especificación, FR-015). Lo peor que consigue es un retraso de 2 s para el titular mientras dure el ataque masivo. El límite por IP y el retraso por correo frenan la fuerza bruta distribuida, y la alerta permite que el equipo reaccione. Todos los contadores viven en Redis y son compartidos entre réplicas (principio IX).
- **Alternativas**: bloqueo por correo de 15 minutos (permite bloquear a cualquier usuario de forma indefinida repitiendo 5 fallos cada 15 minutos); CAPTCHA tras N fallos (otra dependencia externa y peor accesibilidad para F01); contador en PostgreSQL (escrituras en cada intento); solo throttler (no implementa los fallos **consecutivos** por pareja).

## R-07 · Autorización: roles, propiedad y universidad

- **Decisión**: cadena de guards global: `ThrottlerGuard` → `JwtAuthGuard` (las rutas públicas se marcan con `@Public()`) → `EstadoCuentaGuard` (bloquea si `debe_cambiar_password` o hay documentos legales pendientes, salvo en las rutas marcadas con `@PermitirPendientes()`) → `RolesGuard` (`@Roles(...)`) → `TenantInterceptor`, que fija `universidadId` en un contexto por petición con `AsyncLocalStorage`.
  - Las rutas de "mis datos" (`/perfil`, `/cuenta/...`) **no reciben un id**: usan siempre `req.user.sub`, de modo que es imposible pedir los datos de otro usuario.
  - Los repositorios de administración **siempre** filtran por `universidad_id` del contexto. Un id de otra universidad responde 404.
  - Por defecto se niega el acceso: un controlador sin `@Roles` ni `@Public` falla un test de arquitectura que recorre los metadatos de todas las rutas.
- **Justificación**: cumple FR-020, FR-021 y FR-034, y SC-004 se puede comprobar de forma automática.
- **Alternativas**: CASL u otras bibliotecas de políticas (sobra para 4 roles fijos).

## R-08 · Errores (RFC 9457)

- **Decisión**: `GlobalExceptionFilter` en `shared/errores` que responde `application/problem+json` con `type`, `title`, `status`, `detail`, `instance`, `requestId`, un `code` estable (por ejemplo `credenciales_invalidas`, `correo_registrado`, `menor_de_14`, `cuenta_bloqueada_temporalmente`, `consentimiento_requerido`) y `errors[]` para la validación por campo. El `ValidationPipe` usa `whitelist`, `forbidNonWhitelisted` y `transform`, y devuelve **422**.
- **Justificación**: el frontend traduce cada `code` a un mensaje amable en español (FR-035); el `requestId` une la respuesta con los logs.
- **Alternativas**: el formato por defecto de NestJS (no estándar y sin `requestId`).

## R-09 · Logs, métricas y errores

- **Decisión**: `nestjs-pino` en JSON. `requestId` tomado de `X-Request-Id` o generado como UUID v7, devuelto en la respuesta. Se ocultan `authorization`, `cookie`, `set-cookie` y los campos `password*`, `email*` y `emailTutor`. Errores no controlados → `@sentry/nestjs` (se activa si existe `SENTRY_DSN`). Métricas con `prom-client`: histograma de latencia por ruta, contador de errores y *throughput*, expuestas en `GET /metrics`, protegido con `METRICS_TOKEN`. `GET /health` con `@nestjs/terminus` revisa PostgreSQL y Redis.
- **Justificación**: cumple el principio X. Ocultar el correo en los logs refuerza la minimización de datos (Ley N.° 29733).
- **Alternativas**: OpenTelemetry completo (excesivo para F01; se puede añadir después).

## R-10 · Worker de anonimización

- **Decisión**: proceso separado `src/worker.ts` (`NestFactory.createApplicationContext`) con la cola BullMQ `cuentas`. La API registra al arrancar, de forma idempotente, el *job scheduler* `anonimizar-cuentas-vencidas` (`upsertJobScheduler`, patrón cron `0 3 * * *`, zona `America/Lima`).
  - El trabajo procesa lotes de 100 cuentas con `estado = pendiente_eliminacion AND anonimizar_desde <= now()`, cada una en su propia transacción.
  - Usa `SELECT … FOR UPDATE SKIP LOCKED`, por lo que varios workers no procesan la misma cuenta.
  - Reintentos: 5 con *backoff* exponencial. El trabajo es idempotente: una cuenta ya anonimizada se ignora.
  - Además del trabajo diario, el endpoint de solicitud encola un trabajo `anonimizar-cuenta` **retrasado** 7 días para esa cuenta, de modo que se cumple el plazo aunque falle una ejecución diaria. Ese trabajo vuelve a comprobar el estado y no hace nada si la eliminación se canceló.
- **Justificación**: cumple el principio V y SC-008 (< 24 h tras vencer el plazo).
- **Alternativas**: `@nestjs/schedule` en la API (con N réplicas se ejecutaría N veces); cron de Railway (lo dejamos para infraestructura; BullMQ ya es parte del stack).

## R-11 · Anonimización de datos personales

- **Decisión**: dentro de una transacción:
  - `usuarios`: `email = NULL`, `password_hash = NULL`, `estado = anonimizada`, `anonimizada_at = now()`, `deleted_at = now()`.
  - `perfiles`: `nombres`, `apellidos`, `anio_nacimiento`, `colegio_procedencia`, `ciclo` y `carrera_id` = `NULL`; `preferencias = '{}'`.
  - `consentimientos`: `email_tutor = NULL`, `ip = NULL`. Se conservan `tipo`, `version_documento` y `aceptado_at` (FR-032).
  - `refresh_tokens`: se borran (tabla puente).
  - `auditoria`: se conserva el `usuario_id`, pero `ip = NULL`.
  - Se registra el evento `cuenta_anonimizada`.
  - La unicidad del correo usa una restricción `UNIQUE` normal: en PostgreSQL varios `NULL` no chocan, así que el correo queda libre de inmediato (FR-031b).
- **Justificación**: el `id` (UUID v7) por sí solo no identifica a una persona. Conservar la fila permite mantener la integridad referencial con tablas futuras (evaluaciones, votos) y la constancia del consentimiento.
- **Alternativas**: borrado físico en cascada (pierde la constancia del consentimiento que exige FR-032); poner un correo ficticio (`anon-{id}@invalid`), que ocupa el índice y es menos limpio.

## R-12 · Edad y menores

- **Decisión**: `edad = añoActual(America/Lima) − anio_nacimiento`. Si es menor de 14 → 422 `menor_de_14` **antes** de cualquier escritura (FR-005a). De 14 a 17 se exige `declaracionTutor = true` → consentimiento de tipo `tutor` con `email_tutor` opcional. Si es mayor de 100 → 422. La regla vive en `domain/politica-edad.ts`, una función pura con el año actual inyectado para poder probarla.
- **Justificación**: cumple la aclaración 3 y la minimización de datos (solo se guarda el año).
- **Alternativas**: pedir la fecha completa (más precisa, pero recolecta más datos de los necesarios).

## R-13 · Documentos legales y aceptación de nuevas versiones

- **Decisión**: tabla `documentos_legales` (`tipo`, `version` entera, `titulo`, `contenido` en Markdown, `publicado_at`, `universidad_id`). La versión vigente es la última con `publicado_at <= now()`.
  - El registro envía las versiones que el usuario vio; si no coinciden con las vigentes → 409 `version_desactualizada` y el frontend recarga el documento.
  - `GET /auth/sesion` devuelve `documentosPendientes` y `EstadoCuentaGuard` responde 403 `consentimiento_requerido` hasta que el usuario acepte (FR-009).
  - En F01, publicar una versión nueva se hace con el script `npm run legal:publicar -- --tipo=terminos --archivo=...`; la pantalla de administración de documentos queda para F02.
  - Las versiones vigentes se cachean en Redis (TTL de 10 min, invalidadas por el script) y en Cloudflare (`public, s-maxage=600`), con purga al publicar.
- **Justificación**: cumple FR-005, FR-008 y FR-009 y el principio VII.
- **Alternativas**: versión como texto libre (difícil de comparar); textos fijos en el frontend (no versionables ni auditables).

## R-14 · Contraseña temporal y primer inicio de sesión

- **Decisión**: columna `debe_cambiar_password`. Se marca para el administrador inicial (seed), para las cuentas creadas por el administrador y cuando este asigna una contraseña temporal. `EstadoCuentaGuard` solo permite `GET /auth/sesion`, `PUT /auth/password` y `POST /auth/logout` hasta que se cambie. Al asignar una contraseña temporal se revocan todas las sesiones del usuario (R-04).
- **Justificación**: cumple FR-022 y el supuesto de recuperación manual mientras no exista F10.
- **Alternativas**: un enlace de un solo uso (requiere correo, F10).

## R-15 · Reglas de validación compartidas entre el frontend y el backend

- **Decisión**: las reglas se definen **una vez** en [contracts/reglas-validacion.md](./contracts/reglas-validacion.md). Se implementan dos veces (DTO con `class-validator` y esquema Zod) y **ambas** suites de pruebas leen el mismo archivo de casos `tests/fixtures/reglas-validacion.json` en la raíz del monorepo. Si una implementación se desvía, su suite falla.
- **Justificación**: evita crear un tercer paquete compartido (que la constitución exige justificar) y garantiza que las reglas sean iguales.
- **Alternativas**: paquete `packages/shared` con Zod usado también en NestJS (sería otro proyecto y sustituiría a `class-validator`, que fija la constitución).

## R-16 · Pruebas

- **Decisión**:
  - **Backend unitarias**: Jest y `ts-jest` sobre `domain/` y `application/` con *mocks*. Umbral de cobertura del 70 % (`coverageThreshold`) en `src/modules/**/domain` y `src/modules/**/application`.
  - **Backend integración**: Jest y Supertest contra PostgreSQL y Redis reales de `docker-compose.test.yml` (en la CI, como `services`). Base de datos `orientacion_test` con `prisma migrate deploy` al inicio y `TRUNCATE` entre archivos; `--runInBand`.
  - **Frontend**: Vitest y Testing Library para los esquemas Zod (con el archivo de casos compartido), el cliente HTTP (reintento tras renovar el token) y componentes críticos.
  - **E2E**: Playwright (Chromium con el perfil de celular "Pixel 7") contra la API compilada y `vite preview`, con `@axe-core/playwright` en cada pantalla (SC-010).
  - **Carga**: k6 en `tests/k6/auth.js`.
  - **Test de arquitectura**: un módulo no importa `infrastructure/` de otro módulo (regla de ESLint `no-restricted-imports` por *path*) y toda ruta tiene `@Public` o `@Roles`.
- **Justificación**: cumple el principio VIII de la constitución v1.1.0, que establece Jest en el backend y Vitest en el frontend. Vitest es el ejecutor nativo de Vite, reutiliza su configuración (ESM, JSX, `import.meta.env`) y comparte la API de Jest.
- **Alternativas**: Jest en el frontend (requiere transformar ESM, JSX e `import.meta`; más configuración sin ganancia); Testcontainers (más lento en Windows; docker compose ya cumple).

## R-17 · Frontend: sesión, cliente HTTP y rutas

- **Decisión**:
  - `AuthProvider` guarda el access token en una variable del módulo `shared/http/token.ts` (no en `localStorage` ni en el estado de React persistido).
  - Al arrancar, `POST /auth/refresh` restaura la sesión si hay cookie.
  - El `apiClient` (fetch) añade `Authorization`. Ante un 401 con `code = token_expirado`, hace **un solo** refresh compartido (*single-flight*: las peticiones concurrentes esperan la misma promesa) y reintenta una vez. Si el refresh falla → cierra la sesión y lleva a `/ingresar?volver=...`.
  - TanStack Query con `retry` solo para errores de red o 5xx.
  - `<RutaProtegida roles>` y `React.lazy` por panel de rol.
  - El registro guarda el borrador en `sessionStorage` **sin la contraseña**, de modo que se puede reintentar sin perder lo escrito (caso límite de red inestable), y lo borra al terminar.
- **Justificación**: sigue `docs/04` sección 8 y cumple FR-010, FR-036 y US3-AS3 (volver a la pantalla pedida).
- **Alternativas**: axios con interceptores (otra dependencia para lo que fetch resuelve).

## R-18 · Diseño visual

- **Decisión**: tokens de `DESIGN.md` como variables CSS en `frontend/src/shared/ui/tokens.css`; CSS Modules por componente; Nunito (600–900) autoalojada con `@fontsource/nunito` (evita la llamada a Google Fonts, más rápida en 4G); componente `<Wari expresion="normal|celebra" />` en SVG con `role="img"` y `aria-label`.
  - Componentes base: `BotonPrimario` (borde inferior de 5 px), `BotonSecundario`, `CampoTexto`, `CampoContrasena` (con lista de reglas que se marca en vivo), `Casilla`, `OpcionTarjeta` (elección de rol), `BurbujaWari`, `BarraPasos`, `Aviso` (estados de error, vacío y carga) y `Paginador`.
  - Las animaciones siguen DESIGN.md §9 y respetan `prefers-reduced-motion`; el pulido se hará con los skills `frontend-design` y `emil-design-eng` durante la implementación.
- **Justificación**: cumple FR-035, FR-037 y el principio XII.
- **Alternativas**: Tailwind o una biblioteca de componentes (estética genérica, contraria a DESIGN.md).

## R-19 · Datos semilla

- **Decisión**: `prisma/seed.ts` idempotente (`upsert`):
  - universidad UNSCH (`slug = unsch`);
  - carreras de la UNSCH tomadas del prospecto de admisión vigente (nombre, slug, `area_academica`, activa), que se verifican contra la fuente al implementar;
  - administrador inicial con `ADMIN_INICIAL_EMAIL` y `ADMIN_INICIAL_PASSWORD` (falla si faltan o si la contraseña no cumple la política) y `debe_cambiar_password = true`;
  - versión 1 de los términos y de la política de privacidad, en Markdown y en lenguaje sencillo para adolescentes, en `backend/prisma/legal/`.
  - Los textos legales son un borrador que la universidad debe revisar y aprobar (supuesto de la especificación).
- **Justificación**: cumple FR-022 y FR-033 y deja F01 lista para probar sin F02.
- **Alternativas**: crear el administrador desde un endpoint público de instalación (superficie de ataque).

## R-20 · Contenedor e integración continua

- **Decisión**:
  - **Dockerfile**: *multi-stage* de `backend/` (`node:22-bookworm-slim`, `npm ci`, `prisma generate`, `nest build`). La imagen final no usa root, incluye `HEALTHCHECK` y tiene dos comandos: `node dist/main.js` (API) y `node dist/worker.js` (worker). `prisma migrate deploy` se ejecuta como paso previo al despliegue, no al arrancar cada réplica.
  - **`.github/workflows/ci.yml`** en `pull_request` hacia `main`, con los trabajos `lint` (ESLint, Prettier y `tsc --noEmit`), `unit` (backend y frontend, con cobertura), `integration` (servicios `postgres:16` y `redis:7`), `build` (frontend y backend) y `e2e` (servicios, seed, API y `vite preview`, y Playwright; sube el reporte como artefacto).
  - k6 no corre en cada PR: tiene un `workflow_dispatch` manual contra staging, cuando exista.
- **Justificación**: cumple el principio IV y el flujo de trabajo de la constitución (PR bloqueado si la CI falla).
- **Alternativas**: imagen Alpine (problemas con los binarios de Prisma y bcrypt en musl).
