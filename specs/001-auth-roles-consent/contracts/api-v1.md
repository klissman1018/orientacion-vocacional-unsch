# Contrato de la API · F01 (`/api/v1`)

Este contrato es la fuente para los DTOs y las pruebas de integración. La especificación OpenAPI completa se genera desde los DTOs en `/api/docs` (con `@nestjs/swagger`) y MUST coincidir con este documento.

**Convenciones generales**
- JSON en `camelCase`. Ids en UUID v7. Fechas en ISO 8601 UTC.
- Errores en `application/problem+json` (RFC 9457) con `code` estable y `requestId` (ver la tabla de códigos al final).
- Autenticación: `Authorization: Bearer <accessToken>`. Refresh: cookie `rt` (`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`).
- Toda respuesta lleva `X-Request-Id`.
- **Política de caché** (principio VII): todo endpoint de este contrato responde `Cache-Control: no-store`, salvo los marcados como *edge*.

## Tipos comunes

```ts
type Rol = 'postulante' | 'estudiante' | 'orientador' | 'administrador';
type EstadoCuenta = 'activa' | 'suspendida' | 'pendiente_eliminacion' | 'anonimizada';

interface SesionDto {
  accessToken: string;           // JWT de 15 min
  expiraEn: number;              // segundos (900)
  usuario: UsuarioSesionDto;
}

interface UsuarioSesionDto {
  id: string;
  email: string;
  rol: Rol;
  universidad: { id: string; slug: string; nombre: string };
  nombres: string | null;
  debeCambiarPassword: boolean;
  // versionAceptada: la última versión que aceptó; null si nunca aceptó ninguna
  // (la pantalla muestra una bienvenida en lugar de un aviso de cambios).
  documentosPendientes: { tipo: 'terminos' | 'privacidad'; version: number; versionAceptada: number | null }[];
  perfil: { porcentaje: number; faltantes: string[] } | null; // null para orientador y administrador
  eliminacion: { fechaAnonimizacion: string } | null;         // solo si está pendiente_eliminacion
}
```

---

## Autenticación (módulo `auth`)

### `POST /auth/registro` · público · throttle 60/min por IP (configurable con `LIMITE_REGISTRO_IP_MIN`; antes 10, cambiado en F02)

Request:
```json
{
  "rol": "postulante",
  "email": "ana@correo.com",
  "password": "clave1234",
  "anioNacimiento": 2010,
  "consentimientos": { "terminosVersion": 1, "privacidadVersion": 1 },
  "declaracionTutor": true,
  "emailTutor": "mama@correo.com"
}
```
- `rol` ∈ {`postulante`, `estudiante`}; cualquier otro valor → 422 `rol_no_permitido`.
- `declaracionTutor` es obligatorio (`true`) si la edad está entre 14 y 17; se ignora si es ≥ 18. `emailTutor` es opcional.
- Si las versiones no coinciden con las vigentes → 409 `version_desactualizada`.

Respuestas:
| Estado | Cuándo |
|---|---|
| **201** `SesionDto` + `Set-Cookie: rt=…` | Cuenta, perfil vacío, consentimientos (`terminos`, `privacidad` y, si corresponde, `tutor`) y auditoría `registro` creados **en una sola transacción** |
| 409 `correo_registrado` | El correo ya existe (activa o suspendida) |
| 409 `eliminacion_en_curso` | El correo pertenece a una cuenta `pendiente_eliminacion` |
| 422 `menor_de_14` | Edad < 14; **no se escribe nada** |
| 422 `tutor_requerido` | Edad de 14 a 17 sin `declaracionTutor` |
| 422 `validacion` | Errores por campo en `errors[]` |

### `POST /auth/login` · público · throttle 20/min por IP · límites de intentos fallidos (research R-06): correo + IP 5 → 15 min · IP 20 → 15 min · correo 50/h → retraso de 2 s y alerta

Request: `{ "email": "ana@correo.com", "password": "clave1234" }`

| Estado | Cuándo |
|---|---|
| **200** `SesionDto` + cookie | Credenciales correctas y cuenta `activa` |
| **200** `SesionDto` con `scope = cancelar_eliminacion` | Cuenta `pendiente_eliminacion`: el token solo sirve para `GET /auth/sesion`, `POST /cuenta/eliminacion/cancelar` y `POST /auth/logout`. **No** se emite cookie de refresh |
| 401 `credenciales_invalidas` | Correo inexistente, contraseña incorrecta o cuenta anonimizada. Mismo cuerpo y mismo tiempo de respuesta en todos los casos |
| 403 `cuenta_suspendida` | Credenciales correctas, pero la cuenta está suspendida |
| 429 `cuenta_bloqueada_temporalmente` + `Retry-After: <s>` | Bloqueo activo de la pareja correo + IP, o de la IP (aunque la contraseña sea correcta). **Nunca** por fallos de ese correo desde otras IP |
| (cualquiera de las anteriores, +2 s) | Si el correo superó 50 fallos en 1 hora desde todas las IP, la respuesta se retrasa 2 s y se registra `alerta_intentos_masivos`; no hay bloqueo |

