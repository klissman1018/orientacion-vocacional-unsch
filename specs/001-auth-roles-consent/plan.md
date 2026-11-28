# Implementation Plan: F01 · Autenticación, roles, perfiles y consentimiento

**Branch**: `001-auth-roles-consent` | **Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-auth-roles-consent/spec.md`

## Summary

F01 crea la base del monorepo y el núcleo de identidad del sistema.

**Base del monorepo**
- `backend/` en NestJS 11, con una API sin estado y un worker BullMQ separado.
- `frontend/` en React 19 + Vite.
- `tests/k6/`, `docker-compose.yml` con PostgreSQL 16 y Redis 7, y la CI en GitHub Actions.

**Funcionalidad**
- Registro de postulantes y estudiantes en 3 pasos, con consentimiento versionado (Ley N.° 29733). Los menores de 14 años no pueden registrarse; de 14 a 17 declaran la autorización del tutor.
- Inicio de sesión con access token JWT de 15 minutos, guardado en memoria del frontend, y refresh token rotativo de 7 días en una cookie `HttpOnly`/`SameSite=Strict`, con detección de reutilización.
- Revocación inmediata de sesiones mediante claves en Redis, y bloqueo de 15 minutos tras 5 fallos por IP y por correo.
- RBAC con los 4 roles, aislamiento por universidad y perfil con guardado parcial.
- Gestión de usuarios por el administrador.
- Eliminación con 7 días de gracia; al vencer, el worker anonimiza los datos personales.
- La interfaz sigue DESIGN.md (Ruta Wari), pensada primero para el celular y con nivel AA de WCAG 2.1.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict`) sobre Node.js 22 LTS (≥ 22.12)

**Primary Dependencies**:
- **Backend**: NestJS 11, `@nestjs/jwt`, `@nestjs/passport` (estrategia JWT), `@nestjs/throttler` + `@nest-lab/throttler-storage-redis`, `@nestjs/swagger`, `@nestjs/terminus`, `@nestjs/bullmq` + BullMQ 5, Prisma 6, ioredis 5, `bcrypt` 6, `class-validator` / `class-transformer`, `helmet`, `cookie-parser`, `nestjs-pino`, `@sentry/nestjs`, `prom-client`.
- **Frontend**: React 19, Vite 7, React Router 7, TanStack Query 5, React Hook Form 7, Zod 4, `@fontsource/nunito`, `react-markdown`.

**Storage**:
- PostgreSQL 16 (Prisma, migraciones versionadas), con extensión `pg_trgm` para la búsqueda.
- Redis 7: rate limiting, bloqueo por intentos, revocación de tokens, caché y colas BullMQ.
- Sin archivos binarios en F01, así que no se usa R2 todavía.

**Testing**:
- **Backend unitarias**: Jest.
- **Backend integración**: Jest + Supertest contra PostgreSQL y Redis reales con Docker.
- **Frontend**: Vitest + Testing Library.
- **E2E**: Playwright + `@axe-core/playwright`.
- **Carga**: k6.

**Target Platform**: API y worker en contenedores Linux (Railway). SPA estática (Cloudflare Pages) para navegadores móviles modernos (Chrome Android y Safari iOS de las 2 últimas versiones).

**Project Type**: Aplicación web: monorepo con `backend/` (API + worker) y `frontend/` (SPA).

**Performance Goals**:
- 500 usuarios concurrentes.
- Endpoints de sesión, perfil y administración con p95 < 500 ms.
- `login` y `registro` con p95 < 1 s (SC-009; costo de bcrypt, ver Complexity Tracking).
- LCP < 2,5 s en 4G.
- Registro completo en menos de 2 minutos (SC-001).

**Constraints**:
- La API no guarda estado en el proceso: todo va a PostgreSQL o Redis.
- El access token nunca se persiste en el navegador.
- Las cookies exigen que el frontend y la API compartan el *registrable domain* (research R-05).
- Minimización de datos: no se piden DNI, dirección ni teléfono; de la fecha de nacimiento solo se guarda el año.
- Las rutas autenticadas fallan cerradas si Redis no responde.

