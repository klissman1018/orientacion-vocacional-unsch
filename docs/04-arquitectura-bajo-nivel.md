# 04 · Arquitectura de Bajo Nivel

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Versión:** 1.1 · **Fecha:** 27/11/2026
**Criterios del docente que cubre:** 2 (Análisis y diseño del sistema) y 3 (Arquitectura de bajo nivel)
**Documentos relacionados:** `docs/02-arquitectura-alto-nivel.md` (contenedores y módulos) · `docs/03-modelo-datos.md` (tablas)

Este documento baja un nivel respecto de la arquitectura de alto nivel: describe **cómo está construido por dentro** cada contenedor (C4 nivel 3: componentes), las clases principales, los flujos críticos paso a paso y el contrato de la API.

---

## 1. Estructura del monorepo

```text
orientacion-vocacional-unsch/
├── .specify/                 # Spec Kit: constitución, plantillas y scripts
├── .claude/                  # Skills de Spec Kit para Claude Code
├── .github/workflows/        # CI/CD (GitHub Actions)
├── docs/                     # Análisis, arquitectura, modelo de datos, informe
├── specs/                    # Especificaciones SDD por funcionalidad (F01…F12)
├── backend/                  # API + worker (NestJS)
│   ├── prisma/               # schema.prisma, migraciones y seed
│   ├── src/
│   │   ├── main.ts           # Arranque de la API
│   │   ├── worker.ts         # Arranque del worker de colas
│   │   ├── app.module.ts
│   │   ├── shared/           # Transversal: config, logger, caché, guards, errores
│   │   └── modules/
│   │       ├── auth/
│   │       ├── catalogo/
│   │       ├── evaluacion/
│   │       ├── recomendaciones/
│   │       ├── seguimiento/
│   │       ├── acompanamiento/
│   │       ├── biblioteca/
│   │       ├── comunidad/
│   │       ├── notificaciones/
│   │       └── administracion/
│   ├── test/                 # Pruebas de integración (Supertest)
│   └── Dockerfile
├── frontend/                 # SPA (React + Vite)
│   ├── src/
│   │   ├── app/              # Router, providers, layouts por rol
│   │   ├── features/         # Una carpeta por funcionalidad (espejo de los módulos)
│   │   ├── shared/           # UI base, design tokens, cliente HTTP, hooks
│   │   └── main.tsx
│   └── e2e/                  # Pruebas E2E (Playwright)
├── tests/k6/                 # Escenarios de carga
├── docker-compose.yml        # PostgreSQL + Redis para desarrollo local
└── DESIGN.md                 # Sistema de diseño (identidad visual)
```

---

## 2. Estructura interna de un módulo del backend

Cada módulo sigue la misma organización en capas. La lógica de negocio del **dominio** no depende de NestJS ni de Prisma, por eso se prueba con pruebas unitarias rápidas, sin base de datos.

```text
modules/recomendaciones/
├── recomendaciones.module.ts        # Declaración del módulo (inyección de dependencias)
├── api/                             # Capa de presentación
│   ├── recomendaciones.controller.ts
│   └── dto/                         # Entrada y salida validadas (class-validator)
├── application/                     # Casos de uso: orquestan dominio, repositorios y caché
│   └── generar-recomendacion.service.ts
├── domain/                          # Reglas de negocio puras (sin framework)
│   ├── motor-afinidad.ts
│   ├── estrategias/
│   └── explicador.ts
├── infrastructure/                  # Acceso a datos y servicios externos
│   └── recomendaciones.repository.ts
└── index.ts                         # API pública del módulo (lo único que otros módulos pueden importar)
```

| Capa | Responsabilidad | Puede depender de | Tipo de prueba |
|---|---|---|---|
| `api` | HTTP, validación de DTOs, códigos de estado, cabeceras de caché | `application` | Integración (Supertest) |
| `application` | Casos de uso, transacciones, caché, encolado de trabajos | `domain`, `infrastructure`, `index.ts` de otros módulos | Unitaria con *mocks* + integración |
| `domain` | Cálculos y reglas de negocio | Nada externo | **Unitaria pura** |
| `infrastructure` | Consultas Prisma, R2, correo | Prisma, SDKs | Integración con BD de prueba |

---

## 3. C4 — Nivel 3: Componentes de la API

### 3.1 Cadena de procesamiento de una petición

