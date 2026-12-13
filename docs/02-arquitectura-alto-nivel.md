# 02 · Arquitectura de Alto Nivel

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Versión:** 1.1 · **Fecha:** 27/11/2026 (v1.0: 25/11/2026)
**Criterios del docente que cubre:** 3 (Arquitectura de alto nivel), 8 (Escalabilidad del frontend y backend), 10 (DNS y CDN), 11 (Caché) y 12 (CI/CD, a nivel de diseño)
**Documentos relacionados:** `.specify/memory/constitution.md` (v1.0.0) · `docs/01-analisis-requerimientos.md`

---

## 1. Estilo arquitectónico

Se adopta un **monolito modular en capas, desplegado como servicios sin estado y escalables horizontalmente**, con procesamiento asíncrono por colas y caché en dos niveles.

| Opción evaluada | Ventajas | Desventajas | Decisión |
|---|---|---|---|
| Monolito tradicional (sin módulos) | Simple de iniciar | Acoplamiento alto; difícil de escalar y de mantener | ✗ Descartado |
| **Monolito modular** | Un solo despliegue, pruebas sencillas, bajo costo; límites claros entre dominios | Escala como un todo (mitigado con réplicas y workers) | ✓ **Elegido** |
| Microservicios | Escalado y despliegue independientes por servicio | Alta complejidad operativa (red, observabilidad distribuida, consistencia) y costo elevado para un equipo pequeño | ✗ Prematuro; queda como evolución futura |

**Justificación:** el sistema tiene 10 dominios funcionales bien diferenciados, pero un único equipo de desarrollo y un presupuesto acotado. El monolito modular entrega la separación de responsabilidades de los microservicios sin su costo operativo. Como cada módulo se comunica solo mediante interfaces públicas (principio I de la constitución), un módulo con alta carga, como el **motor de recomendaciones**, puede extraerse a un servicio independiente cuando las métricas lo justifiquen.

---

## 2. C4 — Nivel 1: Diagrama de contexto

Muestra el sistema como una caja negra, sus usuarios y los sistemas externos con los que interactúa.

```mermaid
flowchart TB
    postulante(["👤 Postulante<br/><i>Joven que elige carrera</i>"])
    estudiante(["👤 Estudiante<br/><i>Alumno de la UNSCH</i>"])
    orientador(["👤 Orientador<br/><i>Tutor / psicólogo</i>"])
    admin(["👤 Administrador<br/><i>Gestiona la plataforma</i>"])

    sistema["<b>Sistema Inteligente de Orientación<br/>Vocacional y Académico</b><br/><i>Evalúa intereses, recomienda carreras con<br/>explicación, acompaña al estudiante y<br/>conecta a la comunidad académica</i>"]

    correo["📧 Proveedor de correo<br/><i>SMTP transaccional</i>"]
    sentry["🛰 Sentry<br/><i>Monitoreo de errores</i>"]

    postulante -- "Se evalúa, explora y compara carreras" --> sistema
    estudiante -- "Recibe plan de desarrollo, recursos y mentorías" --> sistema
    orientador -- "Publica actividades y consulta reportes agregados" --> sistema
    admin -- "Configura catálogos, preguntas y ponderaciones" --> sistema
    sistema -- "Envía notificaciones" --> correo
    sistema -- "Reporta errores y rendimiento" --> sentry

    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999,stroke:#6b6b6b,color:#fff
    class postulante,estudiante,orientador,admin person
    class sistema system
    class correo,sentry external
```

---

## 3. C4 — Nivel 2: Diagrama de contenedores

Muestra las aplicaciones y los almacenes de datos que forman el sistema, y cómo se comunican.

