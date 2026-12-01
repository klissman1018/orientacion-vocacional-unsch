# Feature Specification: F02 · Infraestructura y despliegue

**Feature Branch**: `002-infra-despliegue`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "Funcionalidad 002 · Infraestructura y despliegue del Sistema de Orientación Vocacional UNSCH. Referencias: constitución v1.1.0, docs/02-arquitectura-alto-nivel.md (secciones 5 a 9), docs/seguridad-dependencias.md y specs/001-auth-roles-consent (quickstart §4.3 para la prueba de 500 usuarios). Dominio impulsov.com (Cloudflare Registrar): producción impulsov.com (www redirige al dominio raíz) y api.impulsov.com; staging staging.impulsov.com y api-staging.impulsov.com. Dos entornos solo por HTTPS; despliegue continuo merge a main → staging → migraciones → smoke → producción, sin cambiar producción si algo falla; API con ≥ 2 réplicas, worker separado, PostgreSQL y Redis administrados; DNS, proxy, SSL estricto, HSTS, WAF, límite de peticiones en /api/v1/auth y reglas de caché según docs/02 §7; frontend en la CDN; respaldos diarios fuera del proveedor con prueba de restauración (RPO 24 h, RTO 4 h); secretos solo en los gestores de cada plataforma; salud, logs, errores y aviso de caída; prueba de carga de 500 usuarios en staging. Costo de 5 a 10 USD al mes además del dominio; sin Kubernetes ni varias regiones."

**Trazabilidad**: docs/02 §5–§9 (entornos, escalabilidad, caché en dos niveles, DNS/CDN, CI/CD) · RNF-01, RNF-02, RNF-03, RNF-04, RNF-06, RNF-11, RNF-14 · Constitución v1.1.0: principios IV, VI, VII, IX, X y flujo de trabajo · F01: SC-009 (carga), quickstart §4.3, T166 (la sesión de usabilidad se hace en staging).

## Clarifications

### Session 2026-11-29

- Q: ¿Dónde se guardan los respaldos fuera del proveedor de la base? → A: En un bucket privado de Cloudflare R2 dedicado a respaldos. R2 entra en el alcance de F02 solo para eso, no para archivos de usuarios.
- Q: ¿Staging está siempre encendido? → A: No. Staging MUST poder dormir cuando no se usa para reducir costos, y despertar solo al recibir tráfico o un despliegue.
- Q: ¿Staging puede contener datos reales de producción, por ejemplo durante el ensayo de restauración? → A: No. Staging solo tiene datos sintéticos. El ensayo restaura en una base temporal privada, se verifica con consultas y con una API temporal no pública, y después se borra.
- Q: Si la topología exigida no cabe en 10 USD al mes, ¿qué se prioriza? → A: Se mantiene la topología (2 réplicas, worker separado y servicios administrados). El objetivo sigue siendo de 5 a 10 USD, con un techo aceptado de 15 USD al mes y una alerta de gasto al llegar a 10 USD.
- Q: Si la comprobación posterior al despliegue en producción falla, ¿qué ocurre? → A: Se revierten automáticamente la API, el worker y el frontend a la versión anterior, sin revertir las migraciones (son compatibles hacia atrás), y se avisa al equipo.
- Q: ¿Qué limita el borde en `/api/v1/auth/*`, si muchos jóvenes comparten IP (CGNAT de las operadoras, wifi del colegio)? → A: Solo los `POST` de inicio de sesión, registro y cambio de contraseña, con un umbral alto contra inundaciones (del orden de 300 por minuto por IP). `sesion` y `refresh` quedan fuera; la protección fina contra la fuerza bruta sigue en la API (F01).

**Actores**:
- **Usuarios finales** (postulantes, estudiantes, orientadores y administradores de F01): usan el sistema en `impulsov.com`.
- **Equipo de desarrollo**: integra cambios a `main` y necesita que lleguen solos a producción.
- **Responsable de operación** (del mismo equipo): recibe los avisos, consulta logs y errores, ejecuta restauraciones y rota secretos.
- **Participantes de la sesión de usabilidad** (T166): usan `staging.impulsov.com` desde su propio celular.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El sistema está en línea en su dominio, solo por HTTPS (Priority: P1)

Un postulante de Ayacucho escribe `impulsov.com` (o `www.impulsov.com`, o `http://impulsov.com`) en su celular y llega siempre a `https://impulsov.com`, con el candado del navegador. Allí puede registrarse, iniciar sesión, completar su perfil y cerrar sesión exactamente como en F01; la aplicación habla con la API en `https://api.impulsov.com` y la sesión se mantiene entre visitas. El equipo tiene además un entorno de pruebas idéntico en `https://staging.impulsov.com` y `https://api-staging.impulsov.com`, con sus propios datos, donde se hace la sesión de usabilidad y la prueba de carga.

**Why this priority**: Sin un entorno público y seguro el sistema no tiene usuarios. Todo lo demás (despliegue automático, respaldos, monitoreo) protege algo que primero tiene que existir.

