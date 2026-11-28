# Data Model · F01 Autenticación, roles, perfiles y consentimiento

**Fecha**: 2026-11-27 · **Base**: `docs/03-modelo-datos.md` §1 (convenciones) y §3.2 (usuarios y perfiles) · **Motor**: PostgreSQL 16 + Prisma 6

Convenciones (de docs/03):
- Tablas en plural y `snake_case`. Los modelos de Prisma van en singular PascalCase con `@@map` y `@map`.
- Ids `uuid` con `@default(uuid(7))`, salvo `auditoria.id` (`bigint` autoincremental, tabla de solo inserción).
- Fechas `timestamptz` (`@db.Timestamptz(6)`) en UTC; `created_at` y `updated_at` en todas las tablas.
- `universidad_id` en toda tabla raíz de un agregado (ver la nota sobre `perfiles` y `refresh_tokens`).

## Cambios respecto a docs/03

| Cambio | Motivo |
|---|---|
| `usuarios.estado`: `activa, suspendida, pendiente_eliminacion, anonimizada` (antes `activo, suspendido`) | Aclaración 1 (periodo de gracia) |
| `usuarios.email` admite `NULL` | Anonimización: el correo queda libre (R-11) |
| `usuarios.password_hash` admite `NULL` | Anonimización |
| `usuarios`: + `debe_cambiar_password`, `eliminacion_solicitada_at`, `anonimizar_desde`, `anonimizada_at` | FR-022, FR-031 |
| `consentimientos`: + `universidad_id`, `email_tutor`; `ip` admite `NULL` | FR-006, FR-032 |
| Nueva tabla `documentos_legales` | FR-005, FR-008, FR-009 |
| `refresh_tokens`: + `familia_id`, `reemplazado_por_id`, `created_at`; `revocado_motivo` | Rotación y detección de reutilización (R-03) |
| `auditoria`: + `universidad_id`, `ip`, `request_id`; `usuario_id` admite `NULL` (inicio de sesión fallido con un correo desconocido) | FR-017 |
| `perfiles.carrera_id`, `ciclo`, `colegio_procedencia`, `nombres` y `apellidos` admiten `NULL` | Guardado parcial (FR-026) |
| `perfil_intereses`, `perfil_habilidades`, `facultades` no se crean en F01 | Fuera de alcance; llegan con F02 y F04 |

---

## Diagrama

```mermaid
erDiagram
    universidades ||--o{ carreras : ofrece
    universidades ||--o{ usuarios : registra
    universidades ||--o{ documentos_legales : publica
    usuarios ||--|| perfiles : tiene
    usuarios ||--o{ consentimientos : otorga
    documentos_legales ||--o{ consentimientos : "se acepta en"
    usuarios ||--o{ refresh_tokens : posee
    usuarios |o--o{ auditoria : "actor o afectado"
    carreras |o--o{ perfiles : "estudia"
```

---

## Entidades

### `universidades` *(módulo catalogo)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| nombre | text | obligatorio |
| siglas | text | UNIQUE (`UNSCH`) |
| slug | text | UNIQUE (`unsch`) |
| activa | boolean | por defecto `true` |
| created_at / updated_at | timestamptz | |

### `carreras` *(módulo catalogo, subconjunto mínimo para F01)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| universidad_id | uuid FK → universidades | índice |
| nombre | text | obligatorio |
| slug | text | UNIQUE (`universidad_id`, `slug`) |
| area_academica | enum `AreaAcademica` (`ciencias`, `letras`, `biomedicas`, `ingenierias`) | obligatorio |
| activa | boolean | por defecto `true`; índice (`universidad_id`, `activa`) |
| created_at / updated_at | timestamptz | |

> F02 y F03 añaden el resto de columnas de docs/03 (`facultad_id`, `descripcion`, etc.) con migraciones de tipo *expand*.

### `usuarios` *(módulo auth)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| universidad_id | uuid FK → universidades | obligatorio; índice |
| email | text NULL | UNIQUE; se guarda **normalizado** (`trim` + minúsculas); `NULL` solo si está anonimizada |
| password_hash | text NULL | bcrypt de costo 12; `NULL` solo si está anonimizada |
| rol | enum `Rol` (`postulante`, `estudiante`, `orientador`, `administrador`) | obligatorio; índice (`universidad_id`, `rol`) |
| es_mentor | boolean | por defecto `false` (lo usa F08) |
| estado | enum `EstadoCuenta` (`activa`, `suspendida`, `pendiente_eliminacion`, `anonimizada`) | por defecto `activa`; índice (`universidad_id`, `estado`) |
| debe_cambiar_password | boolean | por defecto `false` |
| email_verificado | boolean | por defecto `false` (lo usa F10) |
| eliminacion_solicitada_at | timestamptz NULL | |
| anonimizar_desde | timestamptz NULL | `eliminacion_solicitada_at + GRACIA_ELIMINACION_DIAS`; índice parcial `WHERE estado = 'pendiente_eliminacion'` |
| anonimizada_at | timestamptz NULL | |
| ultimo_acceso | timestamptz NULL | se actualiza al iniciar sesión |
| deleted_at | timestamptz NULL | se fija al anonimizar (borrado lógico, docs/03) |
| created_at / updated_at | timestamptz | índice (`universidad_id`, `created_at`) para el listado |