```mermaid
flowchart TB
    usuario(["👤 Usuarios<br/>(navegador / móvil)"])

    subgraph CF["☁️ Cloudflare (borde de red)"]
        dns["DNS + Proxy<br/><i>SSL Full strict, WAF,<br/>rate limiting</i>"]
        cdn["CDN / Caché de borde<br/><i>Estáticos y GET públicos</i>"]
        spa["<b>Aplicación Web (SPA)</b><br/><i>React + Vite + TypeScript</i><br/>Cloudflare Workers (estáticos)"]
        r2[("<b>Almacenamiento de archivos</b><br/><i>Cloudflare R2</i><br/>Imágenes y materiales")]
    end

    subgraph RW["🚂 Railway (cómputo y datos)"]
        api["<b>API REST</b><br/><i>NestJS + TypeScript</i><br/>/api/v1 · N réplicas sin estado"]
        worker["<b>Worker de colas</b><br/><i>NestJS + BullMQ</i><br/>Notificaciones y recálculos"]
        db[("<b>Base de datos</b><br/><i>PostgreSQL + Prisma</i><br/>Primaria + réplica de lectura")]
        redis[("<b>Redis</b><br/><i>Caché, colas BullMQ<br/>y rate limiting</i>")]
    end

    correo["📧 Proveedor SMTP"]
    sentry["🛰 Sentry"]

    usuario -- "HTTPS" --> dns
    dns --> cdn
    cdn -- "impulsov.com" --> spa
    cdn -- "api.impulsov.com (JSON/HTTPS)" --> api
    spa -. "Llama a la API (fetch, JWT)" .-> api
    usuario -- "Descarga archivos (URL firmada)" --> r2

    api -- "Lee y escribe (Prisma)" --> db
    api -- "Cache-aside, encola trabajos" --> redis
    api -- "Sube archivos" --> r2
    worker -- "Consume trabajos" --> redis
    worker -- "Lee y escribe" --> db
    worker -- "Envía correos" --> correo
    api -. "Errores" .-> sentry
    worker -. "Errores" .-> sentry

    classDef container fill:#438dd5,stroke:#2e6295,color:#fff
    classDef store fill:#2f7a4a,stroke:#1f5232,color:#fff
    classDef edge fill:#f38020,stroke:#b35d14,color:#fff
    class spa,api,worker container
    class db,redis,r2 store
    class dns,cdn edge
```

### 3.1 Responsabilidad de cada contenedor

| Contenedor | Tecnología | Responsabilidad | Cómo escala |
|---|---|---|---|
| Aplicación Web (SPA) | React, Vite, TypeScript | Interfaz para los 4 roles; enrutamiento en el cliente; consumo de la API | Archivos estáticos servidos desde la red global de Cloudflare: escala sin servidores propios |
| API REST | NestJS, TypeScript | Lógica de negocio de los 10 módulos, autenticación JWT, autorización por roles, validación | Horizontal: N réplicas sin estado detrás del balanceador de Railway |
| Worker de colas | NestJS, BullMQ | Envío de notificaciones, recálculo de recomendaciones y tareas pesadas fuera de la petición | Horizontal e independiente de la API: más workers si crece la cola |
| Base de datos | PostgreSQL 16, Prisma | Persistencia transaccional de usuarios, evaluaciones, catálogos e historial | Vertical (más recursos), índices, pool de conexiones y réplica de lectura para catálogo y reportes |
| Redis | Redis 7 | Caché de aplicación, colas, rate limiting compartido entre réplicas, lista de revocación de tokens | Vertical; separable en instancias distintas para caché y colas |
| Almacenamiento de archivos | Cloudflare R2 | Fotos de referentes, portadas y materiales | Almacenamiento de objetos administrado |

---

## 4. Vista de módulos del backend

Los 10 módulos funcionales de la propuesta, más un módulo transversal (`shared`). Las flechas indican **dependencias permitidas** a través de interfaces públicas; está prohibido que un módulo acceda a las tablas de otro.