```mermaid
flowchart LR
    req([Petición HTTPS<br/>desde Cloudflare]) --> mw1[RequestId<br/>middleware]
    mw1 --> mw2[Helmet + CORS]
    mw2 --> g1[ThrottlerGuard<br/>límite en Redis]
    g1 --> g2[JwtAuthGuard<br/>valida el access token]
    g2 --> g3[RolesGuard<br/>@Roles]
    g3 --> g4[TenantInterceptor<br/>fija universidad_id]
    g4 --> p1[ValidationPipe<br/>DTO + class-validator]
    p1 --> ctl[Controller]
    ctl --> svc[Servicio de<br/>aplicación]
    svc --> dom[Dominio]
    svc --> repo[Repositorio<br/>Prisma]
    svc --> cache[CacheService<br/>Redis]
    svc --> queue[QueueProducer<br/>BullMQ]
    ctl --> int[CacheHeaders +<br/>Logging interceptors]
    int --> res([Respuesta JSON])
    ctl -. excepción .-> filt[GlobalExceptionFilter<br/>Problem Details]
    filt --> res
```

### 3.2 Componentes del módulo Motor de Recomendaciones

```mermaid
flowchart TB
    subgraph modrec["Módulo Recomendaciones"]
        ctl["RecomendacionesController<br/><i>GET /recomendaciones/actual<br/>POST /recomendaciones</i>"]
        svc["GenerarRecomendacionService<br/><i>Caso de uso</i>"]
        motor["MotorAfinidad<br/><i>Dominio</i>"]
        expl["Explicador<br/><i>Dominio</i>"]
        repo["RecomendacionesRepository"]
    end

    eval["EvaluacionFacade<br/><i>módulo Evaluación</i>"]
    cat["CatalogoFacade<br/><i>módulo Catálogo</i>"]
    seg["SeguimientoFacade<br/><i>módulo Seguimiento</i>"]
    reglas["ReglasPonderacionRepository<br/><i>módulo Administración</i>"]
    cache[("Redis")]
    db[("PostgreSQL")]

    ctl --> svc
    svc --> cache
    svc --> eval
    svc --> cat
    svc --> seg
    svc --> reglas
    svc --> motor
    motor --> expl
    svc --> repo --> db
```

> Los módulos se comunican a través de **fachadas** (`*Facade`) exportadas en su `index.ts`; nunca se consultan las tablas de otro módulo directamente (principio I de la constitución).

---

## 4. Diseño del motor de recomendaciones

### 4.1 Algoritmo

La afinidad de un usuario *u* con una carrera *c* es una **suma ponderada de puntajes parciales**, cada uno normalizado entre 0 y 1:

```
afinidad(u, c) = 100 × Σ  wₖ · sₖ(u, c)        con  Σ wₖ = 1
```

| Factor *k* | Puntaje parcial sₖ | Cálculo | Peso inicial wₖ |
|---|---|---|---|
| Pasiones *(exploración)* | `s_pas` | Coincidencia ponderada entre las pasiones que eligió (o escribió) el usuario y las pasiones asociadas a la carrera (`carrera_pasiones`) | 0,30 |
| Actividades *(exploración)* | `s_act` | Proporción ponderada de actividades de la carrera que el usuario votó con "sí" | 0,35 |
| Intereses RIASEC *(test)* | `s_int` | **Similitud coseno** entre el vector de 6 dimensiones del usuario (puntajes del test) y el perfil RIASEC de la carrera | 0,20 |
| Habilidades | `s_hab` | Coincidencia ponderada: Σ(nivel del usuario ÷ 5 × peso de la habilidad en la carrera) ÷ Σ pesos | 0,10 |
| Preferencias | `s_pref` | Proporción de preferencias declaradas que la carrera cumple (área académica, modalidad, etc.) | 0,05 |
| Historial *(F09)* | `s_hist` | Señal por carreras vistas o guardadas, con decaimiento temporal | 0,00 (se activa en F09) |

Los pesos se leen de la **regla de ponderación activa** (`reglas_ponderacion`), configurable por el administrador sin tocar el código.

**Factores sin datos (renormalización):** si el usuario aún no tiene datos de un factor (por ejemplo, no hizo el test RIASEC), su peso se reparte entre los demás en proporción: `w'ₖ = wₖ ÷ Σ w disponibles`. Así la compatibilidad siempre está entre 0 y 100 y crece en precisión a medida que el usuario aporta más información.

