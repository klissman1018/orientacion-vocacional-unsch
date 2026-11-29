# 03 · Modelo de Datos

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Versión:** 1.1 · **Fecha:** 27/11/2026
**Criterios del docente que cubre:** 2 (Análisis y diseño del sistema) y 9 (Escalabilidad de la base de datos)
**Motor:** PostgreSQL 16 · **ORM:** Prisma · **Documentos relacionados:** `docs/01-analisis-requerimientos.md`, `docs/02-arquitectura-alto-nivel.md`

---

## 1. Convenciones

| Convención | Regla | Motivo |
|---|---|---|
| Nombres | Tablas en plural y `snake_case`; columnas en `snake_case` | Consistencia y legibilidad |
| Claves primarias | `id uuid` generado como **UUID v7** (ordenable por tiempo) | IDs no adivinables en la API, sin la fragmentación de índices de UUID v4 |
| Multi-universidad | Toda tabla de catálogo y contenido lleva `universidad_id` (principio II, RN-08) | Incorporar otra universidad es configuración |
| Auditoría | `created_at`, `updated_at` (`timestamptz`) en todas las tablas | Trazabilidad |
| Borrado | Lógico (`deleted_at`) en usuarios y contenido; físico en tablas puente | Recuperación y derecho de supresión (RN-09) |
| Enumeraciones | Tipos `enum` de PostgreSQL definidos en Prisma | Integridad de valores |
| Datos flexibles | `jsonb` solo para estructuras variables (puntajes, factores, pesos) | Flexibilidad sin perder el modelo relacional |
| Dinero, fechas, zona horaria | Fechas en UTC (`timestamptz`); la zona `America/Lima` se aplica en la presentación | Evita errores de zona horaria (lección aprendida en GoalX) |

---

## 2. Vista general por dominios

El modelo tiene **46 tablas** agrupadas según los módulos de la arquitectura. Para que los diagramas sean legibles, se presentan por dominio; las relaciones entre dominios se indican con la tabla de origen.

```mermaid
flowchart LR
    U[Usuarios y perfiles<br/>6 tablas] --> E[Evaluación y motor<br/>9 tablas]
    C[Catálogo<br/>10 tablas] --> E
    C --> B[Biblioteca, acompañamiento<br/>y referentes · 7 tablas]
    U --> B
    U --> M[Comunidad, notificaciones<br/>y auditoría · 6 tablas]
    C --> M
    C --> X[Exploración guiada<br/>8 tablas]
    U --> X
    X --> E
```

> La tabla `universidades` (dominio Catálogo) es la raíz del modelo multi-tenant.

---

## 3. Diagramas entidad-relación

### 3.1 Dominio Catálogo (universidades, carreras y habilidades)

```mermaid
erDiagram
    universidades ||--o{ facultades : tiene
    universidades ||--o{ carreras : ofrece
    facultades ||--o{ carreras : agrupa
    carreras ||--o{ areas_profesionales : "se especializa en"
    carreras ||--o{ cursos_referencia : incluye
    carreras ||--o{ carrera_habilidades : requiere
    habilidades ||--o{ carrera_habilidades : "es requerida por"
    carreras ||--o{ carrera_dimensiones : "tiene perfil"
    universidades ||--o{ habilidades : define
    universidades ||--o{ intereses : define
    universidades ||--o{ contenidos_destacados : publica

    universidades {
        uuid id PK
        text nombre
        text siglas UK
        text slug UK
        bool activa
        timestamptz created_at
    }
    facultades {
        uuid id PK
        uuid universidad_id FK
        text nombre
    }
    carreras {
        uuid id PK
        uuid universidad_id FK
        uuid facultad_id FK
        text nombre
        text slug "UK por universidad"
        enum area_academica "ciencias, letras, biomedicas, ingenierias"
        text descripcion
        text perfil_ingresante
        text perfil_egresado
        text campo_laboral
        int duracion_semestres
        text imagen_key "objeto en R2"
        bool activa
        timestamptz updated_at
    }
    areas_profesionales {
        uuid id PK
        uuid carrera_id FK
        text nombre
        text descripcion
    }
    cursos_referencia {
        uuid id PK
        uuid carrera_id FK
        text nombre
        int ciclo
    }
    habilidades {
        uuid id PK
        uuid universidad_id FK
        text nombre
        enum tipo "tecnica, blanda"
    }
    intereses {
        uuid id PK
        uuid universidad_id FK
        text nombre
        enum dimension "R, I, A, S, E, C"
    }
    carrera_habilidades {
        uuid carrera_id PK, FK
        uuid habilidad_id PK, FK
        decimal peso "0 a 1"
    }
    carrera_dimensiones {
        uuid carrera_id PK, FK
        enum dimension PK "R, I, A, S, E, C"
        decimal peso "0 a 1"
    }
    contenidos_destacados {
        uuid id PK
        uuid universidad_id FK
        enum tipo "universidad_propia, universidad_publica"
        text titulo
        text subtitulo
        text ciudad
        text carrera_emblematica
        text imagen_key "objeto en R2"
        text credito_autor
        text licencia "CC BY, CC BY-SA o propia"
        text url_fuente
        int orden
        bool activo
        timestamptz updated_at
    }
```

