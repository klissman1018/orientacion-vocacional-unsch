# Feature Specification: F01 · Autenticación, roles, perfiles y consentimiento

**Feature Branch**: `001-auth-roles-consent`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "F01 · Autenticación, roles, perfiles y consentimiento. Primera funcionalidad del Sistema Inteligente de Orientación Vocacional y Académico de la UNSCH y base de todas las demás. Referencia: docs/01-analisis-requerimientos.md (RF-01, RF-02, RF-03, RN-01, RN-08, RN-09, HU-01, HU-02, RNF-06, RNF-07, RNF-08) y la constitución del proyecto. Registro con correo y contraseña, consentimiento obligatorio (Ley N.° 29733) con tratamiento de menores, inicio y cierre de sesión seguros, cuatro roles, perfil editable con guardado parcial, gestión de usuarios por el administrador, eliminación de cuenta y pertenencia a una universidad. Interfaz en español, mobile-first, estilo Ruta Wari."

**Trazabilidad**: RF-01, RF-02, RF-03 · RN-01, RN-08, RN-09 · HU-01, HU-02 · RNF-06, RNF-07, RNF-08, RNF-10 · Constitución: principios II, IX, XII.

## Clarifications

### Session 2026-11-27

- Q: ¿La eliminación de la cuenta es inmediata o tiene un periodo de gracia? → A: 7 días de gracia; la cuenta queda desactivada, el usuario puede cancelar la eliminación iniciando sesión dentro del plazo y, al vencer, los datos personales se anonimizan.
- Q: ¿Cómo pasa un postulante a estudiante? → A: Libremente desde su perfil, sin aprobación; conserva su historial, se le pide carrera y ciclo, y el cambio queda en el registro de eventos de seguridad.
- Q: ¿Cuál es la edad mínima y cómo se trata a los menores de 14 años? → A: Edad mínima 14 años; de 14 a 17, autodeclaración de autorización del tutor (correo del tutor opcional); menores de 14 no pueden registrarse y reciben un mensaje amable.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Registro del postulante o estudiante con consentimiento (Priority: P1)

Un joven entra al sistema desde su celular, Wari le da la bienvenida y lo guía en pasos cortos: elige si es **postulante** o **estudiante**, escribe su correo y una contraseña, indica su año de nacimiento y acepta los términos de uso y la política de privacidad. Debe tener al menos 14 años; si tiene de 14 a 17, además declara que cuenta con la autorización de su padre, madre o tutor (y, si quiere, escribe el correo del tutor). Al terminar, su sesión queda iniciada y llega a su pantalla de inicio.

**Why this priority**: Sin cuentas no existe ninguna otra funcionalidad (exploración, recomendaciones, historial). Además, el consentimiento es un requisito legal previo a recolectar cualquier dato (Ley N.° 29733).

**Independent Test**: Desde un celular, crear una cuenta nueva de postulante menor de edad y otra de estudiante mayor de edad; verificar que ambas llegan a su inicio con la sesión iniciada y que cada cuenta tiene registrado qué versión de los documentos aceptó y cuándo.

**Acceptance Scenarios**:

1. **Given** un visitante sin cuenta, **When** completa los pasos con un correo nuevo, una contraseña válida, su rol, su año de nacimiento (mayor de edad) y acepta términos y privacidad, **Then** la cuenta se crea con ese rol, queda asociada a la UNSCH, se registra el consentimiento con la versión y la fecha y hora, y entra a su inicio con la sesión iniciada.
2. **Given** un visitante cuyo año de nacimiento indica que tiene de 14 a 17 años, **When** intenta terminar el registro sin marcar la declaración de autorización del tutor, **Then** el sistema no crea la cuenta y le explica de forma amable que necesita esa autorización.
3. **Given** un visitante de 14 a 17 años, **When** marca la declaración del tutor y opcionalmente escribe el correo del tutor, **Then** la cuenta se crea y se registra también el consentimiento del tutor (versión, fecha y, si se dio, el correo del tutor).
4. **Given** un visitante cuyo año de nacimiento indica que tiene menos de 14 años, **When** intenta continuar, **Then** no se crea la cuenta ni se guarda ningún dato, y Wari le explica con amabilidad que podrá registrarse cuando cumpla 14 años.
5. **Given** un visitante, **When** intenta continuar sin aceptar los términos o la política de privacidad, **Then** no puede terminar el registro y se le indica qué falta.
6. **Given** un correo que ya tiene cuenta, **When** alguien intenta registrarse con ese correo (sin importar mayúsculas o espacios), **Then** el registro no se completa y se muestra un mensaje claro que lo invita a iniciar sesión.
7. **Given** una contraseña de menos de 8 caracteres, o sin letras, o sin números, **When** el visitante intenta continuar, **Then** se le muestra en el mismo paso qué regla no se cumple, antes de enviar el formulario.
8. **Given** el formulario de registro, **When** el visitante lo recorre, **Then** en ningún momento se le pide DNI, dirección ni teléfono.

---

### User Story 2 - Inicio y cierre de sesión seguros (Priority: P1)

Un usuario registrado (de cualquier rol) inicia sesión con su correo y contraseña y llega al inicio que corresponde a su rol. Mientras usa el sistema su sesión se mantiene activa sin pedirle la contraseña de nuevo; cuando cierra sesión, esa sesión deja de servir. Si se equivoca de credenciales recibe un mensaje genérico, y tras varios intentos fallidos seguidos los intentos desde ese origen se bloquean temporalmente.

**Why this priority**: Es el segundo pilar del acceso: sin él, el usuario que ya se registró no puede volver a sus resultados. La protección frente a ataques de fuerza bruta es un requisito de seguridad (RNF-06, RNF-07).

**Independent Test**: Con una cuenta existente, iniciar sesión, navegar más tiempo que la vigencia de la credencial de corta duración sin que se pida la contraseña, cerrar sesión y verificar que la sesión anterior ya no da acceso; luego fallar 5 veces seguidas desde un dispositivo y comprobar el bloqueo temporal en ese dispositivo, mientras el titular sigue pudiendo ingresar desde el suyo.

**Acceptance Scenarios**:

1. **Given** un usuario activo, **When** ingresa su correo y contraseña correctos, **Then** entra al inicio de su rol.
2. **Given** un correo inexistente o una contraseña incorrecta, **When** se intenta iniciar sesión, **Then** se muestra el mismo mensaje genérico en ambos casos ("El correo o la contraseña no coinciden") y el tiempo de respuesta no permite distinguir un caso del otro.
3. **Given** una sesión iniciada, **When** el usuario sigue usando el sistema durante más de 15 minutos, **Then** la sesión se renueva automáticamente sin pedirle la contraseña.
4. **Given** una sesión iniciada, **When** el usuario cierra sesión, **Then** esa sesión queda invalidada y cualquier intento de reutilizarla es rechazado y lleva a la pantalla de inicio de sesión.
5. **Given** 5 intentos fallidos seguidos con un mismo correo desde un mismo origen, **When** se hace un sexto intento con ese correo desde ese origen (aunque sea correcto), **Then** se rechaza durante 15 minutos con un mensaje amable que indica cuándo puede volver a intentarlo.
6. **Given** una cuenta suspendida o anonimizada, **When** se intenta iniciar sesión con sus credenciales, **Then** el acceso se rechaza; en el caso de suspensión se informa que la cuenta está suspendida y a quién acudir.
7. **Given** un usuario con sesión iniciada en dos dispositivos, **When** cierra sesión en uno, **Then** la sesión del otro dispositivo sigue activa.
8. **Given** un atacante que falla repetidamente con el correo de un usuario desde otro origen, **When** el titular inicia sesión desde su propio origen con la contraseña correcta, **Then** entra sin bloqueo (como máximo con un retraso de 2 segundos si el correo está bajo un ataque masivo).