**Votos de la exploración guiada (RN-10, RN-11):** una carrera marcada como "No es para mí" sale del ranking; una marcada como "Me interesa" pasa a la etapa de actividades. Cada voto recalcula la compatibilidad de esa carrera en el momento, lo que alimenta el medidor que ve el usuario.

**Similitud coseno (intereses):**

```
           Σᵢ uᵢ · cᵢ
s_int = ─────────────────     para i ∈ {R, I, A, S, E, C}
         ‖u‖ · ‖c‖
```

**Explicación (RN-03):** el `Explicador` toma las contribuciones `wₖ · sₖ`, las ordena y genera los **3 factores principales** en lenguaje natural. Por ejemplo:

> *"Tu interés Investigador (I) coincide con el perfil de la carrera" · "Tienes un nivel alto en Razonamiento lógico, habilidad clave de esta carrera" · "Prefieres carreras del área de Ingenierías".*

### 4.2 Diagrama de clases del motor

```mermaid
classDiagram
    direction LR

    class GenerarRecomendacionService {
        -cache: CacheService
        -motor: MotorAfinidad
        -repo: RecomendacionesRepository
        +ejecutar(usuarioId, evaluacionId) RecomendacionDto
        -claveCache(usuarioId, evaluacionId, versionRegla) string
    }

    class MotorAfinidad {
        -estrategias: EstrategiaAfinidad[]
        -explicador: Explicador
        +calcular(perfil: PerfilUsuario, carreras: PerfilCarrera[], regla: ReglaPonderacion) ResultadoAfinidad[]
    }

    class EstrategiaAfinidad {
        <<interface>>
        +factor: FactorAfinidad
        +puntuar(perfil: PerfilUsuario, carrera: PerfilCarrera) PuntajeParcial
    }

    class EstrategiaIntereses {
        +puntuar(perfil, carrera) PuntajeParcial
        -similitudCoseno(a: number[], b: number[]) number
    }
    class EstrategiaHabilidades {
        +puntuar(perfil, carrera) PuntajeParcial
    }
    class EstrategiaPreferencias {
        +puntuar(perfil, carrera) PuntajeParcial
    }
    class EstrategiaPasiones {
        +puntuar(perfil, carrera) PuntajeParcial
    }
    class EstrategiaActividades {
        +puntuar(perfil, carrera) PuntajeParcial
    }
    class EstrategiaHistorial {
        +puntuar(perfil, carrera) PuntajeParcial
    }

    class Explicador {
        +explicar(parciales: PuntajeParcial[], regla: ReglaPonderacion) Factor[]
    }

    class ReglaPonderacion {
        +id: string
        +version: number
        +pesos: Map~FactorAfinidad, number~
        +validar() void
    }

    class PerfilUsuario {
        +vectorRiasec: number[6]
        +habilidades: Map~string, number~
        +preferencias: Preferencias
        +historial: SenalHistorial[]
        +pasiones: string[]
        +votosActividades: Map~string, boolean~
    }

    class PerfilCarrera {
        +carreraId: string
        +vectorRiasec: number[6]
        +habilidades: Map~string, number~
        +atributos: AtributosCarrera
        +pasiones: Map~string, number~
        +actividades: Actividad[]
    }

    class PuntajeParcial {
        +factor: FactorAfinidad
        +valor: number
        +detalle: string
    }

    class ResultadoAfinidad {
        +carreraId: string
        +afinidad: number
        +factores: Factor[]
    }

    class RecomendacionesRepository {
        +guardar(resultado) Recomendacion
        +ultimaDelUsuario(usuarioId) Recomendacion
    }

    class CacheService {
        +obtenerOCalcular~T~(clave, ttl, fn) T
        +invalidarPorPrefijo(prefijo) void
    }

    GenerarRecomendacionService --> MotorAfinidad
    GenerarRecomendacionService --> RecomendacionesRepository
    GenerarRecomendacionService --> CacheService
    MotorAfinidad o-- EstrategiaAfinidad
    MotorAfinidad --> Explicador
    MotorAfinidad ..> ReglaPonderacion
    MotorAfinidad ..> ResultadoAfinidad
    EstrategiaAfinidad <|.. EstrategiaIntereses
    EstrategiaAfinidad <|.. EstrategiaHabilidades
    EstrategiaAfinidad <|.. EstrategiaPreferencias
    EstrategiaAfinidad <|.. EstrategiaHistorial
    EstrategiaAfinidad <|.. EstrategiaPasiones
    EstrategiaAfinidad <|.. EstrategiaActividades
    EstrategiaAfinidad ..> PerfilUsuario
    EstrategiaAfinidad ..> PerfilCarrera
    EstrategiaAfinidad ..> PuntajeParcial
```