**Independent Test**: Desde un celular con datos móviles, abrir las cuatro variantes de la dirección de producción (con y sin `www`, con `http` y `https`) y comprobar que todas terminan en `https://impulsov.com`; registrarse, cerrar la pestaña, volver y seguir con la sesión iniciada; repetir en staging y comprobar que la cuenta de staging no existe en producción.

**Acceptance Scenarios**:

1. **Given** el dominio configurado, **When** alguien abre `http://impulsov.com`, `http://www.impulsov.com` o `https://www.impulsov.com`, **Then** llega con una redirección permanente a `https://impulsov.com` conservando la ruta (por ejemplo, `/ingresar`).
2. **Given** un postulante en `https://impulsov.com`, **When** se registra e inicia sesión, **Then** el flujo de F01 funciona completo, incluida la renovación silenciosa de la sesión (la cookie de sesión llega a la API).
3. **Given** cualquier dirección de los dos entornos, **When** se intenta abrir por HTTP, **Then** se redirige a HTTPS y nunca se sirve contenido sin cifrar.
4. **Given** un usuario con sesión iniciada en staging, **When** abre producción, **Then** no tiene sesión allí, y una sesión (o token) de un entorno no es válida en el otro.
5. **Given** una ruta interna de la aplicación (por ejemplo, `https://impulsov.com/perfil`), **When** se abre directamente o se recarga la página, **Then** se muestra la aplicación (no un error 404 del servidor).
6. **Given** el entorno de staging, **When** un buscador lo rastrea, **Then** se le indica que no lo indexe; la interfaz de staging muestra de forma visible que es un entorno de pruebas.

---

### User Story 2 - Un merge a `main` llega solo a producción, o no llega (Priority: P1)

Un integrante del equipo hace merge de un Pull Request a `main`. Sin tocar nada más, la nueva versión se publica en staging, se aplican allí las migraciones de base de datos y se ejecuta una prueba rápida de humo (salud de la API y del worker, página principal, catálogo público, registro e inicio de sesión de una cuenta de prueba). Si todo pasa, la misma versión se publica en producción con sus migraciones y se vuelve a comprobar la salud. Si cualquier paso falla, producción sigue sirviendo la versión anterior y el equipo recibe el aviso con el paso que falló.

**Why this priority**: Es lo que permite entregar F03 y siguientes sin trabajo manual ni riesgo de dejar producción a medias; la constitución exige dos entornos con despliegue automático.

**Independent Test**: Hacer merge de un cambio visible y medir el tiempo hasta verlo en `impulsov.com`; luego hacer merge de un cambio que rompa la prueba de humo y comprobar que producción sigue mostrando la versión anterior y que llegó el aviso.

**Acceptance Scenarios**:

1. **Given** un PR con la CI en verde, **When** se hace merge a `main`, **Then** la nueva versión está en producción en menos de 15 minutos sin intervención manual.
2. **Given** un despliegue a staging que falla (build, migración, arranque o prueba de humo), **When** termina el proceso, **Then** producción no cambió (ni código, ni frontend, ni esquema de base de datos) y el equipo recibe un aviso con el paso fallido.
3. **Given** que staging pasó, **When** la nueva versión de la API en producción no supera su chequeo de salud, **Then** las réplicas anteriores siguen atendiendo y no hay corte para los usuarios.
4. **Given** que la nueva versión ya atiende en producción, **When** falla la comprobación de solo lectura posterior al despliegue (aplicación, catálogo o salud del worker), **Then** la API, el worker y el frontend vuelven solos a la versión anterior, las migraciones aplicadas se conservan y el equipo recibe el aviso.
5. **Given** un despliegue en curso, **When** se hace otro merge a `main`, **Then** los despliegues no se mezclan: corren en orden y las migraciones nunca se ejecutan en paralelo sobre la misma base.
6. **Given** una versión en producción con un defecto detectado después, **When** el equipo decide volver atrás, **Then** puede restaurar la versión anterior de la API, el worker y el frontend en menos de 10 minutos siguiendo un procedimiento documentado.
7. **Given** un despliegue a producción, **When** cambia la API y el frontend, **Then** el frontend nuevo no queda publicado apuntando a una API que aún no tiene los cambios que necesita.

---

### User Story 3 - El sistema aguanta la temporada de admisión (Priority: P1)

Durante la temporada de admisión 500 jóvenes usan el sistema al mismo tiempo: se registran, inician sesión, consultan sus datos y el catálogo de carreras. Las respuestas siguen siendo rápidas, casi ninguna falla, y si una réplica de la API se cae, las demás siguen atendiendo. Los archivos de la aplicación y el catálogo público se entregan desde la red de distribución, cerca del usuario, sin cargar la API.

**Why this priority**: Es la meta de capacidad de la constitución (principio IV) y el criterio SC-009 de F01, que quedó pendiente de medir tras el despliegue (quickstart §4.3).

**Independent Test**: Ejecutar la prueba de carga de F01 (`tests/k6/auth.js`) con 500 usuarios virtuales contra staging configurado como producción, registrar p95 por tipo de operación y tasa de error, y comprobar con las cabeceras de caché que los estáticos y el catálogo salen del borde.

**Acceptance Scenarios**:

1. **Given** staging con la misma capacidad que producción, **When** 500 usuarios virtuales ejecutan el escenario de F01, **Then** el p95 es < 500 ms en las operaciones sin hash de contraseña y < 1 s en registro, inicio de sesión y cambio de contraseña, con menos del 1 % de errores.
2. **Given** producción, **When** se detiene una réplica de la API, **Then** las peticiones siguen respondiéndose con las réplicas restantes, sin que los usuarios pierdan su sesión.
3. **Given** un archivo estático versionado de la aplicación ya pedido una vez, **When** se pide de nuevo desde otro dispositivo, **Then** se sirve desde la caché del borde y se declara inmutable.
4. **Given** el catálogo público (`/api/v1/carreras/opciones`) o los documentos legales vigentes, **When** se piden repetidamente, **Then** la mayoría de las respuestas sale de la caché del borde durante su tiempo de vida.
5. **Given** cualquier respuesta con datos personales o que dependa de la sesión (perfil, sesión, administración, refresh), **When** pasa por el borde, **Then** nunca se guarda en caché, ni siquiera si la respuesta trae un error.
6. **Given** un despliegue nuevo del frontend, **When** un usuario recarga, **Then** recibe la página principal nueva (la página de entrada nunca se sirve vieja desde la caché).

---

### User Story 4 - El borde de red frena el abuso (Priority: P2)

Un atacante intenta adivinar contraseñas enviando cientos de peticiones por minuto a `api.impulsov.com/api/v1/auth/...`, o envía peticiones con patrones de ataque conocidos (inyección SQL, scripts). El borde de red las bloquea o las limita antes de que lleguen a la API, mientras los usuarios legítimos siguen entrando con normalidad. La API solo acepta tráfico que llega a través del borde.

**Why this priority**: Complementa las defensas de F01 (bloqueo por intentos y límite por IP en la API). Es exigido por la constitución (WAF y SSL estricto), pero la API ya tiene protección propia, por eso va después del despliegue y la capacidad.

**Independent Test**: Desde una sola IP, superar el límite de peticiones `POST` de inicio de sesión, registro o cambio de contraseña y comprobar la respuesta 429 del borde; enviar una petición con un patrón de inyección y comprobar que se bloquea; pasar una prueba pública de SSL y obtener A o superior.

**Acceptance Scenarios**:

1. **Given** una IP que supera el límite del borde (del orden de 300 `POST` por minuto a inicio de sesión, registro o cambio de contraseña), **When** envía la siguiente, **Then** el borde responde 429 sin que la petición llegue a la API, y la IP vuelve a ser atendida cuando pasa la ventana.
2. **Given** una petición con un patrón de ataque cubierto por las reglas administradas del firewall de aplicaciones, **When** llega al borde, **Then** se bloquea y queda registrada.
3. **Given** los dominios públicos, **When** se evalúan con una prueba pública de configuración SSL/TLS, **Then** obtienen calificación A o superior, con TLS 1.2 como mínimo y HSTS activo.
4. **Given** la conexión entre el borde y los servidores de origen, **When** se inspecciona, **Then** va cifrada y el borde valida el certificado del origen (modo estricto).
5. **Given** la dirección directa del proveedor de la API (sin pasar por el borde), **When** alguien la usa, **Then** no recibe servicio o recibe solo el chequeo de salud.
6. **Given** el uso normal de la aplicación por una familia o un colegio que comparte IP (varios jóvenes registrándose desde el mismo wifi), **When** usan el sistema a la vez, **Then** el límite del borde no los bloquea en un uso razonable (un aula de 40 estudiantes registrándose en la misma clase).

---

### User Story 5 - Los datos se pueden recuperar (Priority: P2)

Cada día se guarda automáticamente una copia de la base de datos de producción en un almacenamiento de otro proveedor, cifrada. Si la base se corrompe o se borra por error, el responsable de operación la restaura siguiendo un procedimiento escrito y el sistema vuelve a funcionar con, como máximo, los datos del día anterior perdidos, en menos de 4 horas. El procedimiento se ensayó al menos una vez antes de dar F02 por terminada.

**Why this priority**: El sistema guarda datos personales de menores (Ley N.° 29733); perderlos o no poder recuperarlos es grave, pero es un riesgo de baja frecuencia frente a no estar en línea.

**Independent Test**: Tomar el respaldo más reciente, restaurarlo en una base temporal privada y vacía, levantar contra ella una API temporal no pública y comprobar con consultas y con la API que las cuentas, perfiles y consentimientos están; medir el tiempo total y borrar la base temporal al terminar.

**Acceptance Scenarios**:

1. **Given** producción en marcha, **When** pasa un día, **Then** existe un respaldo nuevo de la base fuera del proveedor de la base de datos, y el más antiguo que supera el plazo de retención se elimina.
2. **Given** que el respaldo diario falla, **When** termina el intento, **Then** el responsable recibe un aviso el mismo día.
3. **Given** un respaldo, **When** se ensaya la restauración en una base temporal privada, **Then** el sistema funciona con esos datos, la base temporal se borra al terminar y el ensayo queda registrado con su duración (≤ 4 h) y la antigüedad de los datos recuperados (≤ 24 h).
4. **Given** el almacenamiento de respaldos, **When** alguien sin las credenciales de operación intenta leerlo, **Then** no puede; los respaldos están cifrados y no son públicos.
5. **Given** una restauración desde un respaldo de ayer, **When** el sistema vuelve a funcionar, **Then** las cuentas que pidieron su eliminación o fueron anonimizadas después de ese respaldo vuelven a quedar eliminadas o anonimizadas (no se "resucitan" datos personales que el usuario pidió borrar).

