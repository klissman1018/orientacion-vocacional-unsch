# Implementation Plan: F02 · Infraestructura y despliegue

**Branch**: `002-infra-despliegue` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-infra-despliegue/spec.md`

## Summary

F02 pone el sistema en línea en `impulsov.com`, en dos entornos (staging y producción), con despliegue continuo desde `main`, borde de Cloudflare, respaldos cifrados fuera de Railway, observabilidad y la prueba de 500 usuarios.

**Cómo se despliega**
- Un workflow de GitHub Actions construye **una** imagen Docker (API y worker) y **un** bundle del frontend por commit.
- Primero los despliega en staging: la API con sus migraciones como comando previo al despliegue, después el worker y el frontend. Luego ejecuta la prueba de humo (k6 y Playwright).
- Si pasa, promueve **la misma** imagen (por digest) y el mismo bundle a producción y hace una comprobación de solo lectura.
- Si esa comprobación falla, revierte solos la API, el worker y el frontend, sin tocar las migraciones, y avisa abriendo un issue y por correo.

**Dónde corre cada pieza**
- **Railway** (plan Hobby, región US East): un proyecto con los entornos `production` y `staging`.
  - En producción: `api` con 2 réplicas, `worker`, PostgreSQL 16 y Redis administrados sin acceso público, y un cron de respaldo.
  - En staging, todo duerme cuando no se usa.
- **Cloudflare** (plan gratuito):
  - DNS, proxy y SSL **Full (strict)**, con vigilancia del certificado de origen porque Railway desaconseja ese modo;
  - HSTS, WAF administrado y una regla de límite de peticiones para inicio de sesión, registro y contraseña;
  - reglas de caché según docs/02 §7, cabeceras `noindex` y una cabecera secreta de origen que la API exige.
  - El frontend se publica como **Worker de archivos estáticos**, porque Cloudflare ya no recomienda Pages para proyectos nuevos.

**Respaldos y observabilidad**
- Respaldos diarios con `pg_dump` cifrado con `age` en un bucket privado de **R2** con ciclo de vida de 30 días. Un ensayo de restauración en un runner efímero de GitHub Actions mide el RTO.
- Sentry en la API, el worker y el frontend; logs de Railway; Better Stack para disponibilidad y para el heartbeat del respaldo; gitleaks en la CI.

**Ajuste pequeño de F01**: el límite de registros por IP de la API sube de 10 a **60 por minuto** y pasa a ser configurable (`LIMITE_REGISTRO_IP_MIN`), con su contrato y sus pruebas actualizados. Con la IP real detrás de Cloudflare, un aula o un grupo detrás del CGNAT de una operadora comparten IP (R-12). Cloudflare Turnstile queda registrado como mejora futura.

**Costo estimado**: ≈ 9,7 USD al mes (R-18).

Las decisiones y las diferencias con la propuesta base están justificadas en [research.md](./research.md):
- Workers en lugar de Pages (R-01);
- imagen pública en GHCR, porque los registros privados exigen Railway Pro (R-03);
- cron de respaldo dentro de Railway en lugar de GitHub Actions, para no exponer la base (R-13);
- modo estricto con compensaciones frente a la recomendación de Railway (R-11).

## Technical Context

**Language/Version**:
- TypeScript 5 / Node.js 22 (backend y frontend existentes; scripts de infraestructura en Node 22 ESM sin dependencias);
- Bash (POSIX `sh`) en la imagen de respaldo;
- YAML de GitHub Actions.

**Primary Dependencies**:
- Existentes de F01: NestJS 11, Prisma 6, BullMQ 5, React 19 / Vite 7, Playwright y k6.
- Nuevas:
  - `wrangler` (devDependency del frontend), para desplegar el Worker de archivos estáticos;
  - `@sentry/react` y `@sentry/vite-plugin` en el frontend;
  - el CLI `prisma`, que pasa a `dependencies` del backend;
  - en la CI y en las imágenes: `gitleaks` (binario fijado), `age` y `rclone`.

**Storage**:
- PostgreSQL 16 y Redis 7 administrados por Railway (volúmenes de Railway);
- Cloudflare R2 (bucket privado `impulsov-respaldos`), solo para respaldos (FR-028);
- GHCR (imágenes públicas `api` y `respaldo`).

**Testing**:
- Unitarias e integración (Jest / Supertest) para los cambios del backend: cabecera de origen, IP del cliente, reglas de configuración y salida por inactividad del worker.
- Vitest para la resolución del entorno en el frontend, el aviso de staging y la recarga por *chunk* faltante.
- Pruebas de los scripts de infraestructura con `node --test`, usando la API simulada con `fetch` reemplazado.
- Prueba de humo: `tests/k6/humo.js` y `frontend/e2e/humo.spec.ts`.
- Verificación del borde: `tests/validacion/borde-f02.mjs`.
- Carga: `tests/k6/auth.js` con 500 usuarios virtuales.
- Ensayo de restauración: `restauracion.yml`.

**Target Platform**: Railway (contenedores Linux, US East), Cloudflare (borde, Workers y R2), GitHub Actions (`ubuntu-latest`).

**Project Type**: Infraestructura y despliegue de la aplicación web existente (monorepo `backend/` y `frontend/`), con cambios pequeños en ambos.

**Performance Goals**:
- Merge → producción en menos de 15 min (objetivo de diseño ≈ 12 min, R-06).
- Con 500 usuarios: p95 < 500 ms y < 1 s con bcrypt; error < 1 %.
- Al menos el 90 % de aciertos de caché en el borde para el catálogo y los documentos legales.
- Aviso de caída en menos de 5 min.

**Constraints**:
- 5 a 10 USD al mes, con techo de 15 USD.
- Planes gratuitos de Cloudflare (1 regla de límite de peticiones que solo filtra por ruta, 5 reglas personalizadas y 10 de caché), Sentry y Better Stack.
- Sin Kubernetes, sin varias regiones y sin registro privado.
- Repositorio público: los logs de Actions son públicos y nunca imprimen datos.
- Ley N.° 29733: staging solo con datos sintéticos.

**Scale/Scope**:
- 2 entornos;
- 6 servicios en Railway (4 en staging);
- 2 Workers;
- 6 registros DNS;
- unas 12 reglas de borde;
- 6 workflows nuevos o modificados;
- unos 10 documentos de operación.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / regla | Cómo lo cumple F02 | Estado |
|---|---|---|
| I. Modular por dominios | Los cambios del backend (cabecera de origen, IP del cliente, reposo del worker) van en `shared/` (configuración y *middleware*), sin tocar los módulos de negocio | ✅ |
| II. Multi-universidad | No cambia el modelo; `UNIVERSIDAD_POR_DEFECTO=unsch` por entorno | ✅ |
| III. API sin estado | Réplicas detrás del balanceador de Railway sin sesiones pegajosas; todo el estado en PostgreSQL y Redis | ✅ |
| IV. Escalabilidad horizontal | 2 réplicas en producción, configuración por variables de entorno (12 factores) y prueba de 500 usuarios en staging. La SPA se publica en Cloudflare **Workers** (archivos estáticos), no en Pages → **enmienda propuesta** (R-20) | ⚠️ → enmienda |
| V. Procesamiento asíncrono | El worker es un servicio separado. En staging duerme y procesa los trabajos pendientes al despertar (FR-018a) | ✅ |
| VI. Gestión de datos | Respaldos automáticos diarios (cumple "MUST contar con respaldos"); pool limitado por réplica (`connection_limit=10`); R2 para los respaldos. La réplica de lectura queda para el futuro | ✅ |
| VII. Caché en dos niveles | Reglas de caché del borde según docs/02 §7 y caché de Redis de F01 | ✅ |
| VIII. Pruebas obligatorias | Pruebas para todo cambio de código. La CI de los PR se mantiene y se le suma gitleaks; humo y carga con k6 | ✅ |
| IX. Seguridad y privacidad | HTTPS con **Full (strict)** y vigilancia del certificado de origen (R-11), WAF, límite de peticiones, CORS por entorno, secretos fuera del repositorio, datos sintéticos en staging, respaldos cifrados y retención de 30 días reflejada en la política de privacidad | ✅ |
| X. Observabilidad | Logs JSON con `requestId` (Railway), Sentry en los tres servicios, `/health` como healthcheck, monitor externo y heartbeat del worker. Latencia, tasa de error y throughput tienen fuente documentada: logs HTTP de Railway, Better Stack, Sentry y `/metrics` bajo demanda (R-15) | ✅ |
| XI. Recomendaciones explicables | No aplica | — |
| XII. Experiencia de usuario | Aviso visible de staging accesible (contraste AA, `role="status"`), sin cambios en los flujos | ✅ |
| Restricciones tecnológicas | Railway, Cloudflare, Docker y GitHub Actions, como dice la lista. El cambio de Pages a Workers se justifica aquí y en R-01. Better Stack (gratuito) se añade solo para el monitor externo, que la constitución no cubría | ⚠️ → justificado |
| Flujo de trabajo | Rama propia, PR con CI y Conventional Commits. "Despliegue automático desde las ramas correspondientes" → promoción desde `main` → **enmienda propuesta** (R-20) | ⚠️ → enmienda |

**Resultado del gate**: pasa, con la enmienda MINOR v1.2.0 de R-20 como tarea de F02 (antes del primer despliegue) y las justificaciones de *Complexity Tracking*.

**Re-check tras el diseño (fase 1)**: sin violaciones nuevas.
- Los contratos mantienen la API sin estado.
- La cabecera de origen y la IP del cliente no cambian la interfaz pública: `403 origen_no_permitido` solo ocurre fuera del borde.
- Ningún diseño de la fase 1 imprime ni copia datos personales fuera de producción.

## Project Structure

### Documentation (this feature)

```text
specs/002-infra-despliegue/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones R-01 a R-21
├── data-model.md        # Fase 1: entornos, servicios, despliegues, respaldos, secretos
├── quickstart.md        # Fase 1: guía de validación de F02
├── contracts/
│   ├── pipeline-despliegue.md   # deploy.yml y demás workflows: disparadores, jobs, entradas, salidas
│   ├── borde-cloudflare.md      # DNS, ajustes de zona y reglas (lo que aplica borde.mjs)
│   ├── variables-y-secretos.md  # variables por servicio y entorno, e inventario de secretos
│   └── respaldos.md             # formato, nombres, cifrado, retención y restauración
├── checklists/requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
.github/workflows/
├── ci.yml                    # + job gitleaks (PR)
├── deploy.yml                # nuevo: main → staging → humo → producción → comprobación → reversión
├── respaldo-imagen.yml       # nuevo: construye y publica la imagen de respaldo (cambios en docker/respaldo/)
├── restauracion.yml          # nuevo: ensayo de restauración (manual y mensual)
├── verificar-borde.yml       # nuevo: semanal; borde.mjs --verificar + certificado de origen
├── carga.yml                 # nuevo: manual; 500 VU contra staging (escala, regla temporal, k6, restaura)
├── despertar-staging.yml     # nuevo: manual; despierta API y worker de staging
└── dormir-staging.yml        # nuevo, alternativa de R-08 (solo si Serverless no basta)