> **Contenido destacado (RF-30, RF-31):** `universidad_id` es la universidad (tenant) que publica el contenido. Las filas `universidad_propia` alimentan el panel "Tu universidad" y las `universidad_publica` el carrusel de pantallas grandes (`DESIGN.md` §14); el nombre de cada universidad pública va en `titulo`. `credito_autor`, `licencia` y `url_fuente` son obligatorios para mostrar el crédito visible de cada foto. El número de carreras del panel ("{N} carreras te esperan") **no** se guarda en esta tabla: se calcula como la cantidad de `carreras` activas de la universidad (el `total` de `GET /carreras/opciones`), así que `titulo` y `subtitulo` no deben contener cifras que puedan quedar desactualizadas.
>
> **Modelo RIASEC (Holland):** cada carrera tiene un perfil de 6 dimensiones (Realista, Investigador, Artístico, Social, Emprendedor, Convencional). El motor compara ese perfil con los puntajes del usuario.

### 3.2 Dominio Usuarios y perfiles

> **Actualizado con F01** (autenticación, roles, perfiles y consentimiento). El detalle de cada columna, sus índices y las reglas de transición está en [specs/001-auth-roles-consent/data-model.md](../specs/001-auth-roles-consent/data-model.md). `perfil_intereses` y `perfil_habilidades` llegan con funcionalidades posteriores.

```mermaid
erDiagram
    universidades ||--o{ usuarios : registra
    universidades ||--o{ documentos_legales : publica
    usuarios ||--|| perfiles : tiene
    usuarios ||--o{ perfil_intereses : declara
    usuarios ||--o{ perfil_habilidades : declara
    usuarios ||--o{ consentimientos : otorga
    documentos_legales |o--o{ consentimientos : "version aceptada"
    usuarios ||--o{ refresh_tokens : posee
    intereses ||--o{ perfil_intereses : ""
    habilidades ||--o{ perfil_habilidades : ""
    carreras |o--o{ perfiles : "estudia (si es estudiante)"

    usuarios {
        uuid id PK
        uuid universidad_id FK
        text email UK "normalizado; NULL solo si esta anonimizada"
        text password_hash "bcrypt; NULL solo si esta anonimizada"
        enum rol "postulante, estudiante, orientador, administrador"
        bool es_mentor "true tras aprobar su oferta"
        enum estado "activa, suspendida, pendiente_eliminacion, anonimizada"
        bool debe_cambiar_password "cuentas creadas por un administrador"
        bool email_verificado
        timestamptz eliminacion_solicitada_at
        timestamptz anonimizar_desde "solicitud + GRACIA_ELIMINACION_DIAS"
        timestamptz anonimizada_at
        timestamptz ultimo_acceso
        timestamptz deleted_at "se fija al anonimizar"
        timestamptz created_at
        timestamptz updated_at
    }
    perfiles {
        uuid usuario_id PK, FK
        text nombres
        text apellidos
        smallint anio_nacimiento "minimizacion de datos"
        uuid carrera_id FK "solo estudiantes"
        smallint ciclo
        text colegio_procedencia
        jsonb preferencias "modalidad, sede, notificaciones"
        text avatar_key
        timestamptz updated_at
    }
    perfil_intereses {
        uuid usuario_id PK, FK
        uuid interes_id PK, FK
        smallint nivel "1 a 5"
        timestamptz updated_at
    }
    perfil_habilidades {
        uuid usuario_id PK, FK
        uuid habilidad_id PK, FK
        smallint nivel "1 a 5"
        timestamptz updated_at
    }
    documentos_legales {
        uuid id PK
        uuid universidad_id FK
        enum tipo "terminos, privacidad"
        int version "UK con universidad y tipo"
        text titulo
        text contenido "Markdown"
        timestamptz publicado_at "vigente = mayor version publicada"
        timestamptz created_at
    }
    consentimientos {
        uuid id PK
        uuid universidad_id FK
        uuid usuario_id FK
        enum tipo "terminos, privacidad, tutor"
        uuid documento_id FK "NULL en tutor"
        text version_documento
        timestamptz aceptado_at
        inet ip "NULL tras anonimizar"
        text email_tutor "solo tutor; NULL tras anonimizar"
    }
    refresh_tokens {
        uuid id PK
        uuid usuario_id FK
        uuid familia_id "= sid del access token"
        text token_hash UK "SHA-256"
        timestamptz expira_at
        timestamptz familia_expira_at
        timestamptz revocado_at
        enum revocado_motivo "rotacion, logout, reutilizacion, suspension, eliminacion, cambio_password, cambio_rol"
        uuid reemplazado_por_id
        text user_agent
        timestamptz created_at
    }
```