---

### User Story 6 - El equipo se entera antes que los usuarios (Priority: P2)

Si el sitio o la API dejan de responder, el responsable recibe un aviso en pocos minutos. Si hay un error no controlado en la API, el worker o el frontend, queda registrado con su contexto (sin datos personales) para diagnosticarlo. Los logs de cada servicio se pueden buscar por identificador de petición y por fecha.

**Why this priority**: Es el principio X de la constitución y lo que permite operar con un equipo pequeño; sin embargo, el sistema funciona sin él, por eso va después de estar en línea y del despliegue.

**Independent Test**: Detener la API de staging y medir cuánto tarda el aviso; provocar un error controlado y encontrarlo en el monitoreo de errores; buscar en los logs una petición por su `requestId`.

**Acceptance Scenarios**:

1. **Given** producción, **When** el sitio o la API dejan de responder (o su salud informa que la base de datos o Redis están caídos) durante más de 3 minutos, **Then** el responsable recibe un aviso por correo en menos de 5 minutos, y otro cuando se recupera.
2. **Given** un error no controlado en la API, el worker o el frontend, **When** ocurre, **Then** aparece en el monitoreo de errores con el entorno, la versión desplegada y el `requestId`, sin correos, contraseñas, tokens ni otros datos personales.
3. **Given** una petición con su `requestId`, **When** el responsable lo busca en los logs, **Then** encuentra todas las líneas de esa petición, aunque la hayan atendido réplicas distintas, durante al menos 7 días.
4. **Given** la página de estado de producción, **When** se consulta, **Then** muestra si la aplicación y la API responden, con la base de datos y Redis incluidos en la salud de la API, y si el worker envía su señal periódica (heartbeat). Staging no se monitorea porque duerme.

---

### User Story 7 - Ningún secreto en el repositorio (Priority: P1)

Todas las credenciales (clave de firma de los tokens, contraseñas de las bases, claves de los proveedores, token de métricas, credenciales del administrador inicial, claves de los respaldos) viven en los gestores de secretos de cada plataforma, distintas para staging y producción. El repositorio solo contiene ejemplos sin valores reales, y una verificación automática impide hacer merge de un cambio que incluya un secreto.

**Why this priority**: Una credencial filtrada en un repositorio expone los datos de los menores; es una condición previa para poner cualquier entorno en línea.

**Independent Test**: Ejecutar un escáner de secretos sobre todo el historial del repositorio (0 hallazgos); abrir un PR de prueba con una clave falsa con formato real y comprobar que la CI lo bloquea; comprobar que staging y producción usan claves distintas.

**Acceptance Scenarios**:

1. **Given** el repositorio completo con su historial, **When** se escanea en busca de secretos, **Then** no hay hallazgos (los valores de prueba de la CI están marcados como no secretos y no sirven fuera de ella).
2. **Given** un PR que agrega algo con forma de credencial, **When** corre la CI, **Then** falla y el PR no se puede fusionar.
3. **Given** los dos entornos, **When** se comparan sus secretos, **Then** ninguno se repite (un token de staging no abre producción).
4. **Given** que hay que rotar un secreto (por ejemplo, la clave de firma de los tokens), **When** el responsable sigue el procedimiento documentado, **Then** lo cambia sin tocar el repositorio, con un efecto conocido y documentado (por ejemplo, todos deben volver a iniciar sesión).
5. **Given** la API en producción, **When** arranca sin un secreto obligatorio o con un valor inseguro, **Then** se niega a arrancar (las reglas de seguridad de configuración de F01, T165) y el despliegue se detiene sin afectar a las réplicas que ya atienden.

---

### User Story 8 - Prueba de carga de 500 usuarios documentada (Priority: P2)

El equipo ejecuta en staging la prueba completa de 500 usuarios simultáneos descrita en el quickstart §4.3 de F01, desde una máquina distinta de los servidores, y deja los resultados documentados: p95 por operación, tasa de error, número de réplicas y recursos usados, con y sin caché del borde para el catálogo. Al terminar, staging vuelve a su configuración normal y se borran las cuentas creadas por la prueba.

**Why this priority**: Cierra el criterio SC-009 de F01 y valida la escalabilidad, pero depende de que staging exista (US1) y se despliegue solo (US2).

**Independent Test**: Revisar el informe de resultados en el repositorio y confirmar que staging volvió al perfil normal (bloqueo por intentos activo) y que no quedan cuentas de la prueba.

**Acceptance Scenarios**:

