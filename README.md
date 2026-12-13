# Ruta Wari · Orientación vocacional UNSCH

Sistema Inteligente de Orientación Vocacional y Académico de la **Universidad Nacional de San Cristóbal de Huamanga** (Ayacucho). Ayuda a postulantes y estudiantes a descubrir qué estudiar, con Wari, una vicuña guía, como compañera del recorrido. La interfaz está en español y pensada primero para el celular.

**En línea:** <https://impulsov.com> (producción) · <https://staging.impulsov.com> (staging, para pruebas)

> Para el docente: la tabla de criterios de evaluación, con la evidencia y los números de cada uno, está en [docs/entrega/criterios.md](docs/entrega/criterios.md). Lo que queda fuera de esta entrega está en [docs/entrega/trabajo-futuro.md](docs/entrega/trabajo-futuro.md).

## Qué incluye esta versión

- **F01 · Autenticación, roles, perfiles y consentimiento** ([specs/001](specs/001-auth-roles-consent/)):
  - registro con consentimiento (Ley N.° 29733) y tratamiento de menores;
  - inicio y cierre de sesión seguros (access token + refresh token rotativo en cookie);
  - cuatro roles: postulante, estudiante, orientador y administrador;
  - perfil con guardado parcial y gestión de usuarios;
  - eliminación de la cuenta con 7 días de gracia y anonimización.
- **F02 · Infraestructura y despliegue** ([specs/002](specs/002-infra-despliegue/)):
  - dos entornos (staging y producción) en `impulsov.com`;
  - borde de Cloudflare (DNS, CDN, WAF, límite de peticiones y caché);
  - despliegue continuo desde `main` con prueba de humo y reversión automática;
  - prueba de carga de 500 usuarios.
- **F05b · Test vocacional RIASEC** ([specs/003](specs/003-test-riasec/)), adelantado antes de la exploración guiada ([ADR-010](docs/02-arquitectura-alto-nivel.md)):
  - 42 actividades originales en español con escala de 5 puntos, en 7 páginas de 6;
  - resultado con código de 3 letras (teoría de Holland), perfil de 6 dimensiones y hasta 5 carreras de la UNSCH sugeridas;
  - resultado orientativo, no diagnóstico; solo lo ve su dueño, se guarda solo el último y se borra al eliminar la cuenta;
  - política de privacidad v2: de 14 a 17 años se vuelve a pedir la autorización del tutor.

## Arquitectura

```mermaid
flowchart LR
    U["Usuario<br/>(celular o PC)"] --> CF

    subgraph CF["Cloudflare · zona impulsov.com"]
        DNS["DNS + TLS<br/>Full strict, HSTS"]
        WAF["WAF + límite de peticiones<br/>(limite-auth: 50 cada 10 s por IP)"]
        CDN["CDN / caché de borde<br/>(catálogo público, assets)"]
    end

    CF -->|"impulsov.com<br/>staging.impulsov.com"| W["Cloudflare Workers<br/>(archivos estáticos)<br/>SPA React 19 + Vite"]
    CF -->|"api.impulsov.com<br/>api-staging.impulsov.com"| API

    subgraph RW["Railway · por entorno"]
        API["API REST NestJS 11<br/>2 réplicas en producción"]
        WK["Worker BullMQ<br/>(trabajos diferidos)"]
        PG[("PostgreSQL 16")]
        RD[("Redis 7<br/>caché, colas, límites")]
    end

    API --> PG
    API --> RD
    WK --> RD
    WK --> PG
```

- El frontend es una SPA servida desde Cloudflare Workers como archivos estáticos.
- La API está en Railway detrás del proxy de Cloudflare. Solo atiende peticiones que vienen del borde, porque Cloudflare añade una cabecera secreta de origen.
- **Caché en dos niveles:**
  - el borde de Cloudflare cachea las respuestas `GET` públicas, como el catálogo y los documentos legales;
  - Redis hace de caché (cache-aside) dentro de la API;
  - todo lo personal se responde con `no-store`.
- Detalle del diseño en [docs/02-arquitectura-alto-nivel.md](docs/02-arquitectura-alto-nivel.md) y [docs/04-arquitectura-bajo-nivel.md](docs/04-arquitectura-bajo-nivel.md). Módulos de NestJS, secuencias de login y registro en [docs/entrega/arquitectura.md](docs/entrega/arquitectura.md); diagrama entidad-relación en [docs/entrega/base-de-datos.md](docs/entrega/base-de-datos.md). Las secciones §5 y §8 de docs/02 ya describen lo desplegado (Workers y la zona `impulsov.com`); la §9 (pipeline) y los ADR nuevos quedan para la tarea T104 de F02.

## Stack

