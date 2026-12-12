# Arquitectura de alto y bajo nivel (criterio 3)

Resumen para la revisión. El diseño completo está en [docs/02-arquitectura-alto-nivel.md](../02-arquitectura-alto-nivel.md) (C4, despliegue, escalabilidad, caché, DNS y ADR) y en [docs/04-arquitectura-bajo-nivel.md](../04-arquitectura-bajo-nivel.md). Los diagramas de bajo nivel de esta página salen del código de `backend/src` al 2026-12-12.

## 1. Alto nivel: lo desplegado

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

- **Estilo:** monolito modular. Una sola API con módulos de negocio aislados, más un worker con la misma imagen y otro punto de entrada (`node dist/worker.js`).
- **Por qué** ([ADR en docs/02 §11](../02-arquitectura-alto-nivel.md)):
  - el equipo es pequeño, así que conviene un solo despliegue;
  - la API escala horizontalmente porque no guarda estado: las sesiones revocadas, los límites y la caché viven en Redis;
  - el frontend es estático y lo sirve la CDN.

## 2. Bajo nivel: módulos de NestJS y sus dependencias

```mermaid
flowchart TB
    subgraph app["AppModule (API · src/app.module.ts)"]
        direction TB
        subgraph negocio["Módulos de negocio (src/modules)"]
            ADM["AdministracionModule<br/>gestión de usuarios"]
            AUTH["AuthModule<br/>registro, sesión, perfil,<br/>consentimientos, cuenta"]
            CAT["CatalogoModule<br/>universidad y carreras"]
        end
        subgraph shared["Infraestructura compartida (src/shared)"]
            CFG["ConfigModule<br/>(validación de variables)"]
            LOG["LoggerModule<br/>(pino, requestId)"]
            PRS["PrismaModule"]
            RDS["RedisModule"]
            CCH["CacheModule<br/>(cache-aside)"]
            AUTN["AutenticacionModule<br/>(JWT, revocación)"]
            COL["ColasModule<br/>(BullMQ)"]
            THR["ThrottlerModule<br/>(límites en Redis)"]
            SAL["SaludModule<br/>(/health)"]
            MET["MetricasModule<br/>(/metrics)"]
        end
    end

    ADM -->|"importa"| AUTH
    AUTH -->|"importa"| CAT
    AUTH -->|"importa"| COL
    AUTH -.->|"usa"| PRS & RDS & CCH & AUTN
    CAT -.->|"usa"| PRS & CCH
    CCH --> RDS
    THR --> RDS
    COL --> RDS

    subgraph worker["WorkerModule (worker · src/worker.module.ts)"]
        ANON["AnonimizacionModule<br/>(procesador de cuentas vencidas)"]
        WCFG["Config · Logger · Prisma · Redis · Colas"]
    end
    ANON --> WCFG
```

**Reglas de dependencia** ([constitución](../../.specify/memory/constitution.md) y docs/04):
- Cada módulo de negocio tiene capas `api/` (controladores y DTO), `application/` (servicios de caso de uso), `domain/` (reglas puras, sin Nest ni Prisma) e `infrastructure/` (repositorios Prisma y almacenes Redis).
- Un módulo solo usa a otro a través de su `index.ts` (una *facade*). Por ejemplo, `AuthModule` usa `CatalogoFacade` y `AdministracionModule` usa la *facade* de `AuthModule`.
- **Guards globales**, en este orden: `ThrottlerGuard` (límites por IP) → `JwtAuthGuard` (omitido en rutas `@Public`) → `EstadoCuentaGuard` (cambio de contraseña o consentimiento pendientes) → `RolesGuard`.
- **Interceptores:** `TenantInterceptor` (universidad de la petición) y `CacheHeadersInterceptor` (pone `Cache-Control` según `@PoliticaCache`; por defecto, `no-store`).
- **Middlewares previos a todo:**
  - `origen-borde`: en producción solo se atiende lo que trae la cabecera secreta de Cloudflare;
  - `ip-cliente`: la IP real sale de `CF-Connecting-IP`.