1. **Given** staging con la capacidad de producción, **When** termina la prueba de 500 usuarios, **Then** el informe registra fecha, versión, p95 de cada operación, tasa de error y si se cumplieron los umbrales.
2. **Given** que algún umbral no se cumple, **When** se analiza, **Then** el informe indica el cuello de botella y el cambio de capacidad que lo corrige, sin bajar el costo de bcrypt (principio IX), y la prueba se repite tras el cambio.
3. **Given** la prueba terminada, **When** se revisa staging, **Then** el perfil especial de carga quedó desactivado y las cuentas `k6-*@prueba.local` se eliminaron.
4. **Given** producción, **When** se planifica la prueba, **Then** nunca se ejecuta contra producción.

---

### Edge Cases

- **Migración que falla a medias en staging**: el proceso se detiene antes de tocar producción; staging queda marcado como fallido hasta el siguiente merge o la corrección manual documentada.
- **Migración que pasa en staging pero falla en producción** (por datos que solo existen allí): producción sigue con la versión anterior del código, que es compatible con el esquema anterior; las migraciones deben ser compatibles hacia atrás con la versión que sigue corriendo durante el despliegue (agregar antes de quitar).
- **Prueba de humo que deja datos**: las cuentas que crea la prueba de humo en staging se identifican (`smoke-*@prueba.local`) y se eliminan al terminar o en la siguiente ejecución; la prueba de humo en producción solo lee (salud, página principal y catálogo), nunca crea cuentas.
- **Caída del proveedor del borde o de la red de distribución**: fuera del alcance de mitigación (una sola región, sin multiproveedor); se documenta como riesgo aceptado.
- **Staging dormido**: la primera petición tras el reposo puede tardar más (arranque en frío); no cuenta como caída ni para la prueba de carga, que se ejecuta con staging ya despierto y precalentado. Durante la sesión de usabilidad (T166) staging se despierta antes de empezar.
- **Usuario en una pestaña abierta durante un despliegue**: si una pantalla diferida de la versión anterior ya no existe, la aplicación se recarga una sola vez con la versión nueva y el usuario conserva su sesión.
- **Respuesta de error en una ruta cacheable** (por ejemplo, el catálogo responde 500): no se guarda en caché del borde.
- **Petición autenticada a una ruta pública cacheable**: la aplicación no envía el token a las rutas públicas. Si alguien envía una petición con `Authorization` a esas rutas, el borde no la guarda en caché.
- **Compromiso de un secreto**: procedimiento de rotación inmediata y, para la clave de firma de tokens, cierre de todas las sesiones.
- **Respaldo restaurado sobre la base equivocada**: el procedimiento restaura siempre en una base nueva y solo después se cambia la conexión; nunca se sobrescribe la base en uso.
- **Costo por encima del presupuesto** (por ejemplo, staging olvidado con la capacidad de la prueba de carga): hay alertas de gasto en cada plataforma con límite mensual.
- **Certificado de origen vencido**: el certificado entre el borde y el origen dura años o se renueva solo; el monitoreo avisa si el borde no puede conectar con el origen.
- **Un colegio entero detrás de una sola IP**: los límites de borde y de la API se calibran para no bloquear un aula registrándose a la vez (ver US4, escenario 6).
- **Dominio `www` en staging** (`www.staging.impulsov.com`): no existe; solo se publican las direcciones de un nivel de subdominio.

## Requirements *(mandatory)*

### Functional Requirements

**Entornos y dominio**

- **FR-001**: El sistema MUST operar en dos entornos en la nube, **staging** y **producción**, con datos, bases, colas y secretos completamente separados.
- **FR-002**: Las direcciones MUST ser: producción `https://impulsov.com` (aplicación) y `https://api.impulsov.com` (API); staging `https://staging.impulsov.com` y `https://api-staging.impulsov.com`. `www.impulsov.com` MUST redirigir permanentemente (301/308) a `https://impulsov.com` conservando ruta y parámetros. No se usan direcciones de más de un nivel de subdominio.
- **FR-003**: Todo el tráfico MUST ser HTTPS; las peticiones HTTP MUST redirigirse a HTTPS.
- **FR-004**: La cookie de sesión de F01 MUST funcionar entre la aplicación y la API de cada entorno, y MUST quedar limitada al host de la API de ese entorno, de modo que una sesión de staging nunca se envíe ni sea válida en producción (y viceversa). Cada entorno MUST aceptar peticiones con credenciales solo desde su propio origen de aplicación.
- **FR-005**: Las rutas internas de la aplicación MUST resolverse a la aplicación al abrirse directamente o recargarse (sin 404 del servidor).
- **FR-006**: Staging MUST indicar a los buscadores que no lo indexen y MUST mostrar de forma visible que es un entorno de pruebas. Producción MUST seguir siendo indexable en sus páginas públicas.

**Despliegue continuo**