| Capa            | Tecnología                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| Frontend        | React 19, Vite 7, React Router 7, TanStack Query 5, Zod 4; sistema de diseño propio ([DESIGN.md](DESIGN.md)) |
| Backend         | Node.js 22, NestJS 11, Prisma 6, BullMQ 5, ioredis 5                                                         |
| Datos           | PostgreSQL 16, Redis 7                                                                                       |
| Pruebas         | Jest 30, Vitest 3, Supertest, Playwright 1.65 (con axe), k6 1.3                                              |
| Infraestructura | Cloudflare (DNS, CDN, WAF, Workers), Railway (API, worker, PostgreSQL, Redis), GitHub Actions, GHCR          |

## Enfoque Spec-Driven Development

Cada funcionalidad sigue el ciclo de [Spec Kit](https://github.com/github/spec-kit), con una [constitución](.specify/memory/constitution.md) de principios que todo plan debe respetar:

```mermaid
flowchart LR
    C["Constitución<br/>.specify/memory/"] -.-> S
    S["spec.md<br/>qué y por qué"] --> CL["clarify<br/>dudas resueltas"]
    CL --> P["plan.md + research.md<br/>data-model.md + contracts/"]
    P --> T["tasks.md<br/>tareas ordenadas"]
    T --> I["Implementación<br/>pruebas primero"]
    I --> V["checklists/<br/>validación"]
```

| Funcionalidad                               | Carpeta                                                        | Tareas hechas                                                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| F01 · Autenticación, roles y consentimiento | [specs/001-auth-roles-consent/](specs/001-auth-roles-consent/) | 166 de 167 (falta T166: sesión de usabilidad con personas reales)                                                                  |
| F02 · Infraestructura y despliegue          | [specs/002-infra-despliegue/](specs/002-infra-despliegue/)     | 78 de 111 (faltan las fases 8, respaldos, y 9, monitoreo, y el pulido final; ver [trabajo futuro](docs/entrega/trabajo-futuro.md)) |
| F05b · Test vocacional RIASEC               | [specs/003-test-riasec/](specs/003-test-riasec/)               | 33 de 33 (SDD ligero: spec, tasks y anexo de ítems y mapeo)                                                                        |

El análisis previo está en [docs/](docs/): requerimientos (31 RF y 16 RNF), arquitectura de alto y bajo nivel y modelo de datos.

## Cómo correrlo en local

Requisitos:

- Node.js ≥ 22.12 y npm ≥ 10 (ver `.nvmrc`);
- Docker Desktop con Docker Compose v2.

```bash
cp .env.example .env          # completar JWT_SECRET, ADMIN_INICIAL_EMAIL y ADMIN_INICIAL_PASSWORD
docker compose up -d          # PostgreSQL :5432 y Redis :6379
npm ci
npm run db:migrate -w backend
npm run db:seed -w backend    # UNSCH, 31 carreras con perfil RIASEC, administrador inicial y documentos legales
npm run dev                   # API :3000, worker y frontend :5173
```

Abre <http://localhost:5173>. La documentación de la API está en <http://localhost:3000/api/docs> (solo fuera de producción). Guía completa, con las pruebas manuales por historia: [specs/001-auth-roles-consent/quickstart.md](specs/001-auth-roles-consent/quickstart.md).

## Pruebas

Recuento al 2026-12-12 en la rama `main`, todas en verde:

| Tipo                       | Herramienta                                                   | Pruebas                               | Cómo se ejecuta                                                                |
| -------------------------- | ------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------ |
| Unitarias del backend      | Jest (cobertura ≥ 70 % exigida en `domain/` y `application/`) | **485** (46 suites)                   | `npm run test:unit -w backend`                                                 |
| Unitarias del frontend     | Vitest                                                        | **299** (22 archivos)                 | `npm run test:unit -w frontend`                                                |
| Integración                | Supertest contra PostgreSQL y Redis reales                    | **170** (17 suites)                   | `docker compose -f docker-compose.test.yml up -d` y `npm run test:integration` |
| E2E                        | Playwright en un Pixel 7 emulado, con axe en cada pantalla    | **17** (8 archivos)                   | `npm run test:e2e -w frontend` (requiere `npx playwright install chromium`)    |
| Scripts de infraestructura | `node --test`                                                 | **123**                               | `npm run test:infra`                                                           |
| Carga                      | k6                                                            | 500 usuarios virtuales contra staging | `.github/workflows/carga.yml`                                                  |

**Prueba de carga de 500 usuarios** (staging con 2 réplicas, [run 48990906689](https://github.com/klissman1018/orientacion-vocacional-unsch/actions/runs/48990906689)):

- **0 % de peticiones fallidas** y 100 % de checks.
- **p95 por operación:**
  - login 409 ms, registro 431 ms y contraseña 614 ms (umbral 1000 ms, por bcrypt de costo 12);
  - sesión 62 ms y renovación 100 ms (umbral 500 ms).
- **Catálogo:** p95 de **56 ms sin caché y 21 ms con la caché del borde**.

Detalle en [docs/operacion/carga-500.md](docs/operacion/carga-500.md).

## CI/CD

**En cada pull request** ([ci.yml](.github/workflows/ci.yml)) corren 6 checks:

| Check                  | Qué valida                                      |
| ---------------------- | ----------------------------------------------- |
| Secretos (gitleaks)    | Que ningún commit del PR lleve secretos         |
| Lint                   | ESLint, Prettier y `tsc --noEmit`               |
| Pruebas unitarias      | Jest con cobertura, Vitest y `node --test`      |
| Pruebas de integración | Supertest con PostgreSQL y Redis como servicios |
| Build                  | API (`nest build`) y frontend (`vite build`)    |
| E2E                    | Playwright en Pixel 7 con axe                   |

**En cada merge a `main`** ([deploy.yml](.github/workflows/deploy.yml)):

```mermaid
flowchart LR
    M["merge a main"] --> B["construir<br/>imagen Docker → GHCR<br/>(fijada por digest)"]
    B --> S["staging<br/>migraciones → API → worker + frontend"]
    S --> HS{"humo k6 + Playwright<br/>(staging)"}
    HS -- falla --> X["se detiene:<br/>producción intacta"]
    HS -- ok --> P["producción<br/>migraciones → API → worker + frontend"]
    P --> HP{"comprobación<br/>de solo lectura"}
    HP -- ok --> OK["promovida"]
    HP -- falla --> R["reversión automática<br/>a las versiones previas + issue"]
```

- Las migraciones de la base de datos nunca se revierten.
- Un despliegue promovido tarda normalmente entre 4 y 7 min.
- Se validaron a propósito una reversión automática y otra manual (5 min 46 s), además de fallos provocados en el build, en las migraciones y en el humo ([validacion-f02.md](specs/002-infra-despliegue/checklists/validacion-f02.md) §3).

Operación (despliegues, reversiones, secretos y migraciones): [docs/operacion/runbook.md](docs/operacion/runbook.md).

## Mapa del repositorio

| Qué                                                        | Dónde                                                                                                                                                                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requerimientos, arquitectura y modelo de datos             | [docs/01 a 04](docs/)                                                                                                                                                                                    |
| Principios del proyecto (constitución)                     | [.specify/memory/constitution.md](.specify/memory/constitution.md)                                                                                                                                       |
| Especificación, plan, contratos y tareas por funcionalidad | [specs/](specs/)                                                                                                                                                                                         |
| Validaciones con evidencia                                 | [specs/001…/checklists/validacion-f01.md](specs/001-auth-roles-consent/checklists/validacion-f01.md), [specs/002…/checklists/validacion-f02.md](specs/002-infra-despliegue/checklists/validacion-f02.md) |
| API y worker (NestJS, Prisma)                              | [backend/](backend/): `src/modules/` (auth, catalogo, administracion), `src/shared/`, `prisma/`, `test/`                                                                                                 |
| SPA (React) y sistema de diseño                            | [frontend/](frontend/): `src/features/`, `src/shared/ui/`, `e2e/` · [DESIGN.md](DESIGN.md)                                                                                                               |
| Borde de Cloudflare (DNS, reglas, caché)                   | [infra/cloudflare/](infra/cloudflare/) (`borde.json` + `borde.mjs`)                                                                                                                                      |
| Cliente de Railway (desplegar, revertir, escalar)          | [infra/railway/](infra/railway/)                                                                                                                                                                         |
| Workflows de GitHub Actions                                | [.github/workflows/](.github/workflows/)                                                                                                                                                                 |
| Pruebas de carga y humo (k6) y resultados                  | [tests/k6/](tests/k6/)                                                                                                                                                                                   |
| Operación: runbook, secretos, migraciones y carga          | [docs/operacion/](docs/operacion/)                                                                                                                                                                       |
| Seguridad de dependencias                                  | [docs/seguridad-dependencias.md](docs/seguridad-dependencias.md)                                                                                                                                         |
| Entrega del curso                                          | [docs/entrega/](docs/entrega/)                                                                                                                                                                           |

## Scripts

| Comando (desde la raíz)                                        | Qué hace                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                                                  | API, worker y frontend en modo desarrollo                           |
| `npm run build`                                                | Compila el backend y el frontend                                    |
| `npm run lint` / `npm run lint:fix`                            | ESLint, Prettier y `tsc --noEmit` / corrige lo automático           |
| `npm run test:unit`                                            | Jest (backend) y Vitest (frontend)                                  |
| `npm run test:integration`                                     | Supertest contra PostgreSQL y Redis reales                          |
| `npm run test:e2e`                                             | Playwright en Pixel 7 con axe (base propia `orientacion_e2e`)       |
| `npm run test:infra`                                           | Pruebas de los scripts de `infra/`                                  |
| `npm run db:migrate -w backend` / `npm run db:seed -w backend` | Migraciones / datos iniciales (idempotente)                         |
| `npm run legal:publicar -w backend -- …`                       | Publica una versión nueva de los términos o de la privacidad        |
| `docker compose --profile replicas up -d`                      | 2 réplicas de la API detrás de nginx en :8080                       |
| `node tests/validacion/quickstart-f01.mjs`                     | Recorre la tabla manual del quickstart de F01 en un entorno aislado |