> **Privacidad (Ley N.° 29733):** se guarda solo el **año** de nacimiento, suficiente para saber si el usuario es menor de edad y exigir el consentimiento del tutor (`consentimientos.tipo = tutor`). No se almacenan DNI, dirección ni teléfono.

**Cambios de F01 respecto del diseño inicial:**

- **Estados de la cuenta:** `activo, suspendido` pasa a `activa, suspendida, pendiente_eliminacion, anonimizada`. La eliminación tiene 7 días de gracia (`GRACIA_ELIMINACION_DIAS`); al vencer, el worker anonimiza la cuenta (research R-11).
- **`email` y `password_hash` admiten `NULL`**, solo en cuentas anonimizadas: el `UNIQUE` normal deja el correo libre para un registro nuevo, porque varios `NULL` no chocan.
- **`documentos_legales`** (nueva): versiones de los términos y de la política de privacidad por universidad; aceptar una versión nueva añade una fila en `consentimientos`, que es de solo inserción.
- **`consentimientos`:** + `universidad_id`, `documento_id` y `email_tutor`. Al anonimizar se borran `ip` y `email_tutor`, y se conservan `tipo`, `version_documento` y `aceptado_at` (FR-032).
- **`refresh_tokens`:** + `familia_id`, `familia_expira_at`, `revocado_motivo`, `reemplazado_por_id` y `created_at` para la rotación con detección de reutilización (research R-03).
- **`auditoria`** (sección 3.5): + `universidad_id`, `ip` y `request_id`; `accion` es un enum (`AccionAuditoria`) y `cambios` nunca guarda contraseñas, correos ni nombres. Al anonimizar a un usuario, sus filas quedan con `ip = NULL`.

### 3.3 Dominio Evaluación vocacional y motor de recomendaciones

```mermaid
erDiagram
    universidades ||--o{ cuestionarios : publica
    cuestionarios ||--o{ preguntas : contiene
    preguntas ||--o{ opciones : ofrece
    usuarios ||--o{ evaluaciones : realiza
    cuestionarios ||--o{ evaluaciones : "se aplica en"
    evaluaciones ||--o{ respuestas : registra
    preguntas ||--o{ respuestas : ""
    opciones |o--o{ respuestas : ""
    universidades ||--o{ reglas_ponderacion : configura
    evaluaciones ||--o{ recomendaciones : genera
    reglas_ponderacion ||--o{ recomendaciones : "se calcula con"
    recomendaciones ||--|{ recomendacion_items : contiene
    carreras ||--o{ recomendacion_items : "es recomendada"
    usuarios ||--o{ carreras_guardadas : guarda
    carreras ||--o{ carreras_guardadas : ""

    cuestionarios {
        uuid id PK
        uuid universidad_id FK
        text nombre
        int version
        enum estado "borrador, publicado, archivado"
        timestamptz publicado_at
    }
    preguntas {
        uuid id PK
        uuid cuestionario_id FK
        text texto
        enum tipo "likert, opcion_unica"
        enum dimension "R, I, A, S, E, C"
        int orden
        bool obligatoria
    }
    opciones {
        uuid id PK
        uuid pregunta_id FK
        text texto
        smallint valor
        int orden
    }
    evaluaciones {
        uuid id PK
        uuid usuario_id FK
        uuid cuestionario_id FK
        enum estado "en_progreso, completada"
        jsonb puntajes "por dimension RIASEC"
        timestamptz iniciada_at
        timestamptz completada_at
    }
    respuestas {
        uuid id PK
        uuid evaluacion_id FK "UK con pregunta_id"
        uuid pregunta_id FK
        uuid opcion_id FK
        smallint valor
        timestamptz respondida_at
    }
    reglas_ponderacion {
        uuid id PK
        uuid universidad_id FK
        int version
        jsonb pesos "intereses, habilidades, preferencias, historial"
        bool activa "una sola activa por universidad"
        uuid creado_por FK
        timestamptz created_at
    }
    recomendaciones {
        uuid id PK
        uuid usuario_id FK
        uuid evaluacion_id FK
        uuid regla_id FK "RN-04"
        timestamptz generada_at
    }
    recomendacion_items {
        uuid id PK
        uuid recomendacion_id FK
        uuid carrera_id FK
        decimal afinidad "0 a 100"
        smallint posicion
        jsonb factores "top 3 factores explicativos"
    }
    carreras_guardadas {
        uuid usuario_id PK, FK
        uuid carrera_id PK, FK
        timestamptz created_at
    }
```