### `POST /auth/refresh` · cookie `rt` · `Origin` en la lista blanca

| Estado | Cuándo |
|---|---|
| **200** `SesionDto` + cookie nueva | Token válido: se revoca (`rotacion`) y se emite el siguiente de la misma familia |
| 401 `sesion_invalida` + cookie borrada | Sin cookie, vencida, familia vencida (30 días), cuenta no `activa` |
| 401 `sesion_invalida` + revocación de la familia | **Reutilización** de un token ya rotado (auditoría `sesion_reutilizacion_detectada`) |

### `POST /auth/logout` · autenticado (cualquier `scope`)

**204**: revoca la familia del `sid` (`logout`), crea `ses:rev:{sid}` en Redis y borra la cookie. Es idempotente.

### `GET /auth/sesion` · autenticado (cualquier `scope`, permitido con pendientes)

**200** `UsuarioSesionDto`.

### `PUT /auth/password` · autenticado (permitido con `debeCambiarPassword`)

Request: `{ "actual": "...", "nueva": "..." }`. **204**: actualiza el hash, `debe_cambiar_password = false`, revoca las **demás** familias (`cambio_password`) y registra en auditoría. 422 `password_actual_incorrecta` · 422 `validacion` · 422 `password_igual_a_actual`.

---

## Documentos legales y consentimientos

### `GET /documentos-legales/vigentes` · público · *edge* `public, s-maxage=600, stale-while-revalidate=60` + Redis 10 min

Query: `universidad` (slug; por defecto `UNIVERSIDAD_POR_DEFECTO`).
**200**:
```json
{ "terminos": { "version": 1, "titulo": "...", "contenido": "# ...", "publicadoAt": "..." },
  "privacidad": { "version": 1, "titulo": "...", "contenido": "# ...", "publicadoAt": "..." } }
```

### `POST /consentimientos` · autenticado (permitido con pendientes)

Request: `{ "terminosVersion": 2, "privacidadVersion": 1 }`. Solo se insertan los documentos pendientes. **200** `SesionDto` con un access token nuevo sin `pend.docs` (la misma familia de refresh; no cambia la cookie), para que la persona continúe sin volver a ingresar · 409 `version_desactualizada`.

> Cambio respecto a la versión anterior de este contrato (204 sin cuerpo): con un 204, el access token seguía marcando documentos pendientes y todas las rutas respondían 403 hasta el siguiente refresh. Es el mismo criterio que `POST /perfil/rol`.

---

## Perfil y cuenta (siempre del usuario autenticado; no reciben id)

### `GET /perfil` · `postulante`, `estudiante`

**200**:
```json
{
  "nombres": "Ana", "apellidos": null, "anioNacimiento": 2010,
  "colegioProcedencia": null,
  "carrera": null, "ciclo": null,
  "preferencias": { "modalidad": "presencial", "sede": "sin_preferencia", "notificaciones": true },
  "avance": { "porcentaje": 25, "faltantes": ["apellidos", "colegioProcedencia", "preferencias"] }
}
```

### `PATCH /perfil` · `postulante`, `estudiante`

Body parcial: cualquier subconjunto de `nombres`, `apellidos`, `colegioProcedencia` (solo postulante), `carreraId` y `ciclo` (solo estudiante) y `preferencias` (objeto completo). `null` borra un campo. `anioNacimiento` **no** se puede editar.
**200** = mismo cuerpo que `GET /perfil`. 422 `validacion` (por ejemplo `ciclo` fuera de 1–12, `carreraId` de otra universidad o inactiva, campo de otro rol).

### `POST /perfil/rol` · `postulante`

Request: `{ "rol": "estudiante", "carreraId": "…opcional", "ciclo": 1 }`. **200** `SesionDto` (token nuevo con el rol actualizado y la misma cookie de familia). Revoca los access tokens anteriores (`usr:rev`) y registra `cambio_rol`. 422 `transicion_rol_no_permitida` para cualquier otro caso.

### `POST /cuenta/eliminacion` · `postulante`, `estudiante`, `orientador`, `administrador`

Request: `{ "password": "..." }`. **202** `{ "fechaAnonimizacion": "2026-12-04T15:00:00Z" }` y cookie borrada. 422 `password_actual_incorrecta` · 409 `ultimo_administrador`.

### `POST /cuenta/eliminacion/cancelar` · token con `scope = cancelar_eliminacion`

**200** `SesionDto` + cookie (sesión normal). 409 `eliminacion_no_pendiente`.

---

## Catálogo mínimo (módulo `catalogo`)

### `GET /carreras/opciones` · público · *edge* `public, s-maxage=300, stale-while-revalidate=60` + Redis 5 min (clave `catalogo:{universidad}:opciones:p{pagina}:t{tamano}`)