.gitleaks.toml                # valores de prueba permitidos

infra/
├── railway/railway.mjs       # cliente GraphQL: imagen, desplegar, esperar, vigente, revertir, verificar
├── railway/railway.test.mjs
├── cloudflare/borde.json     # configuración declarativa del borde (sin secretos)
├── cloudflare/borde.mjs      # aplica o verifica borde.json mediante la API de Cloudflare
├── cloudflare/borde.test.mjs
├── cloudflare/certificado-origen.mjs  # vigencia del certificado de Railway con SNI propio
└── respaldos/age-publica.txt # clave pública de los respaldos

docker/respaldo/
├── Dockerfile                # postgres:16-alpine + age + rclone
├── respaldar.sh              # pg_dump → age → R2 + sha256 → heartbeat
└── restaurar.sh              # R2 → sha256 → age -d → pg_restore (restauración real como servicio temporal)

backend/
├── test/registro.e2e-spec.ts # límite de registro: la petición 61 por IP → 429 (antes la 11)
├── Dockerfile                # + ARG APP_VERSION; prisma CLI disponible en runtime; incluye dist/scripts/
├── package.json              # build:scripts (esbuild) compila prisma/seed.ts y scripts/*.ts a dist/scripts/*.js (operaciones puntuales, R-04)
├── package.json              # prisma → dependencies
├── scripts/reconciliar-eliminaciones.ts
└── src/
    ├── shared/config/configuracion.ts       # ORIGEN_BORDE_SECRETO, IP_CLIENTE_CABECERA, WORKER_REPOSO_MIN, APP_VERSION, LIMITE_REGISTRO_IP_MIN + reglas
    ├── shared/limites/limites.ts            # registro: 60/min por IP, tomado de LIMITE_REGISTRO_IP_MIN (antes 10 fijo)
    ├── shared/seguridad/origen-borde.middleware.ts   # 403 sin cabecera de origen (excepto /health)
    ├── shared/seguridad/ip-cliente.ts                # CF-Connecting-IP / XFF (loadtest) / trust proxy
    ├── shared/redis/                                  # family=0 en ioredis
    ├── shared/observabilidad/error-prueba.controller.ts  # GET /api/v1/__error-prueba, solo con SENTRY_ENVIRONMENT=staging
    └── worker.ts / jobs                               # salida por inactividad (WORKER_REPOSO_MIN) y heartbeat (WORKER_HEARTBEAT_URL)
    └── modules/auth/…                                 # eventos de log cuenta.eliminacion_solicitada / cuenta.anonimizada (solo usuarioId)

