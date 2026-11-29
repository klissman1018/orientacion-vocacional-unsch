<!--
Sync Impact Report
===================
Version change: 1.1.0 → 1.2.0 (MINOR: expansión material de guías existentes)

Principios modificados (sin renombrar):
  IV.   Escalabilidad Horizontal — la SPA se publica en Cloudflare Workers como
        archivos estáticos (Workers Static Assets) en lugar de Cloudflare Pages.
  VI.   Gestión de Datos — Cloudflare R2 guarda también los respaldos cifrados de
        la base de datos.

Secciones modificadas:
  Restricciones Tecnológicas — "Cloudflare Pages (frontend)" → "Cloudflare Workers
        (archivos estáticos del frontend)"; R2 también para respaldos cifrados.
  Flujo de Trabajo de Desarrollo — el despliegue automático deja de ser "desde las
        ramas correspondientes": cada merge a `main` se despliega en `staging` (con
        migraciones y prueba de humo) y, solo si pasa, la misma versión se promueve
        a `producción`; si cualquier paso falla, producción conserva su versión.

Principio IX: sin cambios (se mantiene SSL Full Strict).
Secciones añadidas: ninguna
Secciones eliminadas: ninguna

Motivo: specs/002-infra-despliegue/research.md R-01 y R-20 (Cloudflare recomienda
Workers Static Assets para SPA nuevas; promoción staging → producción desde `main`).
Aprobada por el dueño del proyecto el 2026-11-29.

Templates revisados para consistencia:
  ✅ .specify/templates/plan-template.md — genérico; sin cambios necesarios.
  ✅ .specify/templates/spec-template.md — genérico; sin cambios necesarios.
  ✅ .specify/templates/tasks-template.md — genérico; sin cambios necesarios.
  ✅ .specify/templates/checklist-template.md — genérico; sin cambios necesarios.
  ⚠ docs/02-arquitectura-alto-nivel.md (§5, §8, §9, ADR-002) — menciona Cloudflare
     Pages y el pipeline anterior; se actualiza en F02 (tasks.md, fase Polish).
  ⚠ specs/001-auth-roles-consent/plan.md — "Target Platform" menciona Cloudflare
     Pages; es histórico de F01 y no requiere cambio.

Follow-up TODOs: ninguno en este archivo.
-->

# Sistema Inteligente de Orientación Vocacional y Académico (UNSCH) Constitution

## Core Principles

### I. Arquitectura Modular por Dominios

El backend se construye como un **monolito modular** en NestJS, organizado en 10
módulos de dominio: usuarios/auth/perfiles, evaluación vocacional, motor de
recomendaciones, catálogo y comparación de carreras, acompañamiento académico,
biblioteca y referentes, comunidad y mentorías, seguimiento de intereses,
notificaciones y reportes, y administración. Cada módulo expone únicamente
servicios e interfaces públicas; un módulo NUNCA accede directamente a las
tablas o al esquema de persistencia de otro módulo.

**Rationale**: Esta frontera estricta entre módulos permite razonar sobre cada
dominio de forma aislada y, cuando la carga de un módulo lo justifique (p. ej.
el motor de recomendaciones), extraerlo a un microservicio independiente sin
reescribir el resto del sistema.

### II. Multi-Universidad (Multi-Tenant) desde el Inicio

Toda entidad de catálogo (universidades, carreras, áreas, preguntas del test,
ponderaciones, recursos, referentes, publicaciones) MUST asociarse a una
universidad mediante `universidad_id`. La UNSCH es la primera universidad
configurada en el sistema. Incorporar una universidad adicional MUST lograrse
mediante configuración y carga de datos, nunca mediante cambios de código.

**Rationale**: El proyecto tiene proyección de producto real más allá de la
UNSCH; diseñar el modelo de datos multi-tenant desde el día uno evita una
migración costosa y riesgosa más adelante.

### III. API REST sin Estado (Stateless)

La API se versiona en `/api/v1`, se documenta íntegramente con OpenAPI/Swagger,
y usa autenticación JWT (access token + refresh token). El servidor NUNCA
mantiene estado de sesión en memoria del proceso.

**Rationale**: La ausencia de estado en el servidor es condición necesaria para
la escalabilidad horizontal (Principio IV) y para que cualquier réplica pueda
atender cualquier petición sin afinidad de sesión.

### IV. Escalabilidad Horizontal

El backend corre con múltiples réplicas en contenedores Docker sobre Railway.
El frontend es una SPA de React + Vite, compilada de forma estática y
publicada en Cloudflare Workers como archivos estáticos (Workers Static
Assets). Toda configuración de entorno (credenciales,
endpoints, feature flags) se provee mediante variables de entorno, siguiendo
los principios de la metodología de las doce factores (12-factor app). La
meta de capacidad del sistema es soportar 500 usuarios concurrentes durante
temporada de admisión con latencia p95 < 500 ms. Como única excepción, los
endpoints que calculan hashes de contraseñas (registro, inicio de sesión y
cambio de contraseña) tienen una meta de p95 < 1 s, por el costo intencional
de bcrypt exigido en el Principio IX.