> **Trazabilidad del cálculo (RN-04):** cada recomendación guarda la versión de las reglas con las que se calculó. Si el administrador cambia los pesos, los resultados anteriores siguen siendo explicables.

### 3.4 Dominio Biblioteca, acompañamiento académico y referentes

```mermaid
erDiagram
    universidades ||--o{ recursos : publica
    recursos ||--o{ recurso_carreras : "se asocia a"
    carreras ||--o{ recurso_carreras : ""
    usuarios ||--o{ recursos_usuario : "guarda y avanza"
    recursos ||--o{ recursos_usuario : ""
    universidades ||--o{ referentes : destaca
    referentes }o--o{ areas_profesionales : "referente_areas"
    usuarios ||--o{ planes_desarrollo : recibe
    areas_profesionales ||--o{ planes_desarrollo : orienta
    planes_desarrollo ||--|{ plan_items : contiene
    recursos |o--o{ plan_items : sugiere
    habilidades |o--o{ plan_items : fortalece

    recursos {
        uuid id PK
        uuid universidad_id FK
        enum tipo "libro, curso, material, video, enlace"
        text titulo
        text autor
        text descripcion
        text url "recurso externo"
        text archivo_key "objeto en R2"
        enum nivel "basico, intermedio, avanzado"
        bool publicado
    }
    recurso_carreras {
        uuid recurso_id PK, FK
        uuid carrera_id PK, FK
        uuid area_id FK "opcional"
    }
    recursos_usuario {
        uuid usuario_id PK, FK
        uuid recurso_id PK, FK
        bool favorito
        enum estado "pendiente, en_progreso, completado"
        smallint progreso_pct
        timestamptz updated_at
    }
    referentes {
        uuid id PK
        uuid universidad_id FK
        text nombre
        text sintesis
        text aportes
        text foto_key
        text enlace
    }
    planes_desarrollo {
        uuid id PK
        uuid usuario_id FK
        uuid carrera_id FK
        uuid area_id FK
        enum estado "activo, archivado"
        timestamptz generado_at
    }
    plan_items {
        uuid id PK
        uuid plan_id FK
        enum tipo "habilidad, tema, recurso"
        uuid habilidad_id FK
        uuid recurso_id FK
        text descripcion
        bool completado
        int orden
    }
```

> `referente_areas` es una tabla puente (`referente_id`, `area_id`) para la relación muchos a muchos entre referentes y áreas profesionales.

### 3.5 Dominio Comunidad, notificaciones y auditoría