frontend/
├── wrangler.jsonc            # Workers de archivos estáticos: impulsov / impulsov-staging
├── public/_headers           # caché inmutable de /assets/* y cabeceras de seguridad (CSP…)
└── src/shared/
    ├── config/entorno.ts     # host → URL de la API, entorno y versión
    ├── http/apiClient.ts     # sin Authorization en las rutas públicas (caché del borde, FR-025)
    ├── ui/AvisoStaging.tsx   # aviso visible de "Entorno de pruebas"
    ├── observabilidad/sentry.ts
    └── app/recarga-chunk.ts  # vite:preloadError → recarga única

frontend/e2e/humo.spec.ts     # humo de solo lectura contra BASE_URL externo
tests/k6/humo.js              # humo de API (modo completo y modo lectura; HUMO_FORZAR_FALLO=1 para la prueba de reversión)
tests/validacion/borde-f02.mjs        # HTTPS, redirecciones, HSTS, caché, noindex, 429, origen directo
tests/validacion/restauracion.sql     # consultas de verificación (solo conteos)

docs/
├── 02-arquitectura-alto-nivel.md     # §5, §5.1, §8, §9, ADR-002/010/011
└── operacion/
    ├── runbook.md            # tareas [DUEÑO], despliegue, reversión y avisos
    ├── secretos.md
    ├── respaldos.md
    ├── restauraciones.md     # registro de ensayos
    ├── migraciones.md
    ├── costos.md
    └── carga-500.md          # resultados de la prueba de 500 usuarios