## 3. Secuencia: inicio de sesión (`POST /api/v1/auth/login`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (SPA)
    participant CF as Cloudflare (borde)
    participant MW as API · middlewares y guards
    participant S as IniciarSesionService
    participant R as Redis
    participant DB as PostgreSQL

    U->>CF: POST /api/v1/auth/login {email, password}
    CF->>CF: limite-auth: ¿> 50 en 10 s desde esta IP? → 429
    CF->>MW: reenvía + X-Origen-Borde (secreto) + CF-Connecting-IP
    MW->>MW: origen-borde (403 sin la cabecera) · IP del cliente
    MW->>R: ThrottlerGuard: cuenta default (100/min) y login (20/min) por IP
    R-->>MW: dentro del límite (si no, 429 demasiadas_peticiones)
    MW->>S: iniciarSesion(datos)
    S->>R: IntentosStore.consultar (MGET contadores y bloqueos del par correo+IP y de la IP)
    alt bloqueado
        S-->>U: 429 cuenta_bloqueada_temporalmente (Retry-After)
    end
    S->>DB: buscarPorEmail(email normalizado)
    S->>S: bcrypt.compare (costo 12, hash ficticio si no existe: mismo tiempo)
    alt credenciales inválidas
        S->>R: registrarFallo (script Lua: contadores, bloqueos y alerta)
        S->>DB: auditoría login_fallido
        S-->>U: 401 credenciales_invalidas (mensaje genérico)
    else credenciales válidas
        S->>R: registrarExito (borra el contador del par)
        S->>DB: ultimo_acceso · auditoría login_exitoso
        S->>DB: crea la familia de refresh tokens (hash del token)
        S->>DB: usuario + perfil y consentimientos aceptados
        S->>R: documentos legales vigentes (caché de 10 min, PostgreSQL si falla)
        S->>S: firma el access token JWT (15 min) con los pendientes
        S-->>U: 200 {accessToken, usuario} + Set-Cookie rt (HttpOnly, Secure, SameSite=Strict)
    end
```

## 4. Secuencia: registro (`POST /api/v1/auth/registro`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (SPA)
    participant CF as Cloudflare (borde)
    participant MW as API · middlewares y guards
    participant S as RegistrarService
    participant R as Redis
    participant DB as PostgreSQL

    U->>CF: POST /api/v1/auth/registro {rol, email, password, anioNacimiento, consentimientos}
    CF->>CF: limite-auth (50 cada 10 s por IP)
    CF->>MW: reenvía + X-Origen-Borde + CF-Connecting-IP
    MW->>R: ThrottlerGuard: default (100/min) y registro (LIMITE_REGISTRO_IP_MIN, 60/min)
    MW->>MW: ValidationPipe (whitelist: rechaza campos de más, sin DNI ni dirección)
    MW->>S: registrar(datos)
    S->>S: rol registrable · política de edad (menor de 14 → rechazo, 14–17 → tutor)
    S->>DB: universidad por defecto (CatalogoFacade)
    S->>R: documentos legales vigentes (caché, PostgreSQL si no está)
    S->>S: ¿aceptó las versiones vigentes? (si no, 409 version_desactualizada)
    S->>DB: buscarPorEmail → 409 si ya existe o está en eliminación
    S->>S: bcrypt.hash (costo 12)
    rect rgb(235, 245, 235)
        note over S,DB: una sola transacción
        S->>DB: INSERT usuario + perfil
        S->>DB: INSERT consentimientos (términos, privacidad y, si aplica, tutor)
        S->>DB: INSERT auditoría registro
    end
    S->>DB: familia de refresh tokens y datos de la sesión
    S-->>U: 201 {accessToken, usuario} + Set-Cookie rt
```

**Detalles en el código:**
- [auth.controller.ts](../../backend/src/modules/auth/api/auth.controller.ts);
- [iniciar-sesion.service.ts](../../backend/src/modules/auth/application/iniciar-sesion.service.ts);
- [registrar.service.ts](../../backend/src/modules/auth/application/registrar.service.ts);
- [sesion.service.ts](../../backend/src/modules/auth/application/sesion.service.ts);
- [intentos.store.ts](../../backend/src/modules/auth/infrastructure/intentos.store.ts);
- [limites.ts](../../backend/src/shared/limites/limites.ts).