```mermaid
erDiagram
    usuarios ||--o{ ofertas_apoyo : propone
    usuarios ||--o{ publicaciones : publica
    carreras ||--o{ publicaciones : "se dirige a"
    publicaciones ||--o{ inscripciones : recibe
    usuarios ||--o{ inscripciones : "se inscribe"
    usuarios ||--o{ notificaciones : recibe
    usuarios ||--o{ eventos_interaccion : genera
    usuarios ||--o{ auditoria : "realiza (admin)"

    ofertas_apoyo {
        uuid id PK
        uuid usuario_id FK
        uuid carrera_id FK
        enum tipo "mentoria, grupo_estudio, asesoria"
        text descripcion
        enum estado "pendiente, aprobada, rechazada"
        uuid revisado_por FK
        text motivo_rechazo
        timestamptz revisado_at
    }
    publicaciones {
        uuid id PK
        uuid universidad_id FK
        uuid autor_id FK
        uuid carrera_id FK
        enum tipo "mentoria, grupo_estudio, taller, charla, oportunidad"
        text titulo
        text descripcion
        enum modalidad "presencial, virtual"
        timestamptz fecha_inicio
        int cupos
        enum estado "pendiente, aprobada, rechazada"
        uuid aprobado_por FK
    }
    inscripciones {
        uuid publicacion_id PK, FK
        uuid usuario_id PK, FK
        timestamptz created_at
    }
    notificaciones {
        uuid id PK
        uuid usuario_id FK
        text tipo
        text titulo
        text cuerpo
        text enlace
        timestamptz leida_at
        timestamptz created_at
    }
    eventos_interaccion {
        bigint id PK
        uuid usuario_id FK
        enum tipo "vista_carrera, guardar_carrera, consulta_recurso, inscripcion"
        uuid entidad_id
        timestamptz created_at "particion mensual"
    }
    auditoria {
        bigint id PK
        uuid universidad_id FK
        uuid usuario_id FK "actor; NULL en un login fallido con correo desconocido"
        enum accion "AccionAuditoria (F01)"
        text entidad
        uuid entidad_id "usuario afectado"
        jsonb cambios "sin contrasenas, correos ni nombres"
        inet ip "NULL tras anonimizar al actor"
        text request_id
        timestamptz created_at
    }
```

> `eventos_interaccion` alimenta la personalización por historial (RF-19) y los reportes (RF-21). Es la tabla con mayor volumen de escritura, por eso se particiona por mes (sección 6.5).

### 3.6 Dominio Exploración guiada (pasiones, actividades y votos)

Soporta el flujo principal validado con los prototipos: el usuario elige lo que le apasiona (o lo escribe), vota las carreras parecidas y luego las actividades de cada una, hasta llegar a su carrera compatible.

```mermaid
erDiagram
    universidades ||--o{ pasiones : define
    pasiones ||--o{ pasion_palabras : "se reconoce por"
    pasiones ||--o{ carrera_pasiones : ""
    carreras ||--o{ carrera_pasiones : "se relaciona con"
    carreras ||--o{ actividades_carrera : "incluye"
    usuarios ||--o{ exploraciones : realiza
    exploraciones ||--o{ exploracion_pasiones : "elige"
    pasiones ||--o{ exploracion_pasiones : ""
    exploraciones ||--o{ exploracion_carreras : "vota"
    carreras ||--o{ exploracion_carreras : ""
    exploraciones ||--o{ exploracion_actividades : "vota"
    actividades_carrera ||--o{ exploracion_actividades : ""

    pasiones {
        uuid id PK
        uuid universidad_id FK
        text texto "Usar la computadora y la tecnología"
        text icono
        enum dimension "R, I, A, S, E, C"
        int orden
        bool activa
    }
    pasion_palabras {
        uuid pasion_id PK, FK
        text palabra PK "programar, robots, apps..."
    }
    carrera_pasiones {
        uuid carrera_id PK, FK
        uuid pasion_id PK, FK
        decimal peso "0 a 1"
    }
    actividades_carrera {
        uuid id PK
        uuid carrera_id FK
        text texto "Programar una app para tu comunidad"
        uuid area_id FK "rama relacionada, opcional"
        decimal peso
        int orden
    }
    exploraciones {
        uuid id PK
        uuid usuario_id FK
        text texto_libre "lo que escribió el usuario"
        enum estado "pasiones, carreras, actividades, completada"
        uuid carrera_resultado_id FK
        timestamptz iniciada_at
        timestamptz completada_at
    }
    exploracion_pasiones {
        uuid exploracion_id PK, FK
        uuid pasion_id PK, FK
        enum origen "seleccion, texto_libre"
    }
    exploracion_carreras {
        uuid exploracion_id PK, FK
        uuid carrera_id PK, FK
        enum voto "me_interesa, descartada"
        decimal similitud "pasiones vs carrera"
        decimal compatibilidad "0 a 100"
        timestamptz votada_at
    }
    exploracion_actividades {
        uuid exploracion_id PK, FK
        uuid actividad_id PK, FK
        bool me_gusta
        timestamptz votada_at
    }
```