**Scale/Scope**:
- Miles de cuentas por temporada de admisión.
- 1 universidad configurada (UNSCH), con el modelo listo para varias.
- Unas 18 pantallas y 20 endpoints.
- 8 tablas.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cómo lo cumple F01 | Estado |
|---|---|---|
| I. Modular por dominios | Módulos `auth` (usuarios, sesión, perfil, consentimientos, auditoría), `catalogo` (universidades y carreras mínimas) y `administracion` (gestión de usuarios). Las capas `api/application/domain/infrastructure` siguen docs/04 §2. `administracion` solo usa `AuthFacade`; `auth` usa `CatalogoFacade.validarCarrera()`. Una regla de ESLint prohíbe importar algo que no sea `index.ts` de otro módulo | ✅ |
| II. Multi-universidad | `universidad_id` en `carreras`, `usuarios`, `documentos_legales`, `consentimientos` y `auditoria`. `TenantInterceptor` y repositorios filtrados por universidad. La universidad por defecto se configura con `UNIVERSIDAD_POR_DEFECTO=unsch`, no en el código | ✅ |
| III. REST sin estado | `/api/v1`, OpenAPI en `/api/docs`, JWT de acceso y refresh. Sin sesión en memoria: la revocación vive en Redis y PostgreSQL | ✅ |
| IV. Escalabilidad horizontal | Dockerfile para la API y el worker; configuración 12-factor (`.env.example`); throttler y bloqueo compartidos en Redis; perfil `replicas` en docker-compose para probar 2 réplicas | ✅ |
| V. Asíncrono | Anonimización en la cola `cuentas` (BullMQ) con reintentos; la solicitud de eliminación responde 202 sin esperar | ✅ |
| VI. Datos | Prisma con migraciones; índices en todas las columnas usadas en filtros y joins (ver data-model); listado del administrador paginado (máx. 50); pool de conexiones de Prisma configurado con `connection_limit` en `DATABASE_URL`; sin archivos en el contenedor. Los respaldos automáticos se configuran en la futura funcionalidad de infraestructura (servicio administrado de Railway) | ✅ |
| VII. Caché en dos niveles | Cada endpoint declara su política en contracts/api-v1.md: `no-store` en todo lo autenticado; *edge* + Redis con invalidación en `/documentos-legales/vigentes` y `/carreras/opciones` | ✅ |
| VIII. Pruebas | Jest unitarias (≥ 70 % en dominio y aplicación), Supertest con PostgreSQL y Redis reales, Playwright para registro e inicio de sesión (flujo crítico de la constitución), k6 `tests/k6/auth.js` | ✅ |
| IX. Seguridad y privacidad | RBAC con `@Roles` y denegación por defecto; DTOs con `whitelist`; bcrypt de costo 12; helmet; throttler en Redis; CORS con lista blanca; consentimiento explícito y versionado; minimización; menores de 14 excluidos y tutor de 14 a 17; supresión con anonimización; logs sin datos personales | ✅ |
| X. Observabilidad | `nestjs-pino` en JSON con `requestId`; `/health` (BD y Redis) en la API y el worker; Sentry; `/metrics` con prom-client | ✅ |
| XI. Recomendaciones explicables | No aplica a F01 | N/A |
| XII. Experiencia de usuario | Español, mobile-first, WCAG 2.1 AA verificado con axe en E2E, estados de carga, error y vacío en todas las pantallas (contracts/ui-rutas.md) | ✅ |
| Restricciones tecnológicas | El stack coincide. Se añade Vitest para las pruebas del frontend (justificado más abajo) | ⚠️ justificado |
| Flujo de trabajo | Rama `001-auth-roles-consent`, CI que bloquea el merge (lint, unitarias, integración, E2E), Conventional Commits | ✅ |

**Resultado del gate (antes de Phase 0)**: PASA, con dos desviaciones justificadas en *Complexity Tracking*.

**Revisión después de Phase 1**: el diseño (data-model, contratos y worker) no introduce violaciones nuevas.
- La lista de revocación en Redis (R-04) refuerza el principio III en lugar de contradecirlo: el proceso sigue sin estado.
- La carpeta `tests/fixtures/` en la raíz no es un proyecto nuevo, solo datos de prueba compartidos.
- **Resultado**: PASA.

## Project Structure

### Documentation (this feature)

