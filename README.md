# Ruta Wari · Orientación vocacional UNSCH

Sistema Inteligente de Orientación Vocacional y Académico de la **Universidad Nacional de San Cristóbal de Huamanga** (Ayacucho). Ayuda a postulantes y estudiantes a descubrir qué estudiar, con Wari, una vicuña guía, como compañera del recorrido.

Esta versión incluye **F01 · Autenticación, roles, perfiles y consentimiento**: registro con consentimiento (Ley N.° 29733) y tratamiento de menores, inicio y cierre de sesión seguros, cuatro roles (postulante, estudiante, orientador y administrador), perfil con guardado parcial, gestión de usuarios y eliminación de la cuenta con 7 días de gracia. Interfaz en español, pensada primero para el celular.

## Requisitos

- Node.js ≥ 22.12 y npm ≥ 10 (ver `.nvmrc`)
- Docker Desktop con Docker Compose v2 (PostgreSQL 16 y Redis 7)
- Para las E2E: `npx playwright install chromium`
- Para la prueba de carga: k6, o su imagen de Docker `grafana/k6`

## Arranque rápido

```bash
cp .env.example .env          # completar JWT_SECRET, ADMIN_INICIAL_EMAIL y ADMIN_INICIAL_PASSWORD
docker compose up -d          # PostgreSQL :5432 y Redis :6379
npm ci
npm run db:migrate -w backend
npm run db:seed -w backend    # UNSCH, carreras, administrador inicial y documentos legales
npm run dev                   # API :3000, worker y frontend :5173
```

Abre <http://localhost:5173>. La documentación de la API está en <http://localhost:3000/api/docs> (solo fuera de producción).

La guía completa de puesta en marcha y validación, con las pruebas manuales por historia, la carga y la accesibilidad, está en [specs/001-auth-roles-consent/quickstart.md](specs/001-auth-roles-consent/quickstart.md).

## Scripts

| Comando (desde la raíz)                      | Qué hace                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run dev`                                | API, worker y frontend en modo desarrollo                                                        |
| `npm run build`                              | Compila el backend (`nest build`) y el frontend (`vite build`)                                   |
| `npm run lint`                               | ESLint + Prettier + `tsc --noEmit` en los dos workspaces                                         |
| `npm run lint:fix`                           | Corrige lo que ESLint y Prettier pueden corregir solos                                           |
| `npm run test:unit`                          | Jest (backend) y Vitest (frontend)                                                               |
| `npm run test:integration`                   | Supertest contra PostgreSQL y Redis reales (`docker compose -f docker-compose.test.yml up -d`)   |
| `npm run test:e2e`                           | Playwright en un Pixel 7 emulado, con axe; usa su propia base `orientacion_e2e`                  |
| `npm run db:migrate -w backend`              | Migraciones de Prisma en desarrollo                                                              |
| `npm run db:seed -w backend`                 | Datos iniciales (idempotente)                                                                    |
| `npm run legal:publicar -w backend -- …`     | Publica una versión nueva de los términos o de la política de privacidad                         |
| `npm run worker:anonimizar-ahora -w backend` | Solo desarrollo: ejecuta ya la anonimización de cuentas vencidas (`-- --vencer` fuerza el plazo) |
| `npx tsx scripts/limpiar-usuarios-prueba.ts` | Solo desarrollo (en `backend/`): borra las cuentas `*@prueba.local` de la base local             |
| `docker compose --profile replicas up -d`    | 2 réplicas de la API detrás de nginx en :8080                                                    |
| `k6 run tests/k6/auth.js -e BASE_URL=…`      | Prueba de carga de F01 (ver quickstart §4)                                                       |
| `node tests/validacion/quickstart-f01.mjs`   | Recorre la tabla manual del quickstart en un entorno aislado                                     |

## Estructura del monorepo

```text
backend/                  API REST (NestJS 11, Prisma 6) y worker BullMQ
  src/modules/            Módulos de negocio: auth, catalogo, administracion
                          (cada uno con api/, application/, domain/, infrastructure/ y jobs/;
                          los demás módulos solo usan su index.ts)
  src/shared/             Configuración, guards, errores (Problem Details), logs, colas, métricas
  prisma/                 Esquema, migraciones, seed y documentos legales en Markdown
  test/                   Pruebas de integración (Supertest)
  Dockerfile              Imagen de la API y del worker (contexto: la raíz del monorepo)
frontend/                 SPA (React 19, Vite, TanStack Query, React Router)
  src/features/           Pantallas por funcionalidad
  src/shared/ui/          Sistema de diseño "Ruta Wari" (DESIGN.md)
  e2e/                    Pruebas E2E (Playwright + axe)
docker/                   nginx para las réplicas y su script de verificación
tests/k6/                 Prueba de carga y resultados
tests/validacion/         Validación automatizada del quickstart
specs/                    Especificaciones por funcionalidad (spec, plan, contratos, tareas)
docs/                     Análisis, arquitectura y modelo de datos
```

## Documentación

- [Constitución del proyecto](.specify/memory/constitution.md): principios de arquitectura, seguridad, rendimiento y calidad.
- [docs/](docs/): [análisis de requerimientos](docs/01-analisis-requerimientos.md), [arquitectura de alto nivel](docs/02-arquitectura-alto-nivel.md), [modelo de datos](docs/03-modelo-datos.md) y [arquitectura de bajo nivel](docs/04-arquitectura-bajo-nivel.md).
- [DESIGN.md](DESIGN.md): sistema de diseño "Ruta Wari" (colores, tipografía, componentes, movimiento y accesibilidad).
- [specs/001-auth-roles-consent/](specs/001-auth-roles-consent/): especificación, plan, contratos de la API y de la interfaz, modelo de datos y tareas de F01.