---

### User Story 3 - Acceso restringido por rol (Priority: P1)

Cada usuario solo ve y usa las pantallas y datos de su rol: postulante, estudiante, orientador o administrador. Nadie puede ver ni modificar los datos personales de otro usuario, salvo el administrador en las funciones de gestión de usuarios descritas en esta especificación.

**Why this priority**: Es una garantía transversal de seguridad y privacidad; si falla, cualquier funcionalidad posterior expone datos de menores de edad.

**Independent Test**: Con una cuenta de cada rol, intentar abrir las pantallas y acciones de los otros roles y consultar o editar el perfil de otro usuario; todas las solicitudes deben ser rechazadas.

**Acceptance Scenarios**:

1. **Given** un postulante con sesión iniciada, **When** intenta entrar a una pantalla o acción de administrador u orientador (incluso escribiendo la dirección directamente), **Then** el acceso se rechaza y se le muestra un aviso de que no tiene permiso, sin revelar datos.
2. **Given** un usuario A, **When** intenta consultar o modificar el perfil, consentimiento o cuenta del usuario B, **Then** la solicitud se rechaza.
3. **Given** un visitante sin sesión, **When** intenta abrir cualquier pantalla privada, **Then** se le lleva al inicio de sesión y, tras ingresar, vuelve a la pantalla que intentaba abrir si su rol lo permite.
4. **Given** un usuario cuyo rol cambia o cuya cuenta se suspende, **When** intenta seguir usando una sesión abierta, **Then** el cambio se aplica a más tardar en 15 minutos.

---

### User Story 4 - Completar y editar el perfil (Priority: P2)

Después de registrarse, el postulante completa su perfil con nombres, apellidos y colegio de procedencia; el estudiante, con nombres, apellidos, carrera y ciclo. Ambos indican sus preferencias. Puede guardar el perfil a medias, salir y completarlo después, y editarlo cuando quiera.

**Why this priority**: Mejora la personalización de las funcionalidades siguientes, pero el usuario puede empezar a usar el sistema sin un perfil completo.

**Independent Test**: Con una cuenta recién creada, guardar solo los nombres, cerrar sesión, volver a entrar y verificar que el dato se conservó; luego completar el resto y editarlo.

**Acceptance Scenarios**:

1. **Given** un postulante sin perfil, **When** guarda solo sus nombres, **Then** el dato se conserva y el perfil se muestra como incompleto, indicando qué falta.
2. **Given** un estudiante, **When** abre su perfil, **Then** se le piden carrera (elegida de la lista de carreras de su universidad) y ciclo (del 1 al 12), y no colegio de procedencia.
3. **Given** un postulante, **When** abre su perfil, **Then** se le pide el colegio de procedencia, y no carrera ni ciclo.
4. **Given** un usuario con perfil, **When** cambia sus preferencias y guarda, **Then** los cambios se reflejan de inmediato la próxima vez que abre su perfil.
5. **Given** un postulante con perfil e historial, **When** elige "Ya ingresé, ahora soy estudiante" y confirma, **Then** su rol pasa a estudiante sin aprobación, conserva su historial, se le piden carrera y ciclo, y el cambio queda registrado.
6. **Given** un dato inválido (por ejemplo, ciclo 15 o nombres vacíos con solo espacios), **When** intenta guardar, **Then** se le indica el problema en el campo y no se pierden los demás datos escritos.

---

### User Story 5 - Gestión de usuarios por el administrador (Priority: P2)

El administrador lista los usuarios de su universidad con búsqueda y paginación, crea cuentas de orientador y de administrador, y suspende o reactiva cuentas. Al instalar el sistema existe un administrador inicial.

**Why this priority**: Es necesaria para incorporar orientadores y moderar cuentas, pero no bloquea el flujo principal del postulante.

**Independent Test**: Con el administrador inicial, crear un orientador, buscarlo en el listado, suspenderlo, verificar que no puede iniciar sesión, reactivarlo y verificar que vuelve a entrar.