```mermaid
flowchart LR
    subgraph core["Núcleo"]
        auth["Usuarios, Auth<br/>y Perfiles"]
        admin["Administración"]
    end
    subgraph orientacion["Orientación vocacional"]
        catalogo["Catálogo y<br/>Comparación"]
        evaluacion["Evaluación y<br/>Exploración guiada"]
        motor["Motor de<br/>Recomendaciones"]
        seguimiento["Seguimiento de<br/>Intereses"]
    end
    subgraph academico["Acompañamiento académico"]
        acomp["Acompañamiento y<br/>Plan de Desarrollo"]
        biblio["Biblioteca y<br/>Referentes"]
        comunidad["Comunidad y<br/>Mentorías"]
    end
    subgraph soporte["Soporte"]
        notif["Notificaciones<br/>y Reportes"]
    end
    shared[["shared: config, logger,<br/>caché, guards, errores"]]

    evaluacion --> catalogo
    motor --> evaluacion
    motor --> catalogo
    motor --> seguimiento
    acomp --> catalogo
    acomp --> biblio
    acomp --> motor
    comunidad --> catalogo
    comunidad --> notif
    biblio --> catalogo
    admin --> catalogo
    admin --> evaluacion
    admin --> comunidad
    notif --> auth
```

| Módulo | Requerimientos que atiende | Funcionalidad SDD |
|---|---|---|
| Usuarios, Auth y Perfiles | RF-01, RF-02, RF-03 | F01 |
| Administración | RF-22, RF-23 | F02, F12 |
| Catálogo y Comparación | RF-08, RF-09, RF-10 | F03 |
| Evaluación y Exploración guiada | RF-04, RF-05, RF-24 a RF-28 | F04, F05b |
| Motor de Recomendaciones | RF-06, RF-07, RF-19 | F05, F09 |
| Acompañamiento y Plan de Desarrollo | RF-11, RF-12 | F06 |
| Biblioteca y Referentes | RF-13, RF-14, RF-15 | F07 |
| Comunidad y Mentorías | RF-16, RF-17 | F08 |
| Seguimiento de Intereses | RF-18 | F09 |
| Notificaciones y Reportes | RF-20, RF-21 | F10, F11 |

---

## 5. Diagrama de despliegue

> Actualizado el 2026-12-12 con lo desplegado en F02 ([research R-20 y R-21](../specs/002-infra-despliegue/research.md)): el frontend está en **Cloudflare Workers** (archivos estáticos), no en Pages; los dominios son los reales de `impulsov.com`; la imagen usa `node:22-bookworm-slim`. La réplica de lectura y el respaldo en R2 siguen siendo diseño, todavía sin implementar.

```mermaid
flowchart TB
    subgraph cliente["Dispositivo del usuario"]
        nav["Navegador web<br/>(móvil / PC)"]
    end

    subgraph cloudflare["Cloudflare — zona impulsov.com (edge)"]
        cfdns["DNS autoritativo<br/>impulsov.com"]
        cfproxy["Proxy inverso<br/>TLS Full (strict) · WAF · límite limite-auth"]
        cfcache["Caché CDN<br/>(Cache Rules)"]
        workers["Cloudflare Workers<br/>archivos estáticos (build de Vite)<br/>impulsov.com · staging.impulsov.com"]
        r2b[("R2<br/>respaldos cifrados<br/>(diseño, fase 8)")]
    end

    subgraph railway["Railway — US East (un proyecto, entornos production y staging)"]
        lb["Proxy de Railway"]
        api1["API réplica 1<br/>imagen node:22-bookworm-slim"]
        api2["API réplica 2"]
        wk["Worker BullMQ<br/>(misma imagen)"]
        pg[("PostgreSQL 16<br/>primaria")]
        pgr[("PostgreSQL<br/>réplica de lectura<br/>(futura)")]
        rd[("Redis 7")]
    end

    gh["GitHub<br/>repositorio + Actions + GHCR"]

    nav --> cfdns --> cfproxy --> cfcache
    cfcache -- "impulsov.com" --> workers
    cfcache -- "api.impulsov.com<br/>(+ cabecera secreta de origen)" --> lb
    lb --> api1 & api2
    api1 & api2 --> pg
    api1 & api2 -. "lecturas pesadas (futuro)" .-> pgr
    pg -. "replicación (futuro)" .-> pgr
    api1 & api2 --> rd
    wk --> rd
    wk --> pg
    pg -. "respaldo diario (diseño)" .-> r2b

    gh -- "wrangler deploy (frontend)" --> workers
    gh -- "imagen por digest (API y worker)" --> railway
```