- **FR-007**: Cada merge a `main` MUST desencadenar, sin intervención manual, en este orden: construir una única versión (API, worker y frontend) identificada por el commit; desplegarla en staging; aplicar las migraciones pendientes en staging; ejecutar la prueba de humo en staging; y, solo si todo lo anterior pasa, aplicar las migraciones en producción, desplegar en producción y comprobar su salud.
- **FR-008**: Producción MUST recibir exactamente la misma versión construida que se probó en staging (no una reconstrucción distinta).
- **FR-009**: Si cualquier paso falla, el proceso MUST detenerse, producción MUST conservar su versión anterior de código, frontend y esquema, y el equipo MUST recibir un aviso con el paso fallido.
- **FR-010**: El despliegue en producción MUST ser sin corte: las réplicas nuevas solo reciben tráfico al superar su chequeo de salud y las anteriores terminan sus peticiones en curso antes de apagarse.
- **FR-010a**: Tras desplegar en producción MUST ejecutarse una comprobación de solo lectura (página principal, catálogo público y salud de la API y del worker). Si falla, la API, el worker y el frontend MUST volver automáticamente a la versión anterior, sin revertir las migraciones (FR-012), y el equipo MUST recibir un aviso. La versión revertida queda registrada en la ejecución de despliegue.
- **FR-011**: Los despliegues MUST ejecutarse en serie por entorno; dos ejecuciones de migraciones nunca corren a la vez sobre la misma base.
- **FR-012**: Las migraciones MUST ser compatibles hacia atrás con la versión de la API que sigue corriendo durante el despliegue; el procedimiento de contribución MUST documentar esta regla.
- **FR-013**: En cada entorno, el frontend MUST publicarse después de que la API de esa versión esté sana.
- **FR-014**: La prueba de humo MUST comprobar al menos: salud de la API (base de datos y Redis) y del worker; carga de la página principal; catálogo público; y, solo en staging, registro, inicio de sesión, consulta de sesión y cierre de sesión de una cuenta de prueba que se elimina al terminar. En producción la prueba de humo MUST ser de solo lectura.
- **FR-015**: MUST existir un procedimiento documentado para volver a la versión anterior (API, worker y frontend) en menos de 10 minutos, y para ejecutar un despliegue manual de una versión concreta en caso de emergencia.
- **FR-016**: Los PR hacia `main` MUST seguir pasando la CI de F01 (lint, unitarias, integración, build y E2E) antes del merge; el despliegue solo parte de commits que ya pasaron esa CI.

**Escalabilidad y servicios**

- **FR-017**: En producción, la API MUST correr con al menos 2 réplicas sin estado detrás de un balanceador, con chequeo de salud; el worker MUST correr como un servicio separado; PostgreSQL y Redis MUST ser servicios administrados por el proveedor.
- **FR-018**: Staging MUST tener la misma topología (API, worker, PostgreSQL y Redis administrados) y MUST poder ajustarse temporalmente a la capacidad de producción para la prueba de carga; fuera de ella opera con capacidad mínima.
- **FR-018a**: Los servicios de staging MUST poder dormir cuando no reciben tráfico y despertar solos con la primera petición o con un despliegue. El proceso de despliegue MUST despertar staging y esperar a que esté sano antes de migrar y ejecutar la prueba de humo; ese tiempo de arranque cuenta dentro de los 15 minutos de SC-001. Las tareas programadas del worker de staging (por ejemplo, la anonimización de F01) pueden retrasarse mientras duerme. *Desviación aceptada (T035, research R-08): en staging solo duermen PostgreSQL y el worker; la API y Redis quedan activos por las conexiones persistentes a Redis, por costo (< USD 1/mes) y disponibilidad.*
- **FR-019**: Cada réplica MUST limitar su número de conexiones a la base de datos para que la suma de réplicas, worker y tareas de migración no supere el máximo del servicio administrado.
- **FR-020**: La API MUST identificar la IP real del cliente a partir de la información del borde (para el bloqueo por intentos y el límite por IP de F01) y MUST ignorar esa información cuando no venga del borde.

**Borde de red**

- **FR-021**: El DNS del dominio MUST estar administrado por el proveedor del borde, con todas las direcciones públicas pasando por su proxy.
- **FR-022**: El cifrado entre el borde y el origen MUST ser en modo estricto (certificado válido en el origen); TLS mínimo 1.2; HSTS activo con al menos 6 meses de duración e incluyendo subdominios; compresión activa.
- **FR-023**: El firewall de aplicaciones MUST tener activas las reglas administradas disponibles en el plan contratado que cubran inyección SQL, XSS y patrones OWASP comunes.
- **FR-024**: El borde MUST limitar por IP solo los `POST` de inicio de sesión, registro y cambio de contraseña (`/api/v1/auth/*`), con un umbral contra inundaciones del orden de 300 peticiones por minuto, respondiendo 429. `GET /auth/sesion` y `POST /auth/refresh` MUST quedar fuera de esa regla. El umbral MUST permitir que un aula de 40 estudiantes se registre a la vez desde la misma IP. La protección fina contra la fuerza bruta (bloqueo por cuenta y límite de registros por IP) sigue en la API de F01. Esto reemplaza el valor de referencia de docs/02 §8 (100 por minuto en todo `/auth/*`), que el plan debe actualizar.
- **FR-025**: Las reglas de caché del borde MUST seguir docs/02 §7:
  - archivos estáticos versionados de la aplicación: inmutables, 1 año;
  - página de entrada de la aplicación: siempre revalidada;
  - `GET` públicos del catálogo y de documentos legales: respetan la política que declara la API (`s-maxage` y `stale-while-revalidate`);
  - todo lo demás de la API (sesión, perfil, administración, autenticación, cuenta, salud y métricas): nunca se guarda en caché;
  - nunca se guardan respuestas con error, con cookies de sesión o a peticiones con `Authorization`.