**Acceptance Scenarios**:

1. **Given** el sistema recién instalado, **When** se inicia por primera vez, **Then** existe exactamente un administrador inicial de la UNSCH, con credenciales definidas en la instalación, que debe cambiar su contraseña en el primer inicio de sesión.
2. **Given** un administrador, **When** abre el listado de usuarios, **Then** ve los usuarios de su universidad en páginas de 20, con correo, nombre, rol, estado y fecha de registro, y puede buscar por correo o nombre y filtrar por rol y estado.
3. **Given** un administrador, **When** crea una cuenta de orientador o administrador con correo y contraseña inicial, **Then** la cuenta queda activa y su titular debe cambiar la contraseña en su primer inicio de sesión.
4. **Given** el formulario público de registro, **When** alguien intenta registrarse como orientador o administrador (incluso manipulando la solicitud), **Then** el registro se rechaza.
5. **Given** un administrador, **When** suspende una cuenta, **Then** esa cuenta no puede iniciar sesión y sus sesiones abiertas dejan de funcionar en un máximo de 15 minutos; al reactivarla, vuelve a poder iniciar sesión.
6. **Given** un administrador, **When** intenta suspenderse a sí mismo o suspender al último administrador activo, **Then** la acción se rechaza con una explicación.

---

### User Story 6 - Eliminación de la cuenta (Priority: P3)

El usuario puede solicitar desde "Mi cuenta" la eliminación de su cuenta. Tras confirmar con su contraseña, la cuenta queda desactivada durante 7 días de gracia, en los que puede arrepentirse iniciando sesión. Al vencer el plazo, sus datos personales se anonimizan de forma definitiva.

**Why this priority**: Es un derecho del titular de los datos (RN-09, Ley N.° 29733), pero se usa con poca frecuencia y no bloquea el resto.

**Independent Test**: Crear dos cuentas con perfil completo y solicitar la eliminación de ambas. En una, iniciar sesión dentro de los 7 días y cancelar la eliminación: la cuenta vuelve intacta. En la otra, dejar vencer el plazo y verificar que no puede iniciar sesión, que el correo queda libre para un nuevo registro y que el administrador ya no ve sus datos personales.

**Acceptance Scenarios**:

1. **Given** un usuario con sesión iniciada, **When** solicita eliminar su cuenta, **Then** se le explica qué se borrará, que tiene 7 días para arrepentirse y se le pide confirmar con su contraseña.
2. **Given** la confirmación correcta, **When** se procesa la solicitud, **Then** la cuenta pasa a estado "pendiente de eliminación", se cierran todas sus sesiones, deja de aparecer como activa ante otros usuarios y sale del sistema con un mensaje que indica la fecha en que se eliminarán sus datos.
3. **Given** una cuenta pendiente de eliminación dentro del plazo de 7 días, **When** su titular inicia sesión con sus credenciales, **Then** se le ofrece cancelar la eliminación; si la cancela, la cuenta vuelve a estar activa con todos sus datos, y si no, no puede usar el sistema.
4. **Given** una cuenta pendiente de eliminación, **When** vence el plazo de 7 días, **Then** se anonimizan de forma definitiva sus datos personales (correo, nombres, apellidos, año de nacimiento, colegio, preferencias, correo del tutor) y ya no puede iniciar sesión.
5. **Given** una cuenta pendiente de eliminación, **When** alguien intenta registrarse con el mismo correo, **Then** se le indica que ese correo tiene una eliminación en curso y que puede iniciar sesión para cancelarla.
6. **Given** una cuenta ya anonimizada, **When** alguien se registra con el mismo correo, **Then** se crea una cuenta nueva sin relación con la anterior.
7. **Given** una cuenta anonimizada, **When** se consulta el registro de consentimientos, **Then** se conserva la constancia de qué versión se aceptó y cuándo, sin datos que identifiquen a la persona.
8. **Given** el último administrador activo, **When** intenta eliminar su cuenta, **Then** la acción se rechaza con una explicación.