```text
specs/001-auth-roles-consent/
├── plan.md              # Este archivo
├── research.md          # Phase 0: decisiones R-01 a R-20
├── data-model.md        # Phase 1: tablas, estados, reglas de dominio
├── quickstart.md        # Phase 1: guía de validación
├── contracts/
│   ├── api-v1.md            # Endpoints, códigos de error, política de caché
│   ├── reglas-validacion.md # Reglas compartidas entre DTOs y Zod
│   ├── ui-rutas.md          # Rutas, pantallas y accesibilidad
│   └── worker-jobs.md       # Cola "cuentas"
├── checklists/requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
.
├── package.json                 # npm workspaces: backend, frontend; scripts dev, lint, build
├── eslint.config.mjs            # ESLint flat config compartida (+ reglas de fronteras entre módulos)
├── .prettierrc  .editorconfig  .nvmrc (22)
├── .env.example                 # Todas las variables (API, worker, frontend, tests)
├── docker-compose.yml           # postgres:16, redis:7; perfil "replicas" (2 API + nginx) para k6
├── docker-compose.test.yml      # PostgreSQL y Redis efímeros para la integración
├── .github/workflows/ci.yml     # lint, unit, integration, build, e2e
├── tests/
│   ├── fixtures/reglas-validacion.json
│   └── k6/auth.js
├── backend/
│   ├── Dockerfile               # multi-stage; CMD API o worker
│   ├── package.json  tsconfig.json  nest-cli.json  jest.config.ts  jest.integration.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   ├── seed.ts              # UNSCH, carreras, administrador inicial, documentos legales v1
│   │   ├── seed-data/carreras-unsch.ts
│   │   └── legal/terminos-v1.md  privacidad-v1.md
│   ├── scripts/publicar-documento-legal.ts  anonimizar-ahora.ts
│   ├── src/
│   │   ├── main.ts              # API: helmet, cors, cookie-parser, prefijo /api/v1, swagger
│   │   ├── worker.ts            # Contexto Nest + procesadores BullMQ + /health mínimo
│   │   ├── app.module.ts  worker.module.ts
│   │   ├── shared/
│   │   │   ├── config/          # Validación de variables de entorno al arrancar
│   │   │   ├── logger/          # nestjs-pino, requestId, ocultamiento de datos sensibles
│   │   │   ├── errores/         # GlobalExceptionFilter (RFC 9457), códigos
│   │   │   ├── auth/            # JwtAuthGuard, RolesGuard, EstadoCuentaGuard, @Public, @Roles, @PermitirPendientes, @UsuarioActual
│   │   │   ├── tenant/          # TenantInterceptor + AsyncLocalStorage
│   │   │   ├── prisma/          # PrismaService
│   │   │   ├── redis/           # RedisService (ioredis), scripts Lua
│   │   │   ├── cache/           # CacheService.obtenerOCalcular, CacheHeaders interceptor
│   │   │   ├── colas/           # Configuración de BullMQ y nombres de colas
│   │   │   ├── salud/           # HealthController (terminus)
│   │   │   └── metricas/        # prom-client + interceptor de latencia
│   │   └── modules/
│   │       ├── auth/
│   │       │   ├── auth.module.ts  index.ts (AuthFacade, AuditoriaFacade)
│   │       │   ├── api/         # auth.controller, perfil.controller, cuenta.controller, legal.controller, dto/
│   │       │   ├── application/ # registrar, iniciar-sesion, renovar-sesion, cerrar-sesion, cambiar-password,
│   │       │   │                # perfil, cambiar-rol, consentimientos, solicitar/cancelar-eliminacion,
│   │       │   │                # anonimizar-cuenta, gestion-usuarios (para la fachada), tokens, intentos-login
│   │       │   ├── domain/      # politica-contrasena, correo, politica-edad, politica-intentos, politica-roles,
│   │       │   │                # politica-administradores, cuenta, avance-perfil, anonimizacion, consentimientos
│   │       │   ├── infrastructure/ # usuarios.repository, perfiles.repository, consentimientos.repository,
│   │       │   │                   # documentos-legales.repository, refresh-tokens.repository, auditoria.repository,
│   │       │   │                   # revocacion.store (Redis), intentos.store (Redis)
│   │       │   └── jobs/        # anonimizacion.processor (solo se carga en el worker), scheduler
│   │       ├── catalogo/
│   │       │   ├── catalogo.module.ts  index.ts (CatalogoFacade)
│   │       │   ├── api/carreras.controller.ts   # GET /carreras/opciones
│   │       │   ├── application/  infrastructure/
│   │       └── administracion/
│   │           ├── administracion.module.ts
│   │           └── api/usuarios-admin.controller.ts  dto/   # usa AuthFacade
│   └── test/                    # integración: auth.e2e-spec, sesion, bloqueo, rbac, perfil, admin, eliminacion, worker
└── frontend/
    ├── package.json  vite.config.ts  vitest.config.ts  playwright.config.ts  tsconfig.json
    ├── index.html
    ├── src/
    │   ├── main.tsx
    │   ├── app/                 # router.tsx, providers (QueryClient, AuthProvider), layouts por rol, RutaProtegida
    │   ├── features/
    │   │   ├── auth/            # bienvenida, registro (3 pasos + menor), ingresar, cambiar-contrasena,
    │   │   │                    # aceptar-documentos, cancelar-eliminacion, esquemas zod, api
    │   │   ├── legal/           # páginas públicas de términos y privacidad
    │   │   ├── inicio/          # inicio de postulante y estudiante, inicio de orientador
    │   │   ├── perfil/          # perfil, cambio de rol
    │   │   ├── cuenta/          # mi cuenta, eliminar cuenta
    │   │   └── admin-usuarios/  # listado, crear, acciones
    │   └── shared/
    │       ├── ui/              # tokens.css, Wari.tsx, BotonPrimario, CampoTexto, CampoContrasena, ... (CSS Modules)
    │       ├── http/            # apiClient, token.ts (memoria), refresh single-flight, problem details
    │       ├── errores/         # mapa de códigos a mensajes en español
    │       └── hooks/
    └── e2e/                     # registro-menor.spec, sesion.spec, acceso-por-rol.spec (+ axe)
```

