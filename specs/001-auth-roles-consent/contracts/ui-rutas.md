# Contrato de interfaz · Rutas y pantallas de F01

Mobile-first (diseño base de 360–430 px), con el estilo de `DESIGN.md` (Ruta Wari). Wari aparece como máximo una vez por pantalla y siempre hay un solo botón naranja. Toda pantalla con datos remotos muestra sus estados de **carga**, **error** (con "Reintentar") y **vacío** (FR-036).

| Ruta | Acceso | Pantalla | Contenido clave | Requisitos |
|---|---|---|---|---|
| `/` | público (con sesión, redirige al inicio de su rol) | Bienvenida | Wari "normal" + burbuja: "¡Hola! Soy Wari. Descubramos juntos tu camino." · CREAR MI CUENTA (primario) · "Ya tengo cuenta" (secundario) · enlaces a términos y privacidad | FR-035 |
| `/registro/rol` | público | Registro, paso 1 de 3 | `BarraPasos` · 2 `OpcionTarjeta`: "Estoy por postular" / "Ya estudio en la universidad" | US1 |
| `/registro/cuenta` | público | Registro, paso 2 de 3 | Correo · `CampoContrasena` con reglas en vivo y botón para mostrar u ocultar | FR-002, FR-003 |
| `/registro/datos` | público | Registro, paso 3 de 3 | Año de nacimiento (selector numérico) · si la edad es de 14 a 17: casilla de tutor + correo del tutor opcional · casillas de términos y privacidad (sin marcar) con enlace a cada documento en una hoja inferior · CREAR MI CUENTA | FR-004 a FR-007, FR-005a |
| `/registro/menor` | público | Aviso para menores de 14 | Wari normal y mensaje amable; no se guardó ningún dato | FR-005a |
| `/ingresar` | público | Inicio de sesión | Correo · contraseña · INGRESAR · avisos de bloqueo (con cuenta regresiva) y de suspensión · `?volver=` | US2 |
| `/legal/terminos` · `/legal/privacidad` | público | Documento legal | Markdown renderizado, versión y fecha | FR-008 |
| `/aceptar-documentos` | autenticado con pendientes | Documentos por aceptar | Si ya había aceptado una versión anterior: "Actualizamos nuestras reglas…" y casillas "Acepto la nueva versión de…"; si nunca aceptó ninguna: "Antes de empezar, lee y acepta nuestras reglas." y casillas "Acepto…" · enlace al texto completo · ACEPTAR Y CONTINUAR | FR-009 |
| `/cambiar-contrasena` | autenticado | Cambio de contraseña (también es obligatorio en el primer ingreso) | Actual · nueva con reglas · GUARDAR | FR-022, R-14 |
| `/cancelar-eliminacion` | token `cancelar_eliminacion` | Cuenta por eliminar | "Tu cuenta se eliminará el {fecha}." · CANCELAR LA ELIMINACIÓN · "Salir" | FR-031a |
| `/inicio` | `postulante`, `estudiante` | Inicio | Wari: "¡Hola, {nombre}!" · tarjeta de avance del perfil (turquesa) con "Completar mi perfil" · tarjeta "Muy pronto: descubre tu carrera" · navegación inferior | FR-010 |
| `/perfil` | `postulante`, `estudiante` | Mi perfil | Secciones "Sobre ti" y "Tu colegio" (postulante) o "Tu carrera" (estudiante), y "Preferencias"; guardado por sección; avance; "Ya ingresé, ahora soy estudiante" (postulante) | FR-023 a FR-027 |
| `/cuenta` | autenticado | Mi cuenta | Correo · cambiar contraseña · cerrar sesión · documentos legales · eliminar mi cuenta (zona aparte, botón neutro con texto de aviso) | FR-030 |
| `/cuenta/eliminar` | autenticado | Eliminar cuenta | Qué se borra, plazo de 7 días, contraseña, ELIMINAR MI CUENTA | US6 |
| `/orientador` | `orientador` | Inicio del orientador | Saludo, "Muy pronto: reportes y mentorías" | FR-020 |
| `/admin/usuarios` | `administrador` | Usuarios | Búsqueda con *debounce* de 300 ms · filtros por rol y estado · lista en tarjetas en el celular y en tabla desde 768 px · `Paginador` · acciones por fila: suspender, reactivar, contraseña temporal (con confirmación) | FR-028, FR-029 |
| `/admin/usuarios/nuevo` | `administrador` | Crear orientador o administrador | Rol · correo · nombres · apellidos · contraseña temporal | FR-019 |
| `/sin-permiso` | autenticado | 403 | Mensaje amable y botón "Ir a mi inicio" | US3-AS1 |
| `*` | — | 404 | "No encontramos esta página" | — |

**Redirecciones del `AuthProvider`** (en este orden): sin sesión → `/ingresar?volver=…` · `scope = cancelar_eliminacion` → `/cancelar-eliminacion` · `debeCambiarPassword` → `/cambiar-contrasena` · `documentosPendientes.length > 0` → `/aceptar-documentos` · rol sin acceso → `/sin-permiso`.

**Accesibilidad** (FR-037): un `<h1>` por pantalla; `label` asociado a cada campo; errores con `aria-describedby` y `role="alert"`; el foco va al primer error al enviar; al cambiar de paso del registro, el foco va al título; áreas táctiles de al menos 44 × 44 px; contraste AA con los tokens de DESIGN.md; `prefers-reduced-motion` respetado.

**Selectores para E2E**: se usan roles y nombres accesibles (`getByRole('button', { name: 'CREAR MI CUENTA' })`), no `data-testid`.