---

### Edge Cases

- **Año de nacimiento límite**: quien cumple 18 en el año en curso se considera mayor de edad (se calcula con el año actual menos el año de nacimiento). Se rechazan años que impliquen menos de 14 o más de 100 años. Como solo se guarda el año, quien cumple 14 en el año en curso ya puede registrarse.
- **Correo con mayúsculas o espacios**: se normaliza (sin espacios, en minúsculas) antes de comprobar que es único y al iniciar sesión.
- **Registro interrumpido**: si el joven cierra la app a mitad del registro, no se crea ninguna cuenta ni se guarda ningún dato; al volver empieza de nuevo (los datos escritos pueden conservarse solo en su propio dispositivo).
- **Doble envío**: si se pulsa "Crear cuenta" dos veces o dos solicitudes llegan al mismo tiempo con el mismo correo, se crea una sola cuenta.
- **Cambio de versión de los documentos**: cuando se publica una nueva versión de los términos o la política, el usuario debe aceptarla en su siguiente ingreso antes de continuar; se registra la nueva aceptación sin borrar las anteriores.
- **Conexión inestable**: si falla la red durante el registro o el inicio de sesión, se muestra un mensaje claro y se puede reintentar sin perder lo escrito.
- **Sesión vencida por inactividad**: tras 7 días sin uso, se pide iniciar sesión de nuevo, con un mensaje amable.
- **Bloqueo por intentos**: hay tres límites, para que un atacante no pueda bloquear a un usuario legítimo de forma indefinida ni probar contraseñas libremente desde muchos orígenes:
  - **correo + origen**: 5 fallos seguidos → bloqueo de 15 minutos solo para ese correo desde ese origen;
  - **origen**: 20 fallos con cualquier correo → bloqueo de 15 minutos para ese origen;
  - **correo desde todos los orígenes**: 50 fallos en 1 hora → **no se bloquea**; cada intento con ese correo tarda 2 segundos más y se registra una alerta de seguridad.
  - Así, quien falla desde otro dispositivo nunca impide que el titular entre desde el suyo.
- **Rol cambiado**: un postulante que ingresa a la universidad cambia su rol a estudiante desde su perfil sin aprobación; conserva su historial, el colegio de procedencia se mantiene guardado y se le piden carrera y ciclo. El rol de orientador o administrador solo lo asigna un administrador.
- **Usuario que intenta cambiarse de universidad**: no está permitido en F01; la universidad se asigna al registrarse.

## Requirements *(mandatory)*

### Functional Requirements

**Registro y consentimiento**

- **FR-001**: El sistema MUST permitir que un visitante cree una cuenta con correo y contraseña eligiendo el rol **postulante** o **estudiante**.
- **FR-002**: El sistema MUST garantizar que cada correo (normalizado) pertenezca a una sola cuenta activa.
- **FR-003**: El sistema MUST exigir contraseñas de al menos 8 caracteres que contengan al menos una letra y al menos un número, y MUST almacenarlas de forma irreversible (nunca en texto legible).
- **FR-004**: El sistema MUST impedir el registro sin la aceptación explícita (casilla no premarcada) de los términos de uso y de la política de privacidad.
- **FR-005**: El sistema MUST registrar, por cada aceptación, el tipo de documento, la versión aceptada, la fecha y hora, y el origen de la solicitud.
- **FR-005a**: El sistema MUST rechazar el registro de personas menores de 14 años (año actual menos año de nacimiento < 14) sin guardar ningún dato suyo.
- **FR-006**: El sistema MUST pedir el año de nacimiento y, si el usuario tiene de 14 a 17 años, MUST exigir la declaración de que cuenta con la autorización de su padre, madre o tutor, registrándola como un consentimiento de tipo tutor; el correo del tutor MUST ser opcional.
- **FR-007**: El sistema MUST NOT pedir ni almacenar DNI, dirección ni teléfono.
- **FR-008**: Los términos de uso y la política de privacidad MUST poder leerse completos antes de aceptarlos y en todo momento desde el sistema, incluso sin sesión.
- **FR-009**: Al publicarse una nueva versión de los términos o de la política, el sistema MUST pedir la nueva aceptación en el siguiente ingreso del usuario antes de dejarlo continuar.
- **FR-010**: Al terminar el registro, el sistema MUST iniciar la sesión automáticamente y llevar al usuario a su inicio.