**Structure Decision**: es la estructura web de docs/04 §1, sin cambios: `backend/` y `frontend/` como workspaces de npm, más `tests/k6` y `tests/fixtures` en la raíz.
- En `backend/src/modules` solo se crean los 3 módulos que F01 necesita (`auth`, `catalogo` mínimo y `administracion`). Los demás llegan con sus funcionalidades.
- El worker comparte el código del backend, pero arranca con `worker.module.ts`, que solo carga los procesadores.

## Decisiones clave (resumen de research.md)

| Tema | Decisión | Ref. |
|---|---|---|
| Sesión | JWT de 15 min en memoria + refresh opaco de 7 días con rotación, hash SHA-256 y familia; duración máxima de 30 días | R-03 |
| Revocación inmediata | `ses:rev:{sid}` y `usr:rev:{usuarioId}` en Redis, consultadas por `JwtAuthGuard` | R-04 |
| Cookie | `SameSite=Strict` ⇒ el frontend y la API bajo el mismo dominio registrable; proxy de Vite en desarrollo | R-05 |
| Bloqueo | Script Lua atómico, 5 fallos / 15 min por IP y por hash del correo; 429 con `Retry-After` | R-06 |
| Autorización | Guards globales con denegación por defecto; "mis datos" sin id en la ruta; repositorios filtrados por universidad | R-07 |
| Anonimización | Borrado de los campos personales en una transacción; correo `NULL` (UNIQUE admite varios `NULL`); consentimientos conservados sin IP | R-11 |
| Worker | Scheduler diario más trabajo retrasado por cuenta; `FOR UPDATE SKIP LOCKED` | R-10 |
| Reglas compartidas | Casos JSON comunes para class-validator y Zod | R-15 |

## Riesgos

| Riesgo | Mitigación |
|---|---|
| bcrypt de costo 12 satura la CPU en el pico de admisión | `UV_THREADPOOL_SIZE`, réplicas horizontales, throttler en login y registro, medición con k6 (SC-009); el costo se puede configurar (`BCRYPT_COST`) sin tocar el código |
| Dominios de producción distintos rompen la cookie Strict | Requisito documentado (R-05) para la funcionalidad de infraestructura; la prueba E2E usa el mismo sitio |
| Redis no disponible | Las rutas autenticadas responden 503 (falla cerrada) y `/health` lo reporta; la reconexión de ioredis tiene *backoff* |
| Textos legales sin validar por la universidad | Se marcan como borrador v1; publicar una versión nueva no requiere código (R-13) |
| Lista de carreras de la UNSCH desactualizada | Seed basado en el prospecto vigente y verificado al implementar; F02 la gestionará desde la administración |

## Complexity Tracking

| Desviación | Por qué se necesita | Alternativa más simple descartada porque |
|---|---|---|
| `POST /auth/login` y `POST /auth/registro` se miden con p95 < 1 s (SC-009) en lugar del p95 < 500 ms general de la constitución (principio IV) | bcrypt de costo 12 (obligatorio por el principio IX y pedido explícitamente) consume unos 250 ms de CPU por operación. Con 500 usuarios concurrentes y pocas réplicas, la cola del *thread pool* supera los 500 ms en p95. El resto de los endpoints de F01 sí se mide con < 500 ms | Bajar el costo a 10 debilita la protección de las contraseñas de menores de edad; añadir réplicas solo para la prueba de carga oculta el costo real. La desviación se limita a 2 endpoints y queda medida en k6 |
| Vitest para las pruebas unitarias del frontend (la constitución nombra Jest) | Vitest reutiliza la configuración de Vite (ESM, JSX, `import.meta.env`) y es compatible con la API de Jest (`describe`, `it`, `expect`), así que no cambia la forma de escribir pruebas. El backend sigue con Jest como exige el principio VIII | Jest en el frontend requiere Babel o `ts-jest` con transformaciones de ESM y *mocks* de `import.meta`: más configuración, más lenta y frágil, sin beneficio |