### 5.1 Entornos

| Entorno | Frontend | Backend y datos | Propósito |
|---|---|---|---|
| **Local** | `vite dev` en el puerto 5173 | `docker compose` (PostgreSQL, Redis) + `nest start --watch` | Desarrollo y pruebas unitarias e integración |
| **Staging** | `https://staging.impulsov.com` (Worker de staging) | `https://api-staging.impulsov.com`, entorno `staging` de Railway: 1 réplica que duerme sin uso (2 durante la prueba de carga) | Humo de cada despliegue, prueba de carga k6 y sesión de usabilidad |
| **Producción** | `https://impulsov.com` (`www` redirige a la raíz) | `https://api.impulsov.com`, entorno `production` de Railway: 2 réplicas | Usuarios reales |

---

## 6. Escalabilidad del frontend y del backend (criterio 8)

### 6.1 Frontend

| Táctica | Implementación | Beneficio |
|---|---|---|
| Distribución en el borde | Build estático de Vite publicado en Cloudflare Workers como archivos estáticos (red global) | Sin servidor que saturar; latencia baja desde Ayacucho |
| Code splitting por rutas | `React.lazy()` + `import()` dinámico en cada página y panel de rol | El postulante no descarga el código del panel de administración |
| Assets con hash e inmutables | `assets/*.[hash].js` con `Cache-Control: public, max-age=31536000, immutable` | Se descargan una sola vez; invalidación automática en cada despliegue |
| Caché de datos en el cliente | TanStack Query (stale-while-revalidate, deduplicación de peticiones) | Menos llamadas a la API |
| Paginación y listas virtualizadas | Paginación por cursor en los listados | Rendimiento estable con muchos registros |
| Imágenes optimizadas | WebP/AVIF, `loading="lazy"`, tamaños responsivos desde R2 | Menos ancho de banda en el móvil |

### 6.2 Backend

| Táctica | Implementación | Beneficio |
|---|---|---|
| Servicio sin estado | JWT en lugar de sesiones en memoria; refresh tokens y revocación en Redis/BD | Cualquier réplica atiende cualquier petición |
| Escalado horizontal | Réplicas de la API en Railway detrás de su balanceador | Más capacidad agregando instancias |
| Separación API / worker | Trabajos lentos (correos, recálculos) en un proceso worker independiente | Las peticiones responden rápido aunque haya picos |
| Rate limiting distribuido | `@nestjs/throttler` con almacenamiento en Redis + reglas de Cloudflare | Protección contra abuso, coherente entre réplicas |
| Pool de conexiones | Pool de Prisma limitado por réplica (`connection_limit`) | Evita agotar las conexiones de PostgreSQL al escalar |
| Health checks | `GET /health` (BD y Redis) para el balanceador | Las réplicas defectuosas salen de rotación |
| Apagado ordenado | `enableShutdownHooks()` en NestJS | Despliegues sin cortar peticiones en curso |

---

## 7. Estrategia de caché en dos niveles (criterio 11)

```mermaid
flowchart LR
    U[Usuario] --> B{Caché del<br/>navegador}
    B -- miss --> E{Caché de borde<br/>Cloudflare}
    E -- miss --> A[API NestJS]
    A --> R{Redis<br/>cache-aside}
    R -- miss --> D[(PostgreSQL)]
    D --> R
    R --> A
    A --> E
    E --> B
```

| Recurso | Nivel | Política | Invalidación |
|---|---|---|---|
| `index.html` | Navegador / Cloudflare | `no-cache` (siempre revalida) | Cada despliegue |
| `assets/*` (JS, CSS, fuentes) | Navegador + Cloudflare | `max-age=31536000, immutable` | Nombre con hash |
| `GET /api/v1/carreras`, `/carreras/:id`, `/areas` (públicos) | Cloudflare + Redis | `public, s-maxage=300, stale-while-revalidate=60` | Purga por URL desde el módulo de administración al editar |
| `GET /api/v1/referentes`, `/recursos` (públicos) | Cloudflare + Redis | `public, s-maxage=600` | Purga por URL al editar |
| Preguntas del test vigente | Redis | TTL 1 h, clave `u:{uid}:test:v{version}` | Al publicar una nueva versión del test |
| Resultado de recomendaciones | Redis | TTL 24 h, clave `u:{uid}:rec:{evaluacionId}:r{versionReglas}` | Al cambiar el perfil, las reglas o la evaluación |
| Reportes agregados del orientador | Redis | TTL 15 min | Expiración |
| Endpoints autenticados con datos personales | — | `private, no-store` | No se cachean en el borde |