**Sesión**

- **FR-011**: El sistema MUST permitir iniciar sesión con correo y contraseña a usuarios de los cuatro roles.
- **FR-012**: Ante credenciales incorrectas, el sistema MUST mostrar un mensaje genérico idéntico para correo inexistente y contraseña errónea.
- **FR-013**: La credencial de acceso MUST tener una vigencia corta (15 minutos) y renovarse automáticamente sin pedir la contraseña mientras la sesión siga vigente; la sesión MUST expirar tras 7 días sin uso.
- **FR-014**: Al cerrar sesión, el sistema MUST invalidar esa sesión de forma que no pueda reutilizarse.
- **FR-015**: El sistema MUST aplicar tres límites a los intentos fallidos de inicio de sesión:
  - (a) 5 fallos consecutivos de un mismo correo desde un mismo origen bloquean durante 15 minutos los intentos de ese correo desde ese origen;
  - (b) 20 fallos desde un mismo origen, con cualquier correo, bloquean ese origen durante 15 minutos;
  - (c) 50 fallos de un mismo correo desde cualquier origen en 1 hora **no** bloquean la cuenta: añaden un retraso de 2 segundos a cada intento con ese correo y registran una alerta de seguridad.
  - Los fallos desde otro origen MUST NOT impedir que el titular inicie sesión desde el suyo.
- **FR-016**: El sistema MUST rechazar el inicio de sesión de cuentas suspendidas o anonimizadas y MUST invalidar sus sesiones abiertas en un máximo de 15 minutos. Una cuenta pendiente de eliminación solo puede iniciar sesión para cancelar la eliminación (FR-031a).
- **FR-017**: El sistema MUST registrar los eventos de seguridad (inicio de sesión exitoso y fallido, bloqueo, cierre de sesión, alerta de intentos masivos, cambio de rol, suspensión, reactivación, solicitud y cancelación de eliminación, anonimización) sin incluir contraseñas.

**Roles y acceso**

- **FR-018**: El sistema MUST manejar cuatro roles: postulante, estudiante, orientador y administrador; cada usuario tiene un único rol principal (RN-01).
- **FR-019**: Solo un administrador MUST poder crear cuentas de orientador o de administrador; el registro público MUST rechazar esos roles.
- **FR-020**: El sistema MUST restringir cada pantalla y cada acción a los roles autorizados y MUST rechazar los intentos de acceso no autorizados, incluso si se accede directamente a la dirección o a la acción.
- **FR-021**: Un usuario MUST poder consultar y modificar solo sus propios datos; el administrador puede consultar los datos de cuenta (correo, nombre, rol, estado, fechas) de los usuarios de su universidad, pero no sus preferencias ni datos de orientación.
- **FR-022**: Al instalar el sistema MUST crearse un administrador inicial de la UNSCH, que debe cambiar su contraseña en su primer inicio de sesión.
- **FR-023**: Un postulante MUST poder cambiar su rol a estudiante desde su perfil, sin aprobación de un administrador; al hacerlo conserva todo su historial, el sistema le pide carrera y ciclo, y el cambio se registra como evento de seguridad. El cambio inverso (estudiante → postulante) no está permitido en F01, y ningún usuario puede asignarse el rol de orientador o administrador.

**Perfil**