> **Texto libre (RF-25):** el texto se normaliza (minúsculas, sin tildes) y se compara con `pasion_palabras`; cada coincidencia agrega la pasión con `origen = texto_libre`. Es simple, explicable y no requiere entrenar modelos; en una versión futura puede reemplazarse por *embeddings* semánticos.
>
> **Ramas y referentes** de la ficha de carrera ya existen: `areas_profesionales` (ramas) y `referentes` + `referente_areas` (dominio 3.4).

---

## 4. Diccionario de datos resumido

| Dominio | Tabla | Propósito | Requerimientos |
|---|---|---|---|
| Catálogo | `universidades` | Raíz multi-tenant | RF-23, RN-08 |
| | `facultades`, `carreras` | Oferta académica | RF-08 |
| | `areas_profesionales`, `cursos_referencia` | Especializaciones y cursos de cada carrera | RF-08, RF-11 |
| | `habilidades`, `intereses` | Catálogos configurables | RF-02, RF-22 |
| | `carrera_habilidades`, `carrera_dimensiones` | Perfil de cada carrera para el motor | RF-06 |
| | `contenidos_destacados` | Panel de la universidad propia y carrusel de universidades públicas (versión PC) | RF-30, RF-31 |
| Usuarios | `usuarios`, `perfiles` | Cuenta, rol y datos del perfil | RF-01, RF-02 |
| | `perfil_intereses`, `perfil_habilidades` | Intereses y habilidades declarados | RF-02, RF-18 |
| | `consentimientos` | Aceptación de términos, privacidad y consentimiento del tutor | RF-03, RNF-08 |
| | `refresh_tokens` | Sesiones JWT revocables | RNF-06 |
| Evaluación | `cuestionarios`, `preguntas`, `opciones` | Test vocacional versionado | RF-04, RF-22 |
| | `evaluaciones`, `respuestas` | Intentos e historial del usuario | RF-04, RF-05 |
| Motor | `reglas_ponderacion` | Pesos configurables y versionados | RF-06, RN-04 |
| | `recomendaciones`, `recomendacion_items` | Resultado con afinidad y factores | RF-06, RF-07 |
| | `carreras_guardadas` | Carreras de interés | RF-10, RF-19 |
| Biblioteca | `recursos`, `recurso_carreras`, `recursos_usuario` | Recursos, favoritos y progreso | RF-13, RF-14 |
| | `referentes`, `referente_areas` | Referentes por área | RF-15 |
| Acompañamiento | `planes_desarrollo`, `plan_items` | Plan personalizado del estudiante | RF-11, RF-12 |
| Comunidad | `ofertas_apoyo` | Ofertas sujetas a aprobación | RF-17, RN-01, RN-06 |
| | `publicaciones`, `inscripciones` | Mentorías, talleres y oportunidades | RF-16 |
| Exploración | `pasiones`, `pasion_palabras` | Las 10 opciones de "¿Qué te gusta hacer?" y sus palabras clave | RF-24, RF-25, RF-29 |
| | `carrera_pasiones`, `actividades_carrera` | Relación carrera–pasión y actividades reales de cada carrera | RF-26, RF-27, RF-29 |
| | `exploraciones`, `exploracion_pasiones`, `exploracion_carreras`, `exploracion_actividades` | Recorrido del usuario y sus votos | RF-24 a RF-28, RN-10, RN-11 |
| Soporte | `notificaciones` | Bandeja de notificaciones | RF-20 |
| | `eventos_interaccion` | Señales para personalizar y reportar | RF-19, RF-21 |
| | `auditoria` | Registro de acciones administrativas | RF-22, RNF-08 |

---

## 5. Restricciones de integridad clave