**Búsqueda del administrador** (FR-028): índice GIN `pg_trgm` sobre `email`; los nombres se buscan con un índice GIN `pg_trgm` en `perfiles` (`nombres || ' ' || apellidos`). Ambos se crean con SQL en la migración.

### `perfiles` *(módulo auth)*

| Campo | Tipo | Reglas |
|---|---|---|
| usuario_id | uuid PK, FK → usuarios | 1:1; se crea vacío al registrar |
| nombres | text NULL | 1–80 caracteres sin contar espacios; letras, espacios, `'` y `-` |
| apellidos | text NULL | mismas reglas |
| anio_nacimiento | smallint NULL | obligatorio en el registro de postulante o estudiante; edad de 14 a 100; `NULL` en orientador y administrador y tras anonimizar |
| colegio_procedencia | text NULL | 2–120 caracteres; solo para postulante |
| carrera_id | uuid NULL FK → carreras | solo para estudiante; carrera activa de **la misma universidad**; `@@index([carreraId])` |
| ciclo | smallint NULL | 1–12; solo para estudiante |
| preferencias | jsonb | por defecto `{}`; esquema más abajo |
| updated_at | timestamptz | |

> `perfiles` no lleva `universidad_id`: es una extensión 1:1 de `usuarios` y siempre se consulta a través del usuario, que sí lo tiene. Igual en `refresh_tokens`.

**`preferencias` (jsonb, validado con un DTO)**:

```json
{
  "modalidad": "presencial | semipresencial | sin_preferencia",
  "sede": "huamanga | otra | sin_preferencia",
  "notificaciones": true
}
```

**Avance del perfil** (lo calcula el dominio, no se guarda). Postulante: nombres, apellidos, colegio y preferencias (4 campos). Estudiante: nombres, apellidos, carrera, ciclo y preferencias (5 campos). Las preferencias cuentan como completas si tienen `modalidad` y `sede`. Resultado: `{ porcentaje, faltantes: string[] }`.

### `documentos_legales` *(módulo auth)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| universidad_id | uuid FK | |
| tipo | enum `TipoDocumentoLegal` (`terminos`, `privacidad`) | |
| version | integer | ≥ 1; UNIQUE (`universidad_id`, `tipo`, `version`) |
| titulo | text | |
| contenido | text | Markdown |
| publicado_at | timestamptz | vigente = la versión mayor con `publicado_at <= now()` |
| created_at | timestamptz | |

### `consentimientos` *(módulo auth)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| universidad_id | uuid FK | |
| usuario_id | uuid FK → usuarios | índice (`usuario_id`, `tipo`) |
| tipo | enum `TipoConsentimiento` (`terminos`, `privacidad`, `tutor`) | |
| documento_id | uuid NULL FK → documentos_legales | obligatorio para `terminos` y `privacidad`; `NULL` para `tutor`; `@@index([documentoId])` |
| version_documento | text | copia de la versión aceptada (por ejemplo `"1"`); en `tutor`, la versión de la política vigente |
| aceptado_at | timestamptz | |
| ip | inet NULL | origen; `NULL` tras anonimizar |
| email_tutor | text NULL | solo en `tutor`, opcional, formato de correo; `NULL` tras anonimizar |

Es una tabla **de solo inserción**: aceptar una versión nueva añade una fila y nunca modifica las anteriores.

### `refresh_tokens` *(módulo auth)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | v7 |
| usuario_id | uuid FK → usuarios | índice |
| familia_id | uuid | = `sid` del access token; índice |
| token_hash | text | UNIQUE; SHA-256 en hexadecimal |
| expira_at | timestamptz | `created_at + 7 días` |
| familia_expira_at | timestamptz | creación de la familia + 30 días |
| revocado_at | timestamptz NULL | |
| revocado_motivo | enum `MotivoRevocacion` NULL (`rotacion`, `logout`, `reutilizacion`, `suspension`, `eliminacion`, `cambio_password`, `cambio_rol`) | |
| reemplazado_por_id | uuid NULL | token emitido al rotar |
| user_agent | text NULL | truncado a 200 caracteres |
| created_at | timestamptz | |

Limpieza: el worker borra las filas con `expira_at < now() - 1 día` en el trabajo diario.

### `auditoria` *(módulo auth; la usarán otros módulos a través de `AuditoriaFacade`)*