- **FR-024**: El sistema MUST permitir a postulantes y estudiantes completar y editar su perfil: nombres y apellidos; colegio de procedencia (postulante); carrera, elegida del catálogo de su universidad, y ciclo del 1 al 12 (estudiante); y preferencias.
- **FR-025**: Las preferencias MUST incluir, como mínimo, la modalidad de estudio preferida, la ubicación o sede preferida y si desea recibir notificaciones.
- **FR-026**: El sistema MUST permitir guardar el perfil de forma parcial y MUST indicar qué campos faltan para completarlo.
- **FR-027**: El sistema MUST validar cada campo del perfil e indicar los errores junto al campo, sin descartar lo demás que el usuario escribió.

**Gestión de usuarios**

- **FR-028**: El administrador MUST poder listar los usuarios de su universidad en páginas de 20, buscar por correo o nombre y filtrar por rol y estado.
- **FR-029**: El administrador MUST poder suspender y reactivar cuentas; MUST NOT poder suspenderse a sí mismo ni dejar a la universidad sin ningún administrador activo.

**Eliminación de cuenta**

- **FR-030**: El usuario MUST poder solicitar la eliminación de su cuenta desde "Mi cuenta", confirmándola con su contraseña.
- **FR-031**: Al confirmarse la solicitud, el sistema MUST pasar la cuenta a estado "pendiente de eliminación", cerrar todas sus sesiones e impedir su uso, durante un periodo de gracia de 7 días (configurable sin cambios de código).
- **FR-031a**: Durante el periodo de gracia, el titular MUST poder cancelar la eliminación iniciando sesión con sus credenciales; al cancelarla, la cuenta vuelve a estado activo con todos sus datos.
- **FR-031b**: Al vencer el periodo de gracia, el sistema MUST anonimizar de forma definitiva todos los datos personales de la cuenta, sin intervención manual, y liberar el correo para un nuevo registro. El correo MUST seguir reservado mientras dure el periodo de gracia.
- **FR-032**: El sistema MUST conservar la constancia de los consentimientos otorgados por una cuenta anonimizada, desvinculada de cualquier dato que identifique a la persona.

**Multi-universidad**

- **FR-033**: Todo usuario MUST pertenecer a una universidad; en F01 todos los registros se asignan a la UNSCH.
- **FR-034**: Un administrador MUST ver y gestionar solo los usuarios de su propia universidad.

**Experiencia**

- **FR-035**: La interfaz MUST estar en español, diseñada primero para celular, con el estilo de DESIGN.md (Ruta Wari): registro en pasos cortos, Wari dando la bienvenida, botones grandes y mensajes de error claros y amables que expliquen cómo resolver el problema.
- **FR-036**: Toda pantalla que dependa de datos del servidor MUST mostrar explícitamente sus estados de carga, error y vacío.
- **FR-037**: Las pantallas de esta funcionalidad MUST cumplir el nivel AA de WCAG 2.1 (contraste, foco visible, etiquetas en los campos, errores anunciados a lectores de pantalla).

### Key Entities