- **FR-026**: La API MUST ser accesible públicamente solo a través del borde; la dirección directa del proveedor MUST NOT servir la API a terceros (salvo, si el proveedor lo exige, el chequeo de salud).
- **FR-027**: El frontend MUST servirse desde la red de distribución del borde, no desde los servidores de la API.

**Respaldos**

- **FR-028**: La base de datos de producción MUST respaldarse automáticamente al menos una vez al día (RPO ≤ 24 h) en un bucket privado de Cloudflare R2 dedicado solo a respaldos (proveedor distinto del de la base de datos), con los respaldos cifrados antes de subirlos y credenciales de acceso limitadas a ese bucket.
- **FR-029**: Los respaldos MUST conservarse 30 días y eliminarse automáticamente después; la política de privacidad y el registro de operación MUST reflejar que los datos de una cuenta eliminada pueden permanecer en respaldos hasta 30 días.
- **FR-030**: Un fallo del respaldo diario MUST generar un aviso al responsable el mismo día.
- **FR-031**: MUST existir un procedimiento de restauración documentado que restaure en una base nueva, reconcilie las eliminaciones y anonimizaciones posteriores al respaldo, y deje el sistema operativo en menos de 4 horas (RTO ≤ 4 h).
- **FR-031a**: Staging MUST contener solo datos sintéticos; nunca se copian ni restauran en él datos de producción. Los ensayos de restauración MUST hacerse en una base temporal privada, verificarse con consultas y con una API temporal no accesible públicamente, y borrarse al terminar, junto con cualquier copia local del respaldo descifrado.
- **FR-032**: La restauración MUST ensayarse al menos una vez antes de cerrar F02, registrando fecha, respaldo usado, duración y resultado; y luego al menos una vez por semestre.

**Secretos**

- **FR-033**: Ninguna credencial real MUST estar en el repositorio ni en su historial; los secretos MUST guardarse solo en los gestores de secretos de cada plataforma (proveedor de ejecución, borde, CI), separados por entorno y con valores distintos en cada uno.
- **FR-034**: La CI MUST incluir una verificación automática de secretos que bloquee el merge si detecta uno.
- **FR-035**: MUST existir un inventario de los secretos (nombre, dónde vive, para qué sirve, quién lo rota y efecto de rotarlo), sin valores, y un procedimiento de rotación.
- **FR-036**: Las credenciales con las que la CI despliega MUST tener los permisos mínimos necesarios y estar limitadas a la rama `main` o al entorno correspondiente.

**Observabilidad**

- **FR-037**: Un monitor externo MUST comprobar cada 1 a 5 minutos la aplicación y la salud de la API de producción (staging no se monitorea porque duerme cuando no se usa), y avisar por correo al responsable en menos de 5 minutos de una caída y cuando se recupera.
- **FR-038**: Los errores no controlados de la API, el worker y el frontend de ambos entornos MUST reportarse al monitoreo de errores con entorno y versión, sin datos personales (correos, contraseñas, tokens, IP completas, contenido de formularios).
- **FR-039**: Los logs JSON de cada servicio MUST poder consultarse por texto, `requestId`, servicio y rango de fechas durante al menos 7 días.
- **FR-040**: El endpoint de métricas MUST seguir protegido por su token y MUST NOT ser accesible sin él desde Internet.

**Carga y costos**

- **FR-041**: La prueba de 500 usuarios de F01 (quickstart §4.3) MUST ejecutarse en staging con la capacidad de producción y sus resultados MUST documentarse en el repositorio; MUST incluir una medición del catálogo con y sin caché del borde (docs/02 §7). Nunca se ejecuta contra producción.
- **FR-042**: El costo mensual recurrente de ambos entornos (sin el dominio) MUST estimarse y documentarse con un objetivo de 5 a 10 USD y un techo de 15 USD. Cada plataforma de pago MUST tener una alerta de gasto al llegar a 10 USD y, si la plataforma lo permite, un límite duro en 15 USD. La topología de FR-017 no se recorta para cumplir el objetivo; los costos puntuales de la prueba de carga se registran aparte.
- **FR-043**: La documentación de operación (manual de despliegue, reversión, restauración, rotación de secretos, respuesta a avisos y costos) MUST estar en el repositorio y permitir a una persona del equipo que no hizo F02 ejecutar cada procedimiento.

### Key Entities