| Campo | Tipo | Reglas |
|---|---|---|
| id | bigint PK | autoincremental |
| universidad_id | uuid NULL FK | |
| usuario_id | uuid NULL FK → usuarios | actor (`NULL` en un inicio de sesión fallido con un correo desconocido); `@@index([usuarioId])` (lo filtra la anonimización) |
| accion | enum `AccionAuditoria` | ver más abajo |
| entidad | text NULL | por ejemplo `usuario` |
| entidad_id | uuid NULL | usuario afectado (en las acciones del administrador) |
| cambios | jsonb | **nunca** contiene contraseñas, correos ni nombres; solo claves como `{ "rolAnterior": "postulante", "rolNuevo": "estudiante" }` |
| ip | inet NULL | `NULL` tras anonimizar al actor |
| request_id | text NULL | |
| created_at | timestamptz | índice (`universidad_id`, `created_at`) |

`AccionAuditoria`: `registro`, `login_exitoso`, `login_fallido`, `login_bloqueado`, `alerta_intentos_masivos` (con `cambios = { emailHash, fallosUltimaHora }`, sin el correo), `logout`, `sesion_reutilizacion_detectada`, `cambio_password`, `password_temporal_asignada`, `cambio_rol`, `consentimiento_aceptado`, `usuario_creado_por_admin`, `cuenta_suspendida`, `cuenta_reactivada`, `eliminacion_solicitada`, `eliminacion_cancelada`, `cuenta_anonimizada`.

---

## Máquina de estados de la cuenta

```mermaid
stateDiagram-v2
    [*] --> activa: registro() / crearPorAdmin()
    activa --> suspendida: suspender() [admin, no a sí mismo, no el último admin]
    suspendida --> activa: reactivar() [admin]
    activa --> pendiente_eliminacion: solicitarEliminacion(password) [no el último admin]
    pendiente_eliminacion --> activa: cancelarEliminacion() [dentro del plazo]
    pendiente_eliminacion --> anonimizada: anonimizar() [worker, anonimizar_desde <= now]
    anonimizada --> [*]
```

| Transición | Efectos |
|---|---|
| → `suspendida` | revoca todas las familias (`suspension`); `usr:rev:{id}`; auditoría |
| → `pendiente_eliminacion` | fija `eliminacion_solicitada_at` y `anonimizar_desde`; revoca todas las familias (`eliminacion`); `usr:rev:{id}`; encola `anonimizar-cuenta` retrasado; auditoría |
| `pendiente_eliminacion` → `activa` | limpia las fechas; elimina el trabajo retrasado; auditoría |
| → `anonimizada` | ver research R-11; auditoría |

Una cuenta `suspendida` **no** puede solicitar su eliminación, porque no puede iniciar sesión. Si se suspende una cuenta `pendiente_eliminacion`, la eliminación sigue su curso (el administrador no puede impedir el derecho de supresión).

## Reglas de dominio (funciones puras en `domain/`)

| Regla | Archivo | Requerimientos |
|---|---|---|
| Política de contraseña: ≥ 8 y ≤ 72 bytes (límite de bcrypt), al menos una letra y al menos un número | `politica-contrasena.ts` | FR-003 |
| Normalizar el correo: `trim` + minúsculas; formato RFC 5322 simplificado; ≤ 254 caracteres | `correo.ts` | FR-002 |
| Edad y menores: < 14 se rechaza, 14–17 exige tutor, ≥ 18 adulto, > 100 se rechaza | `politica-edad.ts` | FR-005a, FR-006 |
| Bloqueo por intentos: tres límites (correo + IP 5/15 min, IP 20/15 min, correo 50/1 h → retraso de 2 s sin bloqueo) | `politica-intentos.ts` | FR-015 |
| Roles: qué roles se registran solos y transiciones permitidas (`postulante` → `estudiante`) | `politica-roles.ts` | FR-019, FR-023 |
| Último administrador: no se puede suspender, eliminar ni autosuspender | `politica-administradores.ts` | FR-029, US6-AS8 |
| Transiciones de estado de la cuenta | `cuenta.ts` | máquina de estados |
| Avance del perfil | `avance-perfil.ts` | FR-026 |
| Anonimización: qué campos se borran | `anonimizacion.ts` | FR-031b, FR-032 |
| Documentos pendientes: compara las versiones vigentes con las aceptadas | `consentimientos.ts` | FR-009 |

## Concurrencia

| Operación | Garantía |
|---|---|
| Registro con el mismo correo a la vez | `UNIQUE(email)`; el segundo recibe un error P2002 → 409 `correo_registrado` |
| Suspender o eliminar al "último administrador" | Transacción con `SELECT … FOR UPDATE` sobre los administradores activos de la universidad antes de cambiar el estado |
| Rotar el refresh token | `UPDATE … SET revocado_at WHERE id = ? AND revocado_at IS NULL`; si afecta 0 filas → reutilización |
| Anonimizar | `FOR UPDATE SKIP LOCKED` en el lote del worker |
| Cancelar la eliminación mientras el worker anonimiza | Ambos toman el lock de la fila; el que llega después ve el estado ya cambiado y no hace nada |