**Patrón Strategy:** agregar un nuevo factor (por ejemplo, empleabilidad regional) es crear una clase que implemente `EstrategiaAfinidad` y asignarle un peso en la regla; el motor no cambia (principio abierto/cerrado).

### 4.3 Diagrama de clases del módulo Evaluación

```mermaid
classDiagram
    direction LR

    class EvaluacionController {
        +iniciar(dto) EvaluacionDto
        +responder(id, dto) void
        +completar(id) ResultadoDto
        +historial(cursor) Pagina~EvaluacionDto~
    }

    class EvaluacionService {
        +iniciar(usuarioId) Evaluacion
        +guardarRespuesta(evaluacionId, preguntaId, valor) void
        +completar(evaluacionId) Evaluacion
    }

    class CalculadorPuntajes {
        +calcular(respuestas: Respuesta[], preguntas: Pregunta[]) PuntajesRiasec
        -normalizar(suma, maximo) number
    }

    class Evaluacion {
        +id: string
        +estado: EstadoEvaluacion
        +puntajes: PuntajesRiasec
        +completar(puntajes) void
        +estaCompleta(preguntasObligatorias) boolean
    }

    class Cuestionario {
        +id: string
        +version: number
        +preguntas: Pregunta[]
        +preguntasObligatorias() Pregunta[]
    }

    class Pregunta {
        +id: string
        +dimension: DimensionRiasec
        +tipo: TipoPregunta
        +obligatoria: boolean
    }

    class Respuesta {
        +preguntaId: string
        +valor: number
    }

    class EvaluacionRepository {
        +upsertRespuesta(evaluacionId, respuesta) void
        +completarEnTransaccion(evaluacion) void
    }

    class EventBus {
        +publicar(evento: EvaluacionCompletada) void
    }

    EvaluacionController --> EvaluacionService
    EvaluacionService --> CalculadorPuntajes
    EvaluacionService --> EvaluacionRepository
    EvaluacionService --> EventBus
    Evaluacion "1" --> "*" Respuesta
    Cuestionario "1" *-- "*" Pregunta
    Evaluacion --> Cuestionario
```

> Al completar una evaluación se publica el evento `EvaluacionCompletada`; el módulo Recomendaciones lo escucha y genera la recomendación. Así Evaluación no depende de Recomendaciones (bajo acoplamiento).

---

## 5. Diagramas de secuencia de los flujos críticos

### 5.1 Inicio de sesión y renovación del token

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant SPA as SPA React
    participant CF as Cloudflare
    participant API as API NestJS
    participant DB as PostgreSQL
    participant R as Redis

    U->>SPA: Ingresa correo y contraseña
    SPA->>CF: POST /api/v1/auth/login
    CF->>CF: WAF y rate limiting por IP
    CF->>API: Reenvía la petición
    API->>R: ThrottlerGuard: incrementa el contador
    API->>DB: Buscar usuario por email
    DB-->>API: Usuario + password_hash
    API->>API: bcrypt.compare()
    alt Credenciales válidas
        API->>DB: Guardar hash del refresh token
        API-->>SPA: 200 { accessToken (15 min) } + cookie httpOnly refresh (7 días)
        SPA->>SPA: Guarda el access token en memoria
    else Credenciales inválidas
        API-->>SPA: 401 Problem Details (mensaje genérico)
    end

    Note over SPA,API: 15 minutos después…
    SPA->>API: GET /api/v1/... (access token expirado)
    API-->>SPA: 401 token_expired
    SPA->>API: POST /api/v1/auth/refresh (cookie)
    API->>DB: Validar el hash, revocar el anterior y emitir uno nuevo (rotación)
    API-->>SPA: 200 nuevo access token + nueva cookie
    SPA->>API: Reintenta la petición original