.specify/memory/constitution.md       # enmienda v1.2.0 (R-20)
specs/001-auth-roles-consent/quickstart.md  # §4.3 → enlace a docs/operacion/carga-500.md
specs/001-auth-roles-consent/contracts/api-v1.md  # POST /auth/registro: throttle 60/min por IP (configurable)
specs/001-auth-roles-consent/research.md    # R-06: nota del cambio a 60/min por F02
backend/prisma/legal/                 # política de privacidad: retención de 30 días en los respaldos (versión nueva)
```

**Structure Decision**:
- Se mantiene el monorepo de F01 y la infraestructura se agrupa en `infra/`: scripts de Railway y Cloudflare y la clave pública de los respaldos.
- La imagen de respaldo va en `docker/respaldo/`, junto a `docker/nginx-replicas.conf`.
- Los procedimientos de operación van en `docs/operacion/`.
- No se crea ningún proyecto nuevo: los scripts de `infra/` son ESM sin dependencias y se prueban con `node --test`, igual que `docker/verificar-replicas.mjs`.

**Tareas manuales del dueño de las cuentas**: crear cuentas y tokens, conectar el dominio, emitir el primer certificado de Railway y fijar los límites de uso. Van marcadas **[DUEÑO]** en `docs/operacion/runbook.md` y serán tareas sin `[x]` automático en `tasks.md`.

## Complexity Tracking

| Desviación | Por qué hace falta | Alternativa más simple descartada |
|---|---|---|
| Cloudflare Workers (archivos estáticos) en lugar de Pages, que nombra la constitución | Cloudflare los recomienda para SPA nuevas; además ofrecen versiones con `rollback` para la reversión automática (FR-010a) y `_headers` | Pages: funciona, pero ya no recibe mejoras y su reversión por API es menos directa. Se propone la enmienda v1.2.0 |
| Better Stack, un proveedor fuera de la lista de la constitución | FR-037 exige un monitor **externo** a la plataforma vigilada, y FR-030 un aviso si el respaldo no se ejecuta (heartbeat). Ninguna plataforma de la lista lo ofrece gratis | Un workflow programado de GitHub Actions como monitor: puede retrasarse más de 10 min y se desactiva en repositorios inactivos |
| Script propio `borde.mjs` en lugar de configurar a mano o con Terraform | Hace la configuración del borde revisable en PR, reproducible y verificable (`--verificar`) sin guardar estado | Terraform: necesita estado remoto con bloqueo y un binario más. A mano: no se puede verificar ni reproducir |
| Cabecera secreta de origen y *middleware* nuevo en la API | Railway no permite quitar el acceso directo al origen; sin la cabecera, el WAF y el límite del borde se podrían saltar (FR-026) | IP *allowlist* de Cloudflare en la API: las IP cambian y Railway no ofrece un firewall de entrada |
| Salida por inactividad del worker solo en staging | Un worker BullMQ consulta Redis de forma continua e impide que staging duerma (FR-018a) | Apagar staging con un cron: no despierta solo con tráfico, que es lo que necesita la sesión de usabilidad |