- **Universidad**: institución a la que pertenece cada usuario (inicialmente la UNSCH). Raíz de la separación entre universidades.
- **Usuario (cuenta)**: correo único, credencial protegida, rol (postulante, estudiante, orientador o administrador), estado (activa, suspendida, pendiente de eliminación o anonimizada), fecha programada de anonimización (si está pendiente de eliminación), universidad, indicador de si debe cambiar su contraseña, último acceso, fechas de registro y de eliminación.
- **Perfil**: datos del usuario que lo describen: nombres, apellidos, año de nacimiento, colegio de procedencia (postulante), carrera y ciclo (estudiante) y preferencias. Puede estar incompleto.
- **Consentimiento**: constancia de aceptación de un documento: tipo (términos, privacidad o tutor), versión, fecha y hora, origen y, para el tipo tutor, el correo opcional del tutor.
- **Documento legal**: términos de uso y política de privacidad, cada uno con versión vigente y fecha de publicación.
- **Sesión**: autorización de acceso de un usuario en un dispositivo, con vencimiento y posibilidad de ser invalidada al cerrar sesión, suspender o eliminar la cuenta.
- **Evento de seguridad**: registro de acciones sensibles (inicios de sesión, bloqueos, suspensiones, eliminaciones) con fecha, usuario y origen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un postulante completa el registro y llega a su inicio en menos de 2 minutos desde un celular, en al menos el 90 % de las pruebas con usuarios.
- **SC-002**: Al menos el 90 % de los participantes en pruebas de usabilidad completa el registro en su primer intento sin ayuda.
- **SC-003**: El 100 % de las cuentas existentes tiene registrado el consentimiento de términos y privacidad con versión y fecha, y el 100 % de las cuentas de menores de edad tiene además el consentimiento de tutor.
- **SC-004**: El 0 % de los intentos de acceder a datos de otro usuario o a funciones de otro rol tiene éxito en las pruebas de acceso que cubren todas las pantallas y acciones de F01 con los cuatro roles.
- **SC-005**: Tras 5 intentos fallidos seguidos con un correo desde un origen, el 100 % de los intentos siguientes de ese correo desde ese origen se rechaza durante 15 minutos. Además, en el 100 % de las pruebas el titular puede entrar desde su propio origen mientras otro origen está bloqueado.
- **SC-006**: Un usuario activo puede usar el sistema durante al menos 1 hora seguida sin que se le vuelva a pedir la contraseña.
- **SC-007**: Después de cerrar sesión, el 100 % de los intentos de reutilizar esa sesión es rechazado.
- **SC-008**: Al vencer el periodo de gracia de 7 días, el 100 % de las cuentas pendientes de eliminación queda anonimizado en menos de 24 horas, y ningún dato personal de esa persona puede encontrarse en el sistema en uso (las copias de respaldo se depuran según su ciclo de rotación).
- **SC-009**: El registro y el inicio de sesión responden en menos de 1 segundo para el usuario en el 95 % de los casos con 500 usuarios simultáneos en temporada de admisión.
- **SC-010**: Las pantallas de registro, inicio de sesión y perfil obtienen una puntuación de accesibilidad de al menos 90 en una auditoría automatizada.

## Assumptions

- **Fuera de alcance de F01**: recuperación de contraseña por correo, verificación del correo (ambas se harán con el módulo de notificaciones, F10), inicio de sesión con Google, la exploración guiada, la selección de intereses y habilidades del perfil (se incorporará con la exploración guiada y el seguimiento de intereses) y la gestión de varias universidades (F12).
- Mientras no exista la recuperación por correo, un usuario que olvida su contraseña acude al administrador, quien puede asignarle una contraseña temporal que deberá cambiar en su siguiente ingreso.
- El usuario puede cambiar su propia contraseña desde "Mi cuenta" indicando la contraseña actual.
- La lista de carreras para el perfil del estudiante proviene del catálogo de la UNSCH (F02); hasta que exista, se carga una lista inicial con las carreras de la UNSCH.
- El texto de los términos de uso y de la política de privacidad lo redacta y aprueba la universidad; el sistema solo los publica, versiona y registra su aceptación. Se carga una primera versión al instalar.
- Los valores de seguridad (15 minutos de vigencia de la credencial corta, 7 días de inactividad, duración máxima de 30 días por sesión aunque el usuario esté activo (después se pide la contraseña de nuevo), límites de 5, 20 y 50 intentos, 15 minutos de bloqueo y 2 segundos de retraso, páginas de 20 usuarios) son valores por defecto razonables y configurables sin cambios de código.
- La declaración del tutor es una declaración del propio usuario; F01 no verifica la identidad del tutor ni envía correos al tutor.
- La eliminación de la cuenta tiene un periodo de gracia de 7 días antes de la anonimización definitiva; las copias de respaldo se depuran en su ciclo normal de rotación.
- Los usuarios acceden mayoritariamente desde un navegador moderno en el celular, con conexión 4G o variable.