| Restricción | Tipo | Regla que garantiza |
|---|---|---|
| `usuarios(email)` | UNIQUE | Un correo por cuenta |
| `carreras(universidad_id, slug)` | UNIQUE | URL única por carrera dentro de cada universidad |
| `respuestas(evaluacion_id, pregunta_id)` | UNIQUE | Una respuesta por pregunta; permite guardar con `upsert` al retomar (RN-02) |
| `reglas_ponderacion(universidad_id) WHERE activa` | Índice UNIQUE parcial | Solo una regla activa por universidad |
| `cuestionarios(universidad_id, version)` | UNIQUE | Versiones del test sin duplicados |
| `recomendacion_items.afinidad` | CHECK `0..100` | Afinidad válida (RN-03) |
| `perfil_*.nivel` | CHECK `1..5` | Escala uniforme |
| `recursos_usuario.progreso_pct` | CHECK `0..100` | Progreso válido |
| Claves foráneas de contenido | `ON DELETE RESTRICT` | No se borra una carrera con recomendaciones históricas |
| Claves foráneas de tablas puente | `ON DELETE CASCADE` | Limpieza automática de asociaciones |

---

## 6. Escalabilidad de la base de datos (criterio 9)

### 6.1 Estimación de volumen (supuesto para el dimensionamiento)

| Supuesto anual (una universidad) | Valor estimado |
|---|---|
| Usuarios nuevos | 20 000 |
| Evaluaciones completadas | 30 000 |
| Respuestas (≈ 60 preguntas por evaluación) | ≈ 1 800 000 filas |
| Ítems de recomendación (top 10) | ≈ 300 000 filas |
| Eventos de interacción | ≈ 5 000 000 filas |

Son volúmenes manejables para PostgreSQL. El reto real son los **picos de concurrencia** en temporada de admisión, que se atienden con las tácticas siguientes.

### 6.2 Índices

| Tabla | Índice | Consulta que acelera |
|---|---|---|
| `carreras` | `(universidad_id, activa, area_academica)` | Catálogo filtrado por área |
| `carreras` | GIN `to_tsvector('spanish', nombre ‖ descripcion)` | Búsqueda de carreras por texto |
| `evaluaciones` | `(usuario_id, completada_at DESC)` | Historial del usuario (RF-05) |
| `respuestas` | UNIQUE `(evaluacion_id, pregunta_id)` | Guardado y lectura de un intento |
| `recomendacion_items` | `(recomendacion_id, posicion)` | Top N ordenado |
| `recomendaciones` | `(usuario_id, generada_at DESC)` | Última recomendación |
| `publicaciones` | `(universidad_id, estado, carrera_id, fecha_inicio)` | Listado de actividades aprobadas por carrera |
| `notificaciones` | `(usuario_id, created_at DESC) WHERE leida_at IS NULL` | Contador de no leídas (índice parcial) |
| `recursos_usuario` | `(usuario_id, favorito)` | Favoritos del usuario |
| `eventos_interaccion` | `(usuario_id, created_at)` en cada partición | Historial para personalización |
| `refresh_tokens` | `(token_hash)` UNIQUE | Validación del refresh token |
| `exploraciones` | `(usuario_id, iniciada_at DESC)` | Retomar la última exploración |
| `carrera_pasiones` | `(pasion_id, peso DESC)` | Carreras parecidas a las pasiones elegidas |
| `pasion_palabras` | `(palabra)` | Interpretar el texto libre |

> Las consultas se verificarán con `EXPLAIN ANALYZE` durante el desarrollo; un índice que no se usa se elimina, porque cada índice encarece las escrituras.

### 6.3 Paginación por cursor (keyset)

Todos los listados usan paginación por cursor en lugar de `OFFSET`:

```sql
-- Siguiente página del historial de evaluaciones
SELECT id, completada_at, puntajes
FROM evaluaciones
WHERE usuario_id = $1
  AND (completada_at, id) < ($cursor_fecha, $cursor_id)
ORDER BY completada_at DESC, id DESC
LIMIT 20;
```

Con `OFFSET`, la página 500 obliga a leer y descartar 10 000 filas; con cursor, el costo es el mismo en cualquier página.

### 6.4 Pool de conexiones y réplicas de la API

PostgreSQL tiene un límite de conexiones simultáneas; al escalar la API horizontalmente hay que controlarlo.

```
conexiones_totales = réplicas_API × connection_limit + workers × connection_limit  <  max_connections
ejemplo:              3 × 10                         + 1 × 5                       = 35  <  100
```

- `connection_limit` de Prisma se configura por variable de entorno en cada réplica.
- Si se necesitan más réplicas que conexiones disponibles, se agrega **PgBouncer** en modo *transaction pooling* delante de PostgreSQL.

### 6.5 Particionamiento

