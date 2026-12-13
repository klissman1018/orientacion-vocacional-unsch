# Base de datos en el repositorio (criterio 14)

El esquema, las migraciones y la semilla están en el repositorio y el pipeline aplica las migraciones. `prisma migrate deploy` (con reintento: `node dist/scripts/migrar.js`) es el comando previo al despliegue del servicio API en Railway: corre primero en staging y, si el humo pasa, en producción (paso "API (migraciones y healthcheck)" de [deploy.yml](../../.github/workflows/deploy.yml)).

| Pieza | Dónde | Qué contiene |
|---|---|---|
| Esquema | [backend/prisma/schema.prisma](../../backend/prisma/schema.prisma) | 10 modelos y 8 enums: 8 y 7 de F01, más `carrera_dimensiones`, `resultados_test` y el enum `DimensionRiasec` de F05b (test RIASEC). Índices y nombres de tabla en `snake_case` |
| Migraciones | [backend/prisma/migrations/](../../backend/prisma/migrations/) | `20261129001201_f01_init`: extensión `pg_trgm`, tablas, claves foráneas e índices, más 2 índices escritos a mano (trigram por nombre completo y parcial para la anonimización) · `20261212200000_f05b_test_riasec`: **solo expansión** (enum `DimensionRiasec`, tablas `carrera_dimensiones` y `resultados_test`, valor `test_completado` en `AccionAuditoria` y 3 restricciones `CHECK`) |
| Semilla | [backend/prisma/seed.ts](../../backend/prisma/seed.ts) · [seed-data/carreras-unsch.ts](../../backend/prisma/seed-data/carreras-unsch.ts) · [legal/](../../backend/prisma/legal/) | Universidad UNSCH, sus 31 carreras, su perfil RIASEC aproximado ([seed-data/carreras-riasec.ts](../../backend/prisma/seed-data/carreras-riasec.ts), 186 pesos), términos y privacidad v1 y el administrador inicial (desde variables de entorno, con cambio de contraseña obligatorio). Es idempotente. `seed.js --solo-riasec` carga solo los pesos, sin tocar nada más. La privacidad v2 se publica con `publicar-documento-legal.js` |
| Modelo completo (diseño) | [docs/03-modelo-datos.md](../03-modelo-datos.md) | El modelo de todas las funcionalidades (F01–F13), del que hoy están implementadas la parte de F01 y la del test RIASEC (F05b, simplificada: ver [specs/003](../../specs/003-test-riasec/spec.md)) |
| Regla de migraciones | [docs/03 §6.9](../03-modelo-datos.md) · [specs/002…/contracts/](../../specs/002-infra-despliegue/contracts/) | "Expandir y luego contraer" para migrar sin cortar el servicio |

## Diagrama entidad-relación (desde `schema.prisma`)

Nombres de tabla reales (`@@map`). Se omiten `created_at` y `updated_at` en todas las tablas.

```mermaid
erDiagram
    universidades ||--o{ carreras : "ofrece"
    universidades ||--o{ usuarios : "agrupa"
    universidades ||--o{ documentos_legales : "publica"
    universidades ||--o{ consentimientos : "registra"
    universidades |o--o{ auditoria : "contexto"
    usuarios ||--o| perfiles : "tiene (1:1, cascade)"
    carreras |o--o{ perfiles : "carrera del estudiante (set null)"
    usuarios ||--o{ consentimientos : "acepta"
    documentos_legales |o--o{ consentimientos : "versión aceptada"
    usuarios ||--o{ refresh_tokens : "sesiones (cascade)"
    usuarios |o--o{ auditoria : "actor"
    carreras ||--o{ carrera_dimensiones : "perfil RIASEC (cascade)"
    usuarios ||--o| resultados_test : "último resultado (1:1, cascade)"
    universidades ||--o{ resultados_test : "contexto"

    universidades {
        uuid id PK
        string nombre
        string siglas UK
        string slug UK
        boolean activa
    }
    carreras {
        uuid id PK
        uuid universidad_id FK
        string nombre
        string slug "UK con universidad_id"
        enum area_academica "ciencias, letras, biomedicas, ingenierias"
        boolean activa
    }
    usuarios {
        uuid id PK
        uuid universidad_id FK
        string email UK "nullable tras anonimizar, índice GIN trigram"
        string password_hash "bcrypt"
        enum rol "postulante, estudiante, orientador, administrador"
        boolean es_mentor
        enum estado "activa, suspendida, pendiente_eliminacion, anonimizada"
        boolean debe_cambiar_password
        boolean email_verificado
        timestamptz eliminacion_solicitada_at
        timestamptz anonimizar_desde
        timestamptz anonimizada_at
        timestamptz ultimo_acceso
        timestamptz deleted_at
    }
    perfiles {
        uuid usuario_id PK, FK
        string nombres
        string apellidos
        smallint anio_nacimiento
        string colegio_procedencia
        uuid carrera_id FK
        smallint ciclo
        jsonb preferencias
    }
    carrera_dimensiones {
        uuid carrera_id PK, FK
        enum dimension PK "R, I, A, S, E, C"
        decimal peso "0 a 1 (CHECK)"
    }
    resultados_test {
        uuid usuario_id PK, FK
        uuid universidad_id FK
        string version_cuestionario "riasec-v1"
        smallint respuestas "arreglo: 42 valores de 1 a 5"
        jsonb puntajes "R, I, A, S, E, C de 0 a 100"
        char codigo "3 letras (CHECK)"
        timestamptz completado_at
    }
    documentos_legales {
        uuid id PK
        uuid universidad_id FK
        enum tipo "terminos, privacidad"
        int version "UK con universidad_id y tipo"
        string titulo
        text contenido
        timestamptz publicado_at
    }
    consentimientos {
        uuid id PK
        uuid universidad_id FK
        uuid usuario_id FK
        enum tipo "terminos, privacidad, tutor"
        uuid documento_id FK "null en tutor"
        string version_documento
        timestamptz aceptado_at
        inet ip
        string email_tutor
    }
    refresh_tokens {
        uuid id PK
        uuid usuario_id FK
        uuid familia_id
        string token_hash UK "SHA-256, nunca el token"
        timestamptz expira_at
        timestamptz familia_expira_at
        timestamptz revocado_at
        enum revocado_motivo "rotacion, logout, reutilizacion, suspension, eliminacion, cambio_password, cambio_rol"
        uuid reemplazado_por_id
        string user_agent
    }
    auditoria {
        bigint id PK "autoincremental"
        uuid universidad_id FK
        uuid usuario_id FK
        enum accion "17 acciones: registro, login_exitoso, login_fallido, cambio_rol, cuenta_anonimizada..."
        string entidad
        uuid entidad_id
        jsonb cambios "sin datos personales (se valida)"
        inet ip
        string request_id
    }
```

**Claves:** los UUID son v7 (ordenados en el tiempo), lo que mantiene compactos los índices de la clave primaria. Las relaciones con `universidades` son `RESTRICT`: no se puede borrar una universidad con datos. El borrado de un usuario es lógico (anonimización); por eso `consentimientos` y `auditoria` también usan `RESTRICT`, para conservar la evidencia.