```

### 5.2 Resolver el test vocacional (autoguardado y cierre)

```mermaid
sequenceDiagram
    autonumber
    actor P as Postulante
    participant SPA as SPA React
    participant API as API NestJS
    participant R as Redis
    participant DB as PostgreSQL
    participant EB as EventBus

    P->>SPA: Inicia el test
    SPA->>API: POST /api/v1/evaluaciones
    API->>R: GET test vigente (caché)
    alt HIT
        R-->>API: Preguntas
    else MISS
        API->>DB: Cuestionario publicado + preguntas
        API->>R: SET con TTL de 1 h
    end
    API->>DB: INSERT evaluacion (en_progreso)
    API-->>SPA: 201 evaluación + preguntas

    loop Cada respuesta
        P->>SPA: Elige una opción
        SPA->>API: PUT /evaluaciones/{id}/respuestas/{preguntaId}
        API->>DB: UPSERT respuesta (idempotente)
        API-->>SPA: 204
    end

    P->>SPA: Finalizar
    SPA->>API: POST /evaluaciones/{id}/completar
    API->>DB: BEGIN
    API->>DB: Verificar respuestas obligatorias
    API->>API: CalculadorPuntajes (RIASEC)
    API->>DB: UPDATE estado = completada, puntajes
    API->>DB: COMMIT
    API->>EB: publicar(EvaluacionCompletada)
    API-->>SPA: 200 puntajes por dimensión
```

### 5.3 Obtener recomendaciones (caché *cache-aside*)

```mermaid
sequenceDiagram
    autonumber
    actor P as Postulante
    participant SPA as SPA React
    participant API as API NestJS
    participant R as Redis
    participant DB as PostgreSQL
    participant M as MotorAfinidad

    P->>SPA: Ver mis carreras recomendadas
    SPA->>API: GET /api/v1/recomendaciones/actual
    API->>DB: Regla de ponderación activa (versión)
    API->>R: GET u:{uid}:rec:{evalId}:r{version}
    alt HIT (ya calculada)
        R-->>API: Resultado
    else MISS
        API->>DB: Puntajes, habilidades y preferencias del usuario
        API->>DB: Perfiles de las carreras (réplica de lectura)
        API->>M: calcular(perfil, carreras, regla)
        M->>M: Estrategias → suma ponderada → top 10
        M->>M: Explicador → 3 factores por carrera
        M-->>API: Resultados
        API->>DB: INSERT recomendacion + items
        API->>R: SET con TTL de 24 h
    end
    API-->>SPA: 200 Cache-Control private, no-store
    SPA-->>P: Top de carreras con % de afinidad, factores y aviso orientativo
```

### 5.4 Consultar el catálogo público (caché en Cloudflare)

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitante
    participant CF as Cloudflare (edge)
    participant API as API NestJS
    participant R as Redis
    participant DBR as PostgreSQL (réplica)

    U->>CF: GET api.dominio/api/v1/carreras?area=ingenierias
    alt cf-cache-status HIT
        CF-->>U: 200 desde el borde (sin tocar Railway)
    else MISS o EXPIRED
        CF->>API: Reenvía la petición
        API->>R: GET catalogo:{universidad}:{filtros}
        alt HIT en Redis
            R-->>API: Lista
        else MISS en Redis
            API->>DBR: SELECT paginado por cursor
            API->>R: SET con TTL de 5 min
        end
        API-->>CF: 200 Cache-Control public, s-maxage=300, stale-while-revalidate=60
        CF->>CF: Guarda en el borde
        CF-->>U: 200
    end

    Note over API,CF: Al editar una carrera, Administración invalida Redis y purga la URL en Cloudflare (API de purga)
```

### 5.5 Aprobar una oferta de mentoría y notificar (procesamiento asíncrono)

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant API as API NestJS
    participant DB as PostgreSQL
    participant Q as Redis (BullMQ)
    participant W as Worker
    participant MAIL as Proveedor SMTP
    actor M as Mentor

    A->>API: PATCH /admin/ofertas/{id} { estado: aprobada }
    API->>DB: BEGIN
    API->>DB: UPDATE ofertas_apoyo (aprobada)
    API->>DB: UPDATE usuarios SET es_mentor = true
    API->>DB: INSERT auditoria
    API->>DB: COMMIT
    API->>Q: add("notificar-oferta-aprobada", {ofertaId})
    API-->>A: 200 (responde sin esperar el correo)

    Q->>W: Entrega el trabajo
    W->>DB: INSERT notificacion
    W->>MAIL: Enviar correo
    alt Envío correcto
        MAIL-->>W: 250 OK
    else Error temporal
        W->>Q: Reintento con backoff exponencial (máx. 5)
    end
    M->>M: Ve la notificación en la app y en su correo