**Rationale**: La temporada de admisión concentra picos de tráfico predecibles
pero intensos; el sistema debe poder escalar añadiendo réplicas sin cambios de
código ni configuración embebida. La excepción para el hash de contraseñas
evita debilitar el costo de bcrypt solo para cumplir una meta de latencia
pensada para operaciones sin cómputo criptográfico deliberado.

### V. Procesamiento Asíncrono

Las notificaciones, el envío de correos y el recálculo de recomendaciones se
ejecutan en colas (BullMQ sobre Redis) con política de reintentos. Ninguna de
estas operaciones MUST bloquear el ciclo de petición/respuesta del usuario.

**Rationale**: Operaciones de I/O externo (correo) o de cómputo no trivial
(recalcular recomendaciones) degradan la latencia percibida si se ejecutan de
forma síncrona; delegarlas a colas mantiene la API responsiva y resiliente a
fallos transitorios de servicios externos.

### VI. Gestión de Datos

PostgreSQL es el almacén de datos primario, accedido mediante Prisma ORM con
migraciones versionadas. Toda columna usada en filtros o joins MUST tener un
índice. Todo listado expuesto por la API MUST ser paginado. Las conexiones a
base de datos MUST usar un pool. Las consultas de solo lectura pesadas
(catálogo, reportes) se diseñan para poder apuntar a una réplica de lectura.
El sistema MUST contar con respaldos automáticos. Los archivos binarios
(imágenes, materiales de biblioteca) se almacenan en Cloudflare R2; NUNCA en
el sistema de archivos del contenedor. Los respaldos de la base de datos se
guardan cifrados en Cloudflare R2, fuera del proveedor de la base de datos.

**Rationale**: El contenedor del backend es efímero y sin estado persistente
local; cualquier archivo guardado en su sistema de archivos se pierde al
reiniciar o escalar. Los índices, la paginación y el pool de conexiones son
prerrequisitos de rendimiento bajo carga concurrente.

### VII. Caché en Dos Niveles

El sistema aplica caché en dos capas: (1) Cloudflare como CDN/edge para
activos estáticos y respuestas GET públicas, con cabeceras `Cache-Control`
explícitas; (2) Redis con el patrón cache-aside, TTL definido por dato, e
invalidación activa al modificarse los datos subyacentes. Cada endpoint MUST
declarar explícitamente su política de caché (sin caché, TTL y clave de
invalidación, o caché pública en edge).

**Rationale**: Declarar la política por endpoint evita el caso por defecto más
peligroso —cachear datos sensibles o servir datos obsoletos sin mecanismo de
invalidación— y hace auditable el comportamiento de caché de todo el sistema.

### VIII. Pruebas Obligatorias (NO NEGOCIABLE)

Ninguna funcionalidad se considera terminada sin sus pruebas. El sistema MUST
contar con: pruebas unitarias con Jest en el backend (cobertura mínima del 70%
en servicios de dominio) y con Vitest en el frontend, pruebas de integración
con Supertest contra una base PostgreSQL de prueba, pruebas E2E con Playwright
para los flujos críticos (registro y login, test vocacional, generación de
recomendaciones), y pruebas de carga con k6 que validen los umbrales de
rendimiento (p95 < 500 ms en general y p95 < 1 s en los endpoints que calculan
hashes de contraseñas, según el Principio IV; tasa de error < 1%).

**Rationale**: Al tratarse de un sistema que produce orientación sobre
decisiones de vida importantes (elección de carrera) y maneja datos sensibles,
la corrección funcional y el comportamiento bajo carga no son negociables ni
pueden verificarse solo de forma manual.

### IX. Seguridad y Privacidad

El acceso se controla por roles (postulante, estudiante, orientador,
administrador). Toda entrada externa MUST validarse mediante DTOs y
`class-validator`. Las contraseñas MUST almacenarse con bcrypt. El backend
MUST usar helmet, rate limiting respaldado en Redis (compartido entre
réplicas), y CORS restringido a los orígenes autorizados. El tráfico MUST
viajar sobre HTTPS con Cloudflare en modo SSL Full Strict y WAF habilitado.

El sistema MUST cumplir la Ley N.° 29733 de Protección de Datos Personales del
Perú: consentimiento explícito antes de recolectar datos, términos y política
de privacidad accesibles, minimización de datos (solo se recolecta lo
estrictamente necesario), atención especial al tratamiento de datos de
usuarios menores de edad, y los reportes que el orientador consulta MUST
construirse solo con datos agregados y anonimizados cuando no exista una
relación de orientación activa y consentida con el postulante.

**Rationale**: El sistema procesa datos psicométricos y personales de jóvenes,
una categoría de datos especialmente sensible bajo la ley peruana; la
seguridad técnica (autenticación, cifrado, limitación de tasa) y el
cumplimiento normativo son inseparables del diseño, no un añadido posterior.

### X. Observabilidad