`eventos_interaccion` se particiona por rango mensual (`PARTITION BY RANGE (created_at)`):
- Las consultas de los últimos 90 días solo leen 3 particiones.
- La retención se aplica eliminando particiones antiguas completas (`DROP` de la partición), sin `DELETE` masivos que bloqueen la tabla.
- El worker crea por adelantado la partición del mes siguiente.

### 6.6 Separación de lecturas y escrituras

| Tipo de consulta | Destino | Ejemplos |
|---|---|---|
| Escrituras y lecturas que requieren consistencia inmediata | Primaria | Registrar respuestas, generar recomendación, aprobar ofertas |
| Lecturas pesadas o tolerantes a segundos de retraso | Réplica de lectura | Catálogo de carreras, búsqueda, reportes del orientador |

Se implementa con la extensión `@prisma/extension-read-replicas` (`prisma.$replica()`). En el entorno académico la réplica puede habilitarse al final; el código queda preparado desde el inicio.

### 6.7 Vistas materializadas para reportes

Los reportes del orientador (RF-21) no consultan tablas transaccionales en tiempo real:
- `mv_interes_por_carrera`, `mv_uso_recursos` y `mv_evaluaciones_por_periodo` agregan los datos.
- El worker las refresca cada 15 minutos con `REFRESH MATERIALIZED VIEW CONCURRENTLY`.
- Solo exponen grupos con al menos 5 registros (RN-07).

### 6.8 Concurrencia y transacciones

| Operación | Estrategia |
|---|---|
| Guardar una respuesta (autoguardado del test) | `upsert` sobre la clave única `(evaluacion_id, pregunta_id)`; idempotente si el usuario envía dos veces |
| Completar la evaluación y calcular puntajes | Transacción: validar las respuestas obligatorias → calcular → cambiar el estado |
| Aprobar una oferta de apoyo | Transacción: cambiar el estado de la oferta + `usuarios.es_mentor = true` + registro en `auditoria` |
| Inscribirse a una actividad con cupos | `SELECT … FOR UPDATE` sobre la publicación para no exceder los cupos |
| Activar una nueva regla de ponderación | Transacción: desactivar la anterior y activar la nueva (respaldado por el índice único parcial) |

### 6.9 Migraciones sin interrupción

- Migraciones versionadas con `prisma migrate`, revisadas en el Pull Request y aplicadas en la CI con `prisma migrate deploy`.
- Patrón **expand → migrate → contract**: primero se agregan las columnas nuevas (compatibles con la versión anterior), luego se migra el código y al final se eliminan las columnas viejas. Así las réplicas antiguas y nuevas conviven durante el despliegue.

### 6.10 Respaldos y recuperación

| Mecanismo | Frecuencia | Objetivo |
|---|---|---|
| Respaldos administrados de Railway | Automáticos | Restauración rápida |
| `pg_dump` comprimido a Cloudflare R2 (GitHub Actions programado) | Diario, retención de 30 días | Copia fuera del proveedor |
| Prueba de restauración en staging | Mensual | Verificar que los respaldos sirven |

**RPO** (pérdida máxima de datos): 24 h · **RTO** (tiempo máximo de recuperación): 4 h.

### 6.11 Multi-tenant y aislamiento

- Todas las consultas de catálogo filtran por `universidad_id`; un *middleware* de Prisma lo agrega automáticamente según la universidad del usuario autenticado.
- Los índices compuestos empiezan por `universidad_id`.
- **Evolución futura:** si una universidad crece mucho, puede moverse a su propia base de datos sin cambiar el modelo, o activarse Row Level Security en PostgreSQL.

---

## 7. Datos semilla iniciales

| Dato | Fuente |
|---|---|
| Universidad UNSCH, facultades y carreras | Prospecto de admisión y portal institucional de la UNSCH |
| Perfil RIASEC de cada carrera (`carrera_dimensiones`) | Elaboración propia, validada con un orientador |
| Cuestionario vocacional v1 (≈ 60 preguntas) | Adaptación del modelo RIASEC de Holland |
| Pasiones (10) con palabras clave | Elaboración propia a partir de los prototipos aprobados |
| Actividades por carrera (≈ 5 cada una) | Elaboración propia, validada con estudiantes y docentes de cada escuela |
| Regla de ponderación v1 | Ver `docs/04-arquitectura-bajo-nivel.md` § 4.1 (ajustable por el administrador) |
| Usuario administrador inicial | Variable de entorno en el primer despliegue |