> **Regla de seguridad:** Cloudflare solo cachea respuestas `GET` públicas sin cabecera `Authorization`. Todo lo personal usa `Cache-Control: private, no-store`.

**Medición:** cabecera `cf-cache-status` (HIT/MISS) para Cloudflare, y métricas de aciertos y fallos de Redis en los logs. En la fase de pruebas de carga se ejecutará el mismo escenario k6 **con y sin caché** para cuantificar la mejora (criterio 13).

---

## 8. DNS, dominio y CDN con Cloudflare (criterio 10)

> Actualizado el 2026-12-12. La configuración se aplica como código desde [infra/cloudflare/borde.json](../infra/cloudflare/borde.json) con `borde.mjs aplicar`, y un workflow semanal (`verificar-borde.yml`) comprueba que la zona no se ha desviado. Contrato: [borde-cloudflare.md](../specs/002-infra-despliegue/contracts/borde-cloudflare.md).

| Registro / configuración | Valor | Propósito |
|---|---|---|
| Dominio y nameservers | `impulsov.com`, registrado en Cloudflare Registrar | Cloudflare administra el DNS |
| `impulsov.com` y `staging.impulsov.com` | Dominios personalizados de Workers (los crea `wrangler deploy`) | Frontend estático de producción y de staging |
| `www` (AAAA `100::`, proxied 🟠) | Redirección 301 a `https://impulsov.com` (regla `www-a-raiz`) | Un solo dominio canónico |
| `api` / `api-staging` (CNAME, proxied 🟠) | `<servicio>.up.railway.app` | API de producción y de staging en Railway, detrás del proxy de Cloudflare |
| `_railway-verify.api*` (TXT) | Valor que da Railway | Verificación del dominio y certificado en Railway |
| SSL/TLS | **Full (strict)**, TLS mínimo 1.2, TLS 1.3, HSTS de 1 año con subdominios | Cifrado extremo a extremo. **SSL Labs A+** en los cuatro hosts (T069) |
| Always Use HTTPS y Automatic HTTPS Rewrites | Activados | Redirige HTTP a HTTPS |
| Cabecera de origen | Transform Rule que añade `X-Origen-Borde` (un secreto por entorno) hacia la API | La API solo atiende lo que pasó por Cloudflare |
| WAF | *Cloudflare Free Managed Ruleset* y regla `bloquear-internos` (`/metrics` en los dos hosts de la API; `/api/docs` en producción) | Protección en el borde |
| Rate limiting (`limite-auth`) | **50 peticiones cada 10 s por IP** en `/api/v1/auth/login`, `/registro` y `/password` | Frena la fuerza bruta. Reemplaza el "100/min en `/auth/*`" del diseño inicial (research R-12) |
| Cache Rules | `cache-publico-api` (catálogo y documentos legales `GET` sin `Authorization`) y `sin-cache-api` (todo lo demás de la API) | Caché de borde controlado (§7) |
| Compresión | Brotli | Menor tamaño de respuesta |
| R2 | Bucket privado para respaldos cifrados (diseño, fase 8) | Copias fuera de Railway |

---

## 9. Pipeline de CI/CD (vista de diseño, criterio 12)