El backend MUST emitir logs estructurados en formato JSON, incluyendo un
identificador de petición (`request_id`) que permita trazar una solicitud a
través de los módulos. Cada réplica MUST exponer un endpoint `/health` para
los balanceadores de carga. Los errores no controlados MUST reportarse a
Sentry. El sistema MUST registrar métricas básicas de rendimiento (latencia,
tasa de error, throughput).

**Rationale**: Con múltiples réplicas sin estado (Principio IV) y procesamiento
asíncrono (Principio V), diagnosticar un incidente sin logs correlacionables
por `request_id` y sin métricas agregadas es impracticable.

### XI. Recomendaciones Explicables

El motor de recomendaciones combina reglas y ponderaciones configurables por
el administrador con similitud de perfil. Toda recomendación devuelta por la
API MUST incluir el porcentaje de afinidad y los factores que la explican. Las
recomendaciones son de carácter orientativo y MUST comunicarse como tales: no
reemplazan el juicio de un orientador profesional.

**Rationale**: Una recomendación de carrera que se presenta como una caja
negra es difícil de confiar y de auditar; exponer el porcentaje y los factores
permite al postulante y al orientador evaluar críticamente el resultado, y la
advertencia explícita evita que el sistema sea percibido como sustituto de
orientación profesional.

### XII. Experiencia de Usuario

La interfaz MUST estar en español, ser responsiva con enfoque mobile-first, y
cumplir el estándar de accesibilidad WCAG 2.1 nivel AA. Toda vista que dependa
de datos remotos MUST manejar explícitamente sus estados de carga, error y
vacío.

**Rationale**: Los postulantes acceden principalmente desde dispositivos
móviles y con conectividad variable; una interfaz que no comunique con
claridad sus estados intermedios genera abandono y desconfianza en una
herramienta que influye en decisiones importantes.

## Restricciones Tecnológicas

- **Frontend**: React + Vite + TypeScript.
- **Backend**: NestJS + TypeScript.
- **Base de datos**: PostgreSQL + Prisma ORM.
- **Colas y caché**: Redis + BullMQ.
- **Contenedores**: Docker.
- **Control de versiones y CI**: GitHub + GitHub Actions.
- **Infraestructura de ejecución**: Railway para backend, base de datos y Redis.
- **Borde y red**: Cloudflare para DNS, CDN, caché de edge, HTTPS/WAF, Cloudflare
  Workers (archivos estáticos del frontend) y Cloudflare R2 (almacenamiento de
  archivos y respaldos cifrados de la base de datos).
- **Estructura de repositorio**: monorepo con las carpetas `frontend/`,
  `backend/`, `tests/k6/` y `docs/`.

Cualquier cambio a esta lista de tecnologías constituye una decisión
arquitectónica y MUST documentarse y justificarse en el `plan.md` de la
funcionalidad que lo motive.

## Flujo de Trabajo de Desarrollo

El desarrollo sigue Spec-Driven Development: cada funcionalidad recorre las
fases `specify → clarify → plan → tasks → analyze → implement`, sin omitir
fases. Cada funcionalidad se desarrolla en una rama propia y se integra a
`main` mediante Pull Request. El pipeline de CI en GitHub Actions MUST ejecutar
lint, pruebas unitarias, pruebas de integración y pruebas E2E antes de permitir
el merge; un PR con el pipeline en rojo NUNCA se fusiona. El sistema opera con
dos entornos, `staging` y `producción`. Cada merge a `main` se despliega
automáticamente en `staging` (con sus migraciones y una prueba de humo) y, solo
si pasa, se promueve la misma versión a `producción`; si cualquier paso falla,
producción conserva su versión. Los mensajes de commit MUST seguir la convención
Conventional Commits.

## Governance

Esta constitución prevalece sobre cualquier otra práctica, guía o convención
usada en el proyecto. Toda complejidad adicional a la descrita en los
Principios Fundamentales (p. ej. un nuevo almacén de datos, un nuevo proyecto
dentro del monorepo, una excepción a las fronteras modulares del Principio I)
MUST justificarse explícitamente en la sección "Complexity Tracking" del
`plan.md` de la funcionalidad que la introduce, incluyendo la alternativa más
simple considerada y la razón por la que se descartó.

Las enmiendas a esta constitución se versionan con Semantic Versioning
(MAJOR.MINOR.PATCH): MAJOR para eliminación o redefinición incompatible de un
principio o regla de gobernanza; MINOR para la adición de un principio nuevo o
una expansión material de una guía existente; PATCH para aclaraciones de
redacción que no cambian el significado normativo. Toda enmienda MUST
registrarse mediante un Sync Impact Report al inicio de este archivo y MUST
revisar la consistencia de `plan-template.md`, `spec-template.md`,
`tasks-template.md` y `checklist-template.md`.

Todo Pull Request MUST verificar cumplimiento con esta constitución como parte
de su revisión; una violación no justificada bloquea el merge.

**Version**: 1.2.0 | **Ratified**: 2026-11-25 | **Last Amended**: 2026-11-29
</content>