```

---

## 6. Diagramas de estados

### 6.1 Evaluación vocacional

```mermaid
stateDiagram-v2
    [*] --> EnProgreso: iniciar()
    EnProgreso --> EnProgreso: guardarRespuesta()
    EnProgreso --> Completada: completar() [obligatorias respondidas]
    EnProgreso --> EnProgreso: completar() [faltan respuestas] / error 422
    Completada --> [*]
    note right of Completada
        Inmutable: una nueva evaluación
        crea un nuevo registro (historial)
    end note
```

### 6.2 Oferta de apoyo y publicación de la comunidad

```mermaid
stateDiagram-v2
    [*] --> Pendiente: registrar()
    Pendiente --> Aprobada: aprobar() [administrador]
    Pendiente --> Rechazada: rechazar(motivo) [administrador]
    Rechazada --> Pendiente: corregir y reenviar()
    Aprobada --> [*]
```

---

## 7. Contrato principal de la API (`/api/v1`)

| Método | Ruta | Rol | Caché | Requerimiento |
|---|---|---|---|---|
| POST | `/auth/registro` | Público | — | RF-01, RF-03 |
| POST | `/auth/login` · `/auth/refresh` · `/auth/logout` | Público / autenticado | — | RF-01 |
| GET · PATCH | `/perfil` | Autenticado | `private, no-store` | RF-02, RF-18 |
| GET | `/carreras` · `/carreras/{slug}` | Público | Cloudflare 5 min + Redis | RF-08 |
| GET | `/carreras/comparar?a={slug}&b={slug}` | Público | Cloudflare 5 min | RF-09 |
| PUT · DELETE | `/carreras/{id}/guardada` | Postulante, Estudiante | — | RF-10 |
| POST | `/evaluaciones` | Postulante, Estudiante | — | RF-04 |
| PUT | `/evaluaciones/{id}/respuestas/{preguntaId}` | Dueño | — | RF-04 |
| POST | `/evaluaciones/{id}/completar` | Dueño | — | RF-04, RF-05 |
| GET | `/evaluaciones` (historial, cursor) | Dueño | `private` | RF-05 |
| GET | `/recomendaciones/actual` | Dueño | Redis 24 h | RF-06, RF-07 |
| POST | `/planes-desarrollo` · GET `/planes-desarrollo/actual` | Estudiante | Redis | RF-11, RF-12 |
| GET | `/recursos` · `/referentes` | Público | Cloudflare 10 min | RF-13, RF-15 |
| PUT | `/recursos/{id}/progreso` | Autenticado | — | RF-14 |
| GET · POST | `/publicaciones` | Público / autenticado | Cloudflare 1 min (GET) | RF-16 |
| POST | `/ofertas-apoyo` | Estudiante, Orientador | — | RF-17 |
| GET | `/notificaciones` · PATCH `/notificaciones/{id}/leida` | Autenticado | — | RF-20 |
| GET | `/reportes/*` | Orientador | Redis 15 min | RF-21 |
| CRUD | `/admin/*` (carreras, preguntas, reglas, recursos, referentes, ofertas, usuarios) | Administrador | Purga al editar | RF-22 |
| GET | `/health` | Público (balanceador) | — | RNF-04 |

La especificación completa se genera automáticamente con **OpenAPI/Swagger** en `/api/docs` a partir de los DTOs.

### 7.1 Formato estándar de errores (RFC 9457 · Problem Details)

```json
{
  "type": "https://api.dominio/errores/validacion",
  "title": "Datos de entrada inválidos",
  "status": 422,
  "detail": "Faltan respuestas obligatorias en la evaluación",
  "instance": "/api/v1/evaluaciones/0193.../completar",
  "requestId": "c1f9e2...",
  "errors": [{ "campo": "preguntaId", "mensaje": "Pregunta 12 sin responder" }]
}
```

| Código | Uso |
|---|---|
| 400 / 422 | Validación de entrada o regla de negocio incumplida |
| 401 | No autenticado o token expirado |
| 403 | Autenticado sin el rol necesario |
| 404 | Recurso inexistente o de otra universidad |
| 409 | Conflicto (correo ya registrado, cupos agotados) |
| 429 | Límite de peticiones excedido |
| 500 | Error inesperado (se reporta a Sentry con el `requestId`) |

---

## 8. Arquitectura del frontend

```mermaid
flowchart TB
    subgraph app["app/"]
        router["Router (React Router)<br/>rutas por rol + lazy loading"]
        providers["Providers<br/>QueryClient, Auth, Tema"]
        layouts["Layouts<br/>Público · Postulante · Estudiante<br/>Orientador · Administrador"]
    end
    subgraph features["features/"]
        fauth["auth"]
        fcat["catalogo"]
        feval["evaluacion"]
        frec["recomendaciones"]
        fmas["… (un feature por módulo)"]
    end
    subgraph shared["shared/"]
        ui["ui/ componentes base<br/>(siguen DESIGN.md)"]
        tokens["design tokens<br/>colores, tipografía, espaciado"]
        http["apiClient (fetch)<br/>interceptor de refresh token"]
        hooks["hooks comunes"]
    end

    router --> layouts --> features
    features --> ui
    features --> http
    ui --> tokens
    providers --> http
```

| Decisión | Implementación |
|---|---|
| Organización | Por funcionalidad (`features/`), espejo de los módulos del backend |
| Estado del servidor | TanStack Query: caché, reintentos e invalidación tras mutaciones |
| Estado de sesión | Access token en memoria (no en `localStorage`) + cookie httpOnly para el refresh |
| Protección de rutas | `<RutaProtegida roles={[...]}>` según el rol del usuario |
| Formularios | React Hook Form + Zod (las mismas reglas que los DTOs del backend) |
| Carga diferida | `React.lazy` por ruta y por panel de rol |
| Estilos | Design tokens definidos en `DESIGN.md` (paso 2.4), sin estética genérica |
| Accesibilidad | HTML semántico, foco visible, contraste AA y textos alternativos |

---

## 9. Patrones de diseño aplicados

| Patrón | Dónde | Beneficio |
|---|---|---|
| **Arquitectura en capas** | Cada módulo: api → application → domain → infrastructure | Separación de responsabilidades y facilidad de prueba |
| **Strategy** | Factores del motor de recomendaciones | Agregar factores sin modificar el motor |
| **Repository** | Acceso a datos con Prisma | Dominio independiente de la base de datos |
| **Facade** | `index.ts` y `*Facade` de cada módulo | Comunicación controlada entre módulos |
| **Inyección de dependencias** | Contenedor de NestJS | Bajo acoplamiento; *mocks* en las pruebas |
| **DTO** | Entrada y salida de la API | Validación y contrato explícito |
| **Cache-aside** | `CacheService.obtenerOCalcular()` | Menor carga en la BD |
| **Productor-consumidor** | API → BullMQ → Worker | Tareas lentas fuera de la petición |
| **Observer / eventos de dominio** | `EvaluacionCompletada` | Módulos desacoplados |
| **Chain of Responsibility** | Middlewares, guards, pipes e interceptores | Preocupaciones transversales ordenadas |

---

## 10. Estrategia de pruebas por capa

```mermaid
flowchart TB
    e2e["E2E · Playwright<br/>flujos críticos completos<br/>(pocas, lentas)"]
    integ["Integración · Supertest + PostgreSQL y Redis reales<br/>endpoints, repositorios, colas"]
    unit["Unitarias · Jest (backend) y Vitest (frontend)<br/>dominio: motor, calculador de puntajes, explicador, reglas<br/>(muchas, rápidas)"]
    k6["Carga · k6<br/>p95 < 500 ms con 500 usuarios<br/>(< 1 s en registro, login y cambio de contraseña)"]
    e2e --- integ --- unit
    k6 -.- integ
```

| Nivel | Ejemplos concretos | Criterio |
|---|---|---|
| Unitarias | Backend con Jest: similitud coseno, pesos que suman 1, top 3 factores, puntajes RIASEC, validación de la regla. Frontend con Vitest: esquemas de formularios y cliente HTTP | 5 |
| Integración | `POST /auth/login` correcto e incorrecto, `UPSERT` de respuestas, *cache-aside* con Redis, aprobación transaccional | 5 |
| E2E | Registro → test → recomendaciones → comparar carreras | 6 |
| Carga | Catálogo con y sin caché, resolución del test, recomendaciones en pico; umbral p95 < 500 ms, salvo registro, inicio de sesión y cambio de contraseña (p95 < 1 s) | 13 |

El detalle de cada prueba se definirá en el `tasks.md` de cada funcionalidad durante el ciclo SDD.