```mermaid
flowchart LR
    dev[Push / Pull Request] --> lint[Lint + type-check]
    lint --> unit[Pruebas unitarias<br/>Jest backend + cobertura<br/>Vitest frontend]
    unit --> integ[Pruebas de integración<br/>Supertest + PostgreSQL y Redis<br/>como servicios de GitHub Actions]
    integ --> build[Build frontend y<br/>imagen Docker backend]
    build --> e2e[Pruebas E2E<br/>Playwright]
    e2e --> gate{¿Rama main?}
    gate -- No --> pr[Resultado en el PR]
    gate -- Sí --> stg[Deploy a staging<br/>Railway + Workers]
    stg --> k6[Smoke test k6]
    k6 --> prod[Deploy a producción<br/>+ migraciones Prisma]
```

El detalle de los workflows se definirá en la funcionalidad de infraestructura, durante la fase de desarrollo.

---

## 10. Atributos de calidad y tácticas

| Atributo (RNF) | Escenario | Tácticas principales |
|---|---|---|
| Rendimiento (RNF-01, RNF-11) | 500 usuarios consultan el catálogo y resuelven el test; p95 < 500 ms (registro, inicio de sesión y cambio de contraseña: p95 < 1 s por el costo de bcrypt) | Caché de borde y Redis, índices, paginación, code splitting |
| Escalabilidad (RNF-02, RNF-03) | Pico en temporada de admisión | Réplicas sin estado, worker separado, CDN |
| Disponibilidad (RNF-04) | Falla una réplica de la API | Health checks, varias réplicas, apagado ordenado |
| Seguridad (RNF-06, RNF-07) | Intento de fuerza bruta en el login | WAF y rate limiting en Cloudflare y en Redis, bcrypt, JWT de vida corta |
| Privacidad (RNF-08) | El orientador consulta reportes | Solo agregados (mínimo 5 registros por grupo), sin datos personales |
| Mantenibilidad (RNF-12) | Agregar un tipo de recurso nuevo | Módulos desacoplados, pruebas automáticas, SDD |
| Extensibilidad (RNF-16) | Incorporar otra universidad | Modelo multi-tenant (`universidad_id`), catálogos configurables |
| Observabilidad (RNF-14) | Error en producción | Logs JSON con `requestId`, Sentry, `/health` |

---

## 11. Registro de decisiones de arquitectura (ADR)

| ADR | Decisión | Alternativas consideradas | Motivo principal |
|---|---|---|---|
| ADR-001 | Monolito modular en NestJS | Microservicios; monolito sin módulos | Equilibrio entre separación de dominios y costo operativo |
| ADR-002 | SPA React + Vite en Cloudflare Workers (archivos estáticos); inicialmente Pages, cambiado en F02 (research R-20) | Next.js con SSR; servir el frontend desde la API | Frontend 100 % estático en el borde; escala sin servidores |
| ADR-003 | PostgreSQL + Prisma | MySQL; MongoDB | Integridad relacional, JSONB para respuestas flexibles, migraciones tipadas |
| ADR-004 | Redis para caché, colas y rate limiting | Caché en memoria; RabbitMQ | Una sola pieza de infraestructura para tres necesidades; compartido entre réplicas |
| ADR-005 | JWT (access de 15 min + refresh rotativo) | Sesiones en el servidor | Permite una API sin estado y escalado horizontal |
| ADR-006 | Cloudflare como DNS, CDN, WAF y SSL | DNS del registrador; CDN de otro proveedor | Caché de borde, HTTPS y seguridad integrados en un único panel |
| ADR-007 | Railway para la API, la BD y Redis | Render; VPS propio; Kubernetes | Despliegue por Docker, réplicas y servicios administrados con poca operación |
| ADR-008 | Motor de recomendaciones con reglas ponderadas + similitud de perfil | Modelo de machine learning entrenado | Explicabilidad obligatoria, sin datos históricos para entrenar al inicio |
| ADR-009 | Multi-tenant por columna (`universidad_id`) | Una base de datos o un esquema por universidad | Simplicidad y menor costo; suficiente para el volumen esperado |
| ADR-010 | Test RIASEC (F05b) antes que la exploración guiada (F04); ítems como constante versionada en el código y un único resultado por usuario | Mantener F04 como primer flujo; cuestionario en tablas con historial | Valor de orientación autocontenido en dos días, sin depender del catálogo completo; menos datos de menores guardados |