- **Entorno**: staging o producción; tiene direcciones, servicios (API con N réplicas, worker, base, Redis), secretos y monitores propios.
- **Versión desplegable**: lo que se construye una vez por commit de `main` (API, worker y frontend), se prueba en staging y se promueve a producción; se identifica por el commit.
- **Ejecución de despliegue**: una corrida del proceso para una versión; registra pasos, resultado por paso, duración y entorno alcanzado.
- **Respaldo**: copia cifrada de la base de producción con fecha, tamaño, ubicación y fecha de expiración.
- **Ensayo de restauración**: fecha, respaldo usado, duración, antigüedad de los datos y resultado.
- **Secreto (inventario)**: nombre, entorno, plataforma donde vive, propósito, responsable y efecto de rotarlo; nunca su valor.
- **Regla de borde**: redirecciones, caché, firewall y límite de peticiones, con su justificación (docs/02 §7–§8).
- **Informe de carga**: fecha, versión, configuración del entorno, p95 por operación, tasa de error y conclusión.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: De merge a `main` a versión nueva en producción en menos de 15 minutos, sin intervención manual, en al menos 9 de cada 10 despliegues de una semana normal.
- **SC-002**: En el 100 % de los despliegues fallidos de prueba (al menos uno provocado en cada paso: build, migración, arranque, prueba de humo en staging y comprobación posterior en producción), producción termina sirviendo la versión anterior en menos de 10 minutos y el equipo recibe el aviso.
- **SC-003**: Con 500 usuarios simultáneos en staging: p95 < 500 ms en las operaciones sin hash de contraseña, p95 < 1 s en registro, inicio de sesión y cambio de contraseña, y menos del 1 % de peticiones fallidas.
- **SC-004**: Los archivos estáticos versionados y el catálogo público se sirven desde la caché del borde: tras la primera petición, al menos el 90 % de las peticiones repetidas a esos recursos durante su tiempo de vida son aciertos de caché; ninguna respuesta personal o autenticada aparece como acierto de caché.
- **SC-005**: Las direcciones públicas de ambos entornos obtienen calificación **A o superior** en una prueba pública de SSL/TLS.
- **SC-006**: Cero secretos en el repositorio y su historial según el escáner de secretos, y un PR con un secreto de prueba es bloqueado por la CI.
- **SC-007**: Al menos una restauración de respaldo ensayada y documentada, con datos de antigüedad ≤ 24 h y sistema operativo en ≤ 4 h.
- **SC-008**: Una caída simulada de la API de producción genera un aviso en menos de 5 minutos.
- **SC-009**: Con una réplica de la API de producción detenida, el 99 % de las peticiones durante esa ventana se responden con éxito.
- **SC-010**: El costo mensual recurrente medido de ambos entornos (sin el dominio ni la prueba de carga) no supera los 15 USD, con un objetivo de 5 a 10 USD; la alerta de 10 USD está configurada.
- **SC-011**: Un integrante del equipo que no participó en F02 completa una reversión de versión y un ensayo de restauración solo con la documentación.

## Assumptions

- **Plataformas** (fijadas por la constitución, sección Restricciones Tecnológicas, y docs/02 ADR-006/ADR-007): el borde, DNS, CDN, firewall y hosting del frontend son de Cloudflare (plan gratuito); la API, el worker, PostgreSQL y Redis corren en Railway; la CI/CD usa GitHub Actions. La elección de herramientas concretas dentro de estas plataformas (y el almacenamiento externo de respaldos) corresponde al plan.
- **Presupuesto frente a capacidad**: el objetivo de 5 a 10 USD obliga a que staging opere con capacidad mínima y duerma cuando no se usa (FR-018a) y a que la capacidad de producción en staging solo se active durante la prueba de carga; ese costo puntual se documenta aparte (FR-042). Si la topología mínima de producción (2 réplicas, worker, PostgreSQL y Redis administrados) excede los 10 USD, se acepta hasta un techo de 15 USD sin reducir la topología; el plan documenta la estimación por servicio.
- **Rama de despliegue**: el flujo pedido (merge a `main` → staging → producción) reemplaza el texto de la constitución "despliegue automático desde las ramas correspondientes"; se asume que el plan propondrá la enmienda PATCH de redacción correspondiente.
- **Prueba de carga y bloqueo por intentos**: la prueba de 500 usuarios se ejecuta con el perfil `loadtest` de F01 (bloqueo por intentos desactivado solo en ese perfil), y con los límites del borde para `/api/v1/auth/*` ajustados o exceptuados para la máquina de carga durante la prueba, tal como prevé el quickstart §4.3; al terminar se restauran.
- **Staging es público**: la sesión de usabilidad (T166) se hace desde los celulares de los participantes, así que staging no se protege con inicio de sesión del borde; se protege con `noindex`, el aviso visible y datos separados.
- **R2 solo para respaldos**: F02 crea únicamente el bucket de respaldos. F01 no maneja archivos de usuario; el bucket y el subdominio de archivos de docs/02 §8 quedan para la funcionalidad que los necesite.
- **Réplica de lectura de PostgreSQL**: no se incluye (docs/02 la muestra como opción); se agregará cuando una funcionalidad la necesite.
- **Avisos**: llegan por correo a la cuenta del equipo; los canales adicionales (chat, SMS) quedan fuera del alcance.
- **Retención**: respaldos 30 días; logs consultables al menos 7 días (lo que ofrezca el plan de la plataforma); errores según el plan gratuito del monitoreo de errores.
- **Fuera del alcance**: Kubernetes, varias regiones o proveedores, alta disponibilidad de la base de datos con conmutación automática, correo transaccional, entornos de vista previa por PR y la sesión de usabilidad en sí (T166, que se hará sobre staging).