Query: `universidad` (slug), `pagina` (≥ 1, por defecto 1), `tamano` (1–100, por defecto 100). Paginado (principio VI).
**200**:
```json
{ "items": [{ "id": "…", "nombre": "Ingeniería de Sistemas", "areaAcademica": "ingenierias" }],
  "pagina": 1, "tamano": 100, "total": 31 }
```
Solo carreras activas, ordenadas por nombre. `tamano` > 100 → 422 `validacion`. El frontend pide la primera página y, si `total > tamano`, las siguientes.

---

## Administración de usuarios (módulo `administracion`, vía `AuthFacade`) · rol `administrador`

Todas las consultas filtran por la `universidad_id` del administrador; un id de otra universidad → 404 `no_encontrado`.

### `GET /admin/usuarios`

Query: `q` (correo o nombre, ≥ 2 caracteres), `rol`, `estado`, `pagina` (≥ 1, por defecto 1), `tamano` (por defecto 20, máximo 50). Excluye las cuentas `anonimizada`.
**200**:
```json
{ "items": [{ "id": "…", "email": "…", "nombres": "…", "apellidos": "…", "rol": "postulante",
               "estado": "activa", "createdAt": "…", "ultimoAcceso": "…" }],
  "pagina": 1, "tamano": 20, "total": 134 }
```
No expone `preferencias`, `anioNacimiento`, `colegio` ni consentimientos (FR-021).

### `POST /admin/usuarios`

Request: `{ "rol": "orientador", "email": "…", "nombres": "…", "apellidos": "…", "passwordTemporal": "…" }`. `rol` ∈ {`orientador`, `administrador`}. **201** con el usuario del listado. 409 `correo_registrado`. La cuenta se crea con `debe_cambiar_password = true` y auditoría `usuario_creado_por_admin`.

### `POST /admin/usuarios/{id}/suspender` · `POST /admin/usuarios/{id}/reactivar`

**200** con el usuario del listado. 409 `no_puede_suspenderse_a_si_mismo` · 409 `ultimo_administrador` · 409 `transicion_estado_invalida`.

### `POST /admin/usuarios/{id}/password-temporal`

Request: `{ "passwordTemporal": "…" }`. **204**: marca `debe_cambiar_password`, revoca todas sus sesiones y registra en auditoría. No se permite sobre uno mismo (se usa `PUT /auth/password`).

---

## Operación

| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/health` (sin el prefijo `/api/v1`) | público | 200 `{ status: "ok", info: { database, redis } }` o 503 |
| GET | `/metrics` (sin prefijo) | `Authorization: Bearer ${METRICS_TOKEN}` | formato Prometheus |
| GET | `/api/docs` | público fuera de producción; en producción, solo si `SWAGGER_HABILITADO=true` | Swagger UI |

---

## Códigos de error (`code`)

| code | HTTP | Mensaje para el usuario (frontend) |
|---|---|---|
| `validacion` | 422 | Por campo (ver reglas-validacion.md) |
| `credenciales_invalidas` | 401 | "El correo o la contraseña no coinciden. Revísalos e inténtalo otra vez." |
| `cuenta_bloqueada_temporalmente` | 429 | "Hiciste varios intentos seguidos. Podrás volver a intentarlo en {min} minutos." |
| `cuenta_suspendida` | 403 | "Tu cuenta está suspendida. Escríbele al equipo de orientación de tu universidad." |
| `correo_registrado` | 409 | "Ya existe una cuenta con este correo. ¿Quieres ingresar?" |
| `eliminacion_en_curso` | 409 | "Este correo tiene una eliminación en curso. Ingresa para cancelarla." |
| `menor_de_14` | 422 | "Para usar Ruta Wari necesitas tener al menos 14 años. ¡Te esperamos pronto!" |
| `tutor_requerido` | 422 | "Como tienes menos de 18 años, necesitamos que confirmes que tu mamá, papá o tutor está de acuerdo." |
| `version_desactualizada` | 409 | "Actualizamos los términos. Léelos de nuevo antes de continuar." |
| `rol_no_permitido` · `transicion_rol_no_permitida` | 422 | "No puedes elegir ese tipo de cuenta." |
| `token_expirado` | 401 | (lo maneja el cliente: renueva y reintenta) |
| `sesion_invalida` | 401 | "Tu sesión terminó. Ingresa de nuevo." |
| `sin_permiso` | 403 | "No tienes permiso para ver esta página." |
| `consentimiento_requerido` | 403 | (lleva a la pantalla de aceptación) |
| `cambio_password_requerido` | 403 | (lleva a la pantalla de cambio de contraseña) |
| `password_actual_incorrecta` | 422 | "La contraseña actual no es correcta." |
| `ultimo_administrador` | 409 | "La universidad necesita al menos un administrador activo." |
| `no_encontrado` | 404 | "No encontramos lo que buscas." |
| `demasiadas_peticiones` | 429 | "Vas muy rápido. Espera un momento." |
| `servicio_no_disponible` | 503 | "Tenemos un problema momentáneo. Inténtalo en unos minutos." |
