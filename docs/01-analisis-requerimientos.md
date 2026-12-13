# 01 · Identificación del Problema y Análisis de Requerimientos

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Asignatura:** Arquitectura de Software · **Docente:** Zapata Casaverde, Richard
**Estudiante:** Yupanqui Bautista, Klissman (27200504)
**Versión:** 1.1 · **Fecha:** 27/11/2026 (v1.0: 25/11/2026)
**Criterios del docente que cubre:** 1 (Identificación del problema y requerimientos) y 2 (Análisis del sistema)

---

## 1. Identificación del problema

### 1.1 Contexto

Cada año miles de jóvenes de Ayacucho y regiones vecinas postulan a la Universidad Nacional de San Cristóbal de Huamanga (UNSCH). La mayoría toma la decisión de qué carrera estudiar al final de la secundaria, con poca información y casi sin acompañamiento especializado. La información de la oferta académica de la UNSCH se publica principalmente en el prospecto de admisión (documento PDF extenso), que describe vacantes y escuelas, pero no ayuda al postulante a relacionar sus intereses y habilidades con una carrera concreta.

Una vez dentro de la universidad, el problema continúa: el estudiante debe decidir áreas de especialización, temas de tesis, cursos complementarios y actividades, sin un espacio que integre recursos, referentes profesionales y oportunidades (mentorías, talleres, grupos de estudio) vinculadas a su carrera.

### 1.2 Evidencia del problema

| Indicador | Dato | Fuente |
|---|---|---|
| Indecisión al terminar la secundaria | Más del 70 % de los estudiantes peruanos no sabe qué carrera elegir al terminar el colegio | Educación al Futuro (2015), citado en tesis PUCP – Modelo ProLab |
| Abandono o cambio en el primer año (Perú) | Entre 20 % y 30 % de universitarios abandona o cambia de carrera en el primer año; la elección inadecuada es una de las causas principales | Gestión (24/06/2026), declaraciones de especialista de la Universidad de Lima |
| Abandono o cambio (Latinoamérica) | Más de la mitad de jóvenes abandona en el primer año o cambia de carrera | UNESCO, citado por Gestión (24/06/2026) |
| Interrupción por carrera | Carreras con alta matrícula como contabilidad, administración e ingeniería industrial superan el 22 % de interrupción | Gestión – Carreras con mayor nivel de deserción |
| Desajuste ocupacional | Alrededor de 7 de cada 10 jóvenes trabaja en ocupaciones no relacionadas con lo que estudió | El Peruano (10/07/2026), cifras del sector trabajo |
| Momento de la orientación | En el Perú suele empezar recién en 4.º o 5.º de secundaria, cuando la presión por decidir ya es alta | Gestión (24/06/2026) |
| Información dispersa | La información oficial del mercado laboral estaba repartida en al menos cuatro fuentes, en formatos técnicos poco comprensibles para un adolescente | El Peruano (10/07/2026) |
| Factor vocacional en la deserción | La falta de vocación aparece como factor de riesgo principal de deserción, junto al factor económico | Sanabria (2002), Anales de la Facultad de Medicina – UNMSM |

### 1.3 Planteamiento del problema

> **Problema central:** Los postulantes y estudiantes de la UNSCH toman decisiones académicas (qué carrera estudiar y en qué especializarse) con información insuficiente, dispersa y sin acompañamiento personalizado, lo que aumenta el riesgo de cambio de carrera, deserción y desajuste entre su formación y sus intereses.

### 1.4 Árbol de problemas

```mermaid
flowchart BT
    C1[Orientación vocacional tardía<br/>en la secundaria] --> P
    C2[Información de carreras dispersa<br/>y poco comprensible] --> P
    C3[Pocos orientadores para<br/>muchos estudiantes] --> P
    C4[Desconocimiento de las propias<br/>aptitudes e intereses] --> P
    C5[Sin acceso a referentes ni<br/>mentores de la carrera] --> P
    C6[Sin seguimiento académico<br/>personalizado tras ingresar] --> P

    P((Decisiones académicas con<br/>información insuficiente<br/>y sin acompañamiento))

    P --> E1[Cambio de carrera y<br/>deserción en los primeros ciclos]
    P --> E2[Costo económico extra<br/>para las familias]
    P --> E3[Baja motivación y<br/>rendimiento académico]
    P --> E4[Egresados trabajando fuera<br/>de su campo de estudio]
    P --> E5[Uso ineficiente de las<br/>vacantes de la universidad]
```

### 1.5 Soluciones existentes y brecha

| Solución | Qué ofrece | Qué le falta respecto a esta propuesta |
|---|---|---|
| **Mi Carrera (MTPE)** | Test de intereses, diccionario nacional de carreras, rankings salariales, becas y asistente virtual | No está adaptada a la oferta específica de una universidad; no acompaña al estudiante una vez que ingresa (especialización, plan de desarrollo, mentorías) |
| **Prospecto de admisión UNSCH** | Vacantes, escuelas, reglamento | Documento estático; no recomienda ni compara carreras según el perfil |
| **Tests vocacionales en papel / consejería del colegio** | Evaluación puntual | Sin historial, sin explicación personalizada, cobertura limitada |

**Propuesta de valor diferencial:** una plataforma que acompaña al usuario **antes y después de ingresar**, con recomendaciones **explicables** basadas en la oferta real de la UNSCH, un plan de desarrollo para el estudiante y una comunidad académica (mentorías, referentes y recursos), diseñada para escalar a otras universidades (multi-tenant).

---

## 2. Objetivos del sistema

**Objetivo general:** Desarrollar una plataforma web escalable de orientación vocacional y acompañamiento académico que ayude a postulantes y estudiantes de la UNSCH a tomar decisiones informadas sobre carreras, especializaciones y desarrollo de habilidades.

**Objetivos específicos:**

1. Brindar una evaluación vocacional digital que identifique intereses, habilidades y preferencias.
2. Generar recomendaciones de carreras con porcentaje de afinidad y una explicación comprensible de los factores.
3. Ofrecer información completa y comparable de cada carrera de la UNSCH.
4. Proporcionar al estudiante orientación sobre especializaciones y un plan de desarrollo personalizado.
5. Facilitar mentorías, grupos de estudio, talleres y oportunidades académicas.
6. Refinar progresivamente las recomendaciones a partir del historial del usuario.
7. Diseñar una arquitectura modular y escalable que soporte picos de demanda en temporada de admisión y la incorporación de nuevas universidades.

---

## 3. Actores del sistema

| Actor | Descripción | Objetivos principales |
|---|---|---|
| **Postulante** | Joven (frecuentemente menor de edad) que se prepara para postular a la universidad | Conocer sus afinidades, explorar y comparar carreras, guardar resultados |
| **Estudiante** | Alumno matriculado en una carrera de la UNSCH | Orientación en especialización, plan de desarrollo, recursos, mentorías |
| **Orientador** | Psicólogo, docente tutor o personal de bienestar | Revisar resultados agregados, publicar actividades, ofrecer mentorías |
| **Administrador** | Responsable de la plataforma en la universidad | Gestionar catálogos, preguntas del test, ponderaciones, usuarios y moderación |
| **Mentor** *(rol derivado)* | Estudiante avanzado o egresado con oferta de apoyo aprobada | Publicar mentorías y grupos de estudio |
| **Sistema de correo** *(actor externo)* | Servicio SMTP / proveedor de correo | Entregar notificaciones |

---

## 4. Requerimientos funcionales

Prioridad según MoSCoW: **M** = Must (imprescindible para el MVP) · **S** = Should · **C** = Could.

| Código | Módulo | Requerimiento | Actor | Prioridad |
|---|---|---|---|---|
| RF-01 | Usuarios | Registrar e iniciar sesión de postulantes, estudiantes, orientadores y administradores | Todos | M |
| RF-02 | Usuarios | Completar y actualizar el perfil (intereses, habilidades, carrera, ciclo y preferencias, según el rol) | Postulante, Estudiante | M |
| RF-03 | Usuarios | Aceptar términos y política de privacidad y registrar el consentimiento para el tratamiento de datos | Todos | M |
| RF-04 | Evaluación | Resolver un cuestionario vocacional basado en intereses, habilidades y preferencias (test RIASEC de confirmación) | Postulante | S |
| RF-05 | Evaluación | Guardar el resultado de cada evaluación y consultar el historial | Postulante, Estudiante | S |
| RF-06 | Recomendaciones | Calcular el nivel de afinidad con las carreras registradas mediante reglas y ponderaciones configurables | Sistema | M |
| RF-07 | Recomendaciones | Mostrar las carreras recomendadas con el porcentaje de afinidad y la explicación de los factores que influyeron | Postulante | M |
| RF-08 | Catálogo | Mostrar la ficha de cada carrera en pestañas: resumen (qué hace, dónde trabaja, un día de trabajo), ramas de especialización, cursos por etapa, referentes y mentores | Todos | M |
| RF-09 | Catálogo | Comparar dos carreras seleccionadas | Postulante, Estudiante | M |
| RF-10 | Catálogo | Guardar carreras de interés | Postulante | S |
| RF-11 | Acompañamiento | Registrar carrera, ciclo e intereses profesionales para recibir orientación sobre áreas de especialización | Estudiante | S |
| RF-12 | Acompañamiento | Generar un plan de desarrollo con habilidades a fortalecer, temas sugeridos y recursos | Estudiante | S |
| RF-13 | Biblioteca | Recomendar libros, cursos, materiales y recursos digitales según la carrera o el área | Postulante, Estudiante | S |
| RF-14 | Biblioteca | Guardar recursos como favoritos y registrar el progreso de lectura o consulta | Postulante, Estudiante | S |
| RF-15 | Referentes | Mostrar perfiles de referentes destacados de cada área con la síntesis de sus aportes | Todos | S |
| RF-16 | Comunidad | Publicar y consultar mentorías, grupos de estudio, talleres, charlas y oportunidades por carrera | Todos | S |
| RF-17 | Comunidad | Registrar una oferta de apoyo académico (estudiante avanzado, egresado u orientador) sujeta a aprobación del administrador | Estudiante, Orientador | S |
| RF-18 | Seguimiento | Actualizar intereses, preferencias y áreas de afinidad | Postulante, Estudiante | S |
| RF-19 | Personalización | Usar el historial de evaluaciones, carreras guardadas y recursos consultados para refinar las recomendaciones | Sistema | S |
| RF-20 | Notificaciones | Notificar al usuario cuando se publique una actividad u oportunidad relacionada con sus intereses o su carrera | Sistema | S |
| RF-21 | Reportes | Visualizar resultados agregados y anonimizados: evaluaciones, carreras de mayor interés y uso de recursos | Orientador | S |
| RF-22 | Administración | Gestionar usuarios, carreras, áreas, preguntas del test, reglas de ponderación, recursos, referentes y publicaciones | Administrador | M |
| RF-23 | Administración | Gestionar universidades (multi-tenant): registrar una nueva universidad y su oferta sin cambios de código | Administrador | C |
| RF-24 | Exploración guiada | Elegir lo que le apasiona de una lista de 10 opciones configurables y/o describirlo con sus propias palabras | Postulante, Estudiante | M |
| RF-25 | Exploración guiada | Interpretar el texto libre del usuario y asociarlo a pasiones e intereses mediante palabras clave y sinónimos | Sistema | S |
| RF-26 | Exploración guiada | Mostrar, una por una, las carreras parecidas a las pasiones elegidas y permitir marcarlas como "Me interesa" o "No es para mí" | Postulante, Estudiante | M |
| RF-27 | Exploración guiada | Mostrar actividades reales de cada carrera de interés, permitir votarlas (sí / no) y actualizar la compatibilidad en tiempo real | Postulante, Estudiante | M |
| RF-28 | Exploración guiada | Presentar la carrera más compatible con la explicación del camino seguido, el ranking de las demás y los siguientes pasos (test de confirmación, ficha, mentor) | Postulante, Estudiante | M |
| RF-29 | Administración | Gestionar las pasiones, sus palabras clave y las actividades de cada carrera | Administrador | M |
| RF-30 | Contenido destacado | Mostrar en pantallas grandes el contenido destacado: panel de la universidad propia (con el número de carreras activas calculado desde la base de datos, nunca escrito a mano) y carrusel de universidades públicas con foto, crédito y carrera emblemática | Postulante, Estudiante | S |
| RF-31 | Administración | Gestionar el contenido destacado: imagen, crédito del autor, licencia, URL de la fuente, orden y estado activo | Administrador | S |

> **Cambio v1.1 (27/11/2026):** tras validar los prototipos, el flujo principal pasa a ser la **exploración guiada** (RF-24 a RF-29): el joven parte de lo que le apasiona y llega a su carrera compatible votando carreras y actividades. El test RIASEC (RF-04, RF-05) se mantiene como **paso de confirmación** opcional y baja a prioridad *Should*.

> **Cambio v1.2 (12/12/2026):** para la entrega del 15/12/2026 el test RIASEC (RF-04 y RF-05 sin historial) se adelanta como primera herramienta de orientación funcional, y la exploración guiada queda como la siguiente fase (ADR-010, `specs/003-test-riasec/spec.md`). RN-10 no cambia.
>
> **Nota de trazabilidad:** RF-01 a RF-22 corresponden a los 21 requerimientos del documento de propuesta. El requerimiento de "múltiples usuarios concurrentes, autenticación, autorización por roles, validación y protección de datos" se reclasificó como no funcional (RNF-01 a RNF-09). RF-03 y RF-23 se agregan para cumplir los principios II y IX de la constitución del proyecto.

---

## 5. Requerimientos no funcionales

Todos los RNF son **medibles** y se verifican con una prueba concreta.

| Código | Atributo | Requerimiento | Cómo se verifica |
|---|---|---|---|
| RNF-01 | Rendimiento | El percentil 95 (p95) del tiempo de respuesta de la API debe ser < 500 ms con la carga objetivo; como excepción, los endpoints que calculan hashes de contraseñas (registro, inicio de sesión y cambio de contraseña) deben ser < 1 s por el costo intencional de bcrypt (constitución v1.1.0, principio IV) | Prueba de carga k6 con umbrales por endpoint |
| RNF-02 | Escalabilidad | Soportar 500 usuarios concurrentes en temporada de admisión con tasa de error < 1 % | Prueba de carga k6 (escenario pico) |
| RNF-03 | Escalabilidad | El backend es stateless y escala horizontalmente agregando réplicas, sin cambios de código | Despliegue con 2 o más réplicas en Railway |
| RNF-04 | Disponibilidad | Disponibilidad objetivo de 99,5 % mensual; endpoint `/health` para el monitoreo | Monitoreo de uptime |
| RNF-05 | Caché | El contenido estático y los GET públicos (catálogo) se sirven desde el CDN de Cloudflare; los cálculos costosos se guardan en Redis con TTL | Cabeceras `cf-cache-status: HIT`, comparación k6 con y sin caché |
| RNF-06 | Seguridad | Autenticación JWT (access + refresh), autorización por roles (RBAC) y contraseñas con bcrypt | Pruebas de integración de acceso |
| RNF-07 | Seguridad | Validación de toda entrada, protección OWASP Top 10 (helmet, CORS restringido, rate limiting) y HTTPS obligatorio (SSL Full strict) | Pruebas automatizadas y revisión de configuración |
| RNF-08 | Privacidad | Cumplimiento de la Ley N.° 29733: consentimiento, minimización de datos, reportes solo agregados y anonimizados | Revisión de los endpoints de reportes |
| RNF-09 | Concurrencia | Las operaciones críticas (respuestas del test, aprobación de ofertas) son transaccionales y consistentes con múltiples usuarios simultáneos | Pruebas de integración |
| RNF-10 | Usabilidad | Interfaz en español, responsive (mobile-first) y accesible según WCAG 2.1 AA | Auditoría con Lighthouse (Accesibilidad ≥ 90) |
| RNF-11 | Rendimiento frontend | Largest Contentful Paint < 2,5 s en conexión 4G | Lighthouse (Rendimiento ≥ 85) |
| RNF-12 | Mantenibilidad | Arquitectura modular por dominios; cobertura de pruebas ≥ 70 % en los servicios de dominio; pruebas unitarias con Jest en el backend y Vitest en el frontend | Reporte de cobertura de Jest en la CI |
| RNF-13 | Portabilidad | Ejecución en contenedores Docker; configuración por variables de entorno | Levantar el entorno local con `docker compose up` |
| RNF-14 | Observabilidad | Logs estructurados en JSON con identificador de petición y captura de errores con Sentry | Revisión de logs en Railway |
| RNF-15 | Asincronía | Notificaciones y recálculos en colas (BullMQ) con reintentos; no bloquean la respuesta al usuario | Pruebas de integración de colas |
| RNF-16 | Extensibilidad | Agregar una universidad, carrera o pregunta es configuración, no código (multi-tenant) | Prueba con una segunda universidad de ejemplo |

---

## 6. Reglas de negocio

| Código | Regla |
|---|---|
| RN-01 | Un usuario tiene un único rol principal; el rol Mentor se obtiene solo después de que un administrador aprueba su oferta de apoyo. |
| RN-02 | Una evaluación solo se considera completa cuando se respondieron todas las preguntas obligatorias; las incompletas pueden retomarse. |
| RN-03 | La afinidad se expresa de 0 % a 100 % y siempre va acompañada de, al menos, los tres factores con mayor peso. |
| RN-04 | Las ponderaciones del motor son configurables por el administrador y se versionan; cada resultado guarda la versión de las reglas con que se calculó. |
| RN-05 | Toda recomendación muestra un aviso de que tiene carácter orientativo y no reemplaza a un orientador profesional. |
| RN-06 | Las publicaciones de la comunidad hechas por mentores requieren aprobación antes de ser visibles. |
| RN-07 | Los reportes del orientador nunca muestran datos personales identificables; solo agregados con un mínimo de 5 registros por grupo. |
| RN-08 | Toda entidad de catálogo pertenece a una universidad (`universidad_id`). |
| RN-09 | El usuario puede solicitar la eliminación de su cuenta y de sus datos personales. |
| RN-10 | La compatibilidad de la exploración guiada combina la similitud entre pasiones y carrera, el voto "Me interesa" y la proporción de actividades votadas como "sí"; si el usuario también hizo el test RIASEC, su resultado se suma como un factor más. |
| RN-11 | El usuario puede cambiar sus votos en cualquier momento; la compatibilidad se recalcula. |

---

## 7. Historias de usuario principales

| ID | Historia | Criterios de aceptación (resumen) | RF |
|---|---|---|---|
| HU-01 | Como **postulante**, quiero registrarme con mi correo para guardar mis resultados. | Correo único; contraseña de al menos 8 caracteres; consentimiento obligatorio; sesión iniciada al terminar | RF-01, RF-03 |
| HU-02 | Como **postulante**, quiero completar mi perfil para recibir recomendaciones más precisas. | Selección de intereses y habilidades desde catálogos; guardado parcial | RF-02 |
| HU-03 | Como **postulante**, quiero responder un test vocacional desde mi celular. | Progreso visible; posibilidad de pausar y retomar; responsive | RF-04 |
| HU-04 | Como **postulante**, quiero ver las carreras más afines y por qué. | Top 5 con porcentaje; tres factores explicativos; aviso orientativo | RF-06, RF-07 |
| HU-05 | Como **postulante**, quiero comparar dos carreras lado a lado. | Selección de 2 carreras; atributos alineados en la misma tabla | RF-09 |
| HU-06 | Como **postulante**, quiero revisar mis evaluaciones anteriores. | Lista ordenada por fecha; detalle de cada resultado | RF-05 |
| HU-07 | Como **estudiante**, quiero indicar mi carrera y ciclo para recibir sugerencias de especialización. | Áreas sugeridas según carrera, ciclo e intereses | RF-11 |
| HU-08 | Como **estudiante**, quiero un plan de desarrollo con habilidades y recursos. | Plan generado con habilidades, temas y recursos vinculados | RF-12, RF-13 |
| HU-09 | Como **estudiante**, quiero guardar recursos y marcar mi avance. | Favoritos; estados pendiente / en progreso / completado | RF-14 |
| HU-10 | Como **egresado**, quiero ofrecer mentorías a estudiantes de mi carrera. | Formulario de oferta; estado "pendiente de aprobación" | RF-17 |
| HU-11 | Como **usuario**, quiero recibir un aviso cuando haya un taller de mi interés. | Notificación en la app y por correo según preferencias | RF-20 |
| HU-12 | Como **orientador**, quiero ver qué carreras generan mayor interés. | Gráficos agregados por periodo; sin datos personales | RF-21 |
| HU-13 | Como **administrador**, quiero ajustar las ponderaciones del test sin programar. | Edición de pesos; versión nueva de reglas; vista previa | RF-22 |
| HU-14 | Como **administrador**, quiero aprobar o rechazar ofertas de mentoría. | Lista de pendientes; aprobación o rechazo con motivo | RF-17, RF-22 |
| HU-15 | Como **postulante**, quiero empezar eligiendo lo que me apasiona o escribiéndolo con mis palabras. | 10 opciones con selección múltiple; campo de texto libre; continuar con al menos una pasión o texto | RF-24, RF-25 |
| HU-16 | Como **postulante**, quiero revisar una por una las carreras parecidas y marcar las que me interesan. | Tarjeta por carrera con descripción y coincidencias; votos "Me interesa" / "No es para mí"; lista de estado | RF-26 |
| HU-17 | Como **postulante**, quiero saber si me veo haciendo las actividades de una carrera. | 5 actividades por carrera; voto sí / no; medidor de compatibilidad que cambia al votar | RF-27 |
| HU-18 | Como **postulante**, quiero ver mi carrera compatible y por qué. | Carrera con % y los 3 pasos que llevaron a ella; ranking de las demás; botones de test, ficha y mentor | RF-28 |
| HU-19 | Como **postulante**, quiero conocer las ramas, cursos, referentes y mentores de mi carrera. | Ficha con 4 pestañas; rama que encaja destacada; botones de guardar y comparar | RF-08, RF-15, RF-16 |

---

## 8. Diagrama de casos de uso (vista general)

```mermaid
flowchart LR
    P([Postulante])
    E([Estudiante])
    O([Orientador])
    A([Administrador])

    subgraph S[Sistema de Orientación Vocacional UNSCH]
        UC1(Registrarse / Iniciar sesión)
        UC2(Gestionar perfil)
        UC3(Realizar test vocacional)
        UC4(Ver recomendaciones explicadas)
        UC5(Explorar y comparar carreras)
        UC6(Obtener plan de desarrollo)
        UC7(Consultar recursos y referentes)
        UC8(Participar en comunidad y mentorías)
        UC9(Ver reportes agregados)
        UC10(Administrar catálogos y reglas)
        UC11(Aprobar ofertas de apoyo)
        UC12(Explorar según lo que me apasiona)
    end

    P --- UC1 & UC2 & UC12 & UC3 & UC4 & UC5 & UC7
    E --- UC1 & UC2 & UC12 & UC5 & UC6 & UC7 & UC8
    O --- UC1 & UC8 & UC9
    A --- UC1 & UC10 & UC11
    UC3 -. include .-> UC4
    UC12 -. include .-> UC4
```

---

## 9. Priorización y orden de funcionalidades para SDD

Cada funcionalidad pasará por el ciclo completo de Spec Kit: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.

| Orden | Funcionalidad (feature) | Requerimientos | Prioridad | Entrega |
|---|---|---|---|---|
| F01 | Autenticación, roles, perfiles y consentimiento | RF-01, RF-02, RF-03 | M | **MVP** |
| F02 | Administración del catálogo base (universidad, carreras, áreas, pasiones, actividades, ponderaciones) y datos semilla de la UNSCH | RF-22, RF-29 | M | **MVP** |
| F03 | Catálogo, ficha y comparación de carreras | RF-08, RF-09, RF-10 | M | **MVP** |
| F04 | Exploración guiada (pasiones → carreras → actividades → conclusión) | RF-24, RF-25, RF-26, RF-27, RF-28 | M | **MVP** |
| F05 | Motor de recomendaciones explicables | RF-06, RF-07 | M | **MVP** |
| F05b | Test vocacional RIASEC (MVP sin historial; adelantado por ADR-010) | RF-04, RF-05 | M | MVP (entrega 15/12) |
| F06 | Acompañamiento académico y plan de desarrollo | RF-11, RF-12 | S | Versión 1.1 |
| F07 | Biblioteca de recursos y referentes | RF-13, RF-14, RF-15 | S | Versión 1.1 |
| F08 | Comunidad, mentorías y aprobación | RF-16, RF-17 | S | Versión 1.1 |
| F09 | Seguimiento de intereses y personalización por historial | RF-18, RF-19 | S | Versión 1.2 |
| F10 | Notificaciones asíncronas (BullMQ + correo) | RF-20 | S | Versión 1.2 |
| F11 | Reportes del orientador | RF-21 | S | Versión 1.2 |
| F12 | Gestión multi-universidad | RF-23 | C | Futuro |
| F13 | Contenido destacado (versión PC: panel de la universidad y carrusel de universidades públicas) | RF-30, RF-31 | S | Después de F01 |

**Justificación del orden:** F01 y F02 son la base de la que dependen las demás (usuarios y datos de catálogo). F03 a F05 forman el flujo de valor principal del postulante (elegir lo que le apasiona, explorar carreras y actividades y recibir su carrera compatible), que también es el escenario crítico para las pruebas E2E y de carga. Las funcionalidades del estudiante, la comunidad y los reportes se agregan después sobre una base ya probada. F13 se implementa después de F01 porque complementa sus pantallas de bienvenida, registro e inicio de sesión en pantallas grandes (`DESIGN.md` §14).

---

## 10. Supuestos y restricciones

**Supuestos**
- El catálogo inicial de carreras de la UNSCH se cargará manualmente a partir de información pública (prospecto de admisión y portal institucional).
- El cuestionario vocacional se basará en un modelo de intereses reconocido (por ejemplo, el modelo RIASEC de Holland), adaptado y validado por un orientador.
- Los usuarios acceden desde un navegador moderno, mayoritariamente desde el celular.

**Restricciones**
- Fuera de alcance (según la propuesta): procesos oficiales de admisión y matrícula, integración con sistemas internos de la UNSCH, pagos, videollamadas y entrenamiento de modelos de IA a gran escala.
- Stack definido en la constitución v1.0.0: React + Vite, NestJS, PostgreSQL + Prisma, Redis + BullMQ, Docker, GitHub Actions, Railway y Cloudflare.
- Tiempo disponible: un periodo académico.

---

## 11. Referencias

- El Peruano. (10 de julio de 2026). *¿Qué estudiar? El MTPE ofrece orientación vocacional gratuita para decidir con información.* https://www.elperuano.pe/noticia/299958-que-estudiar-el-mtpe-ofrece-orientacion-vocacional-gratuita-para-decidir-con-informacion
- Gestión. (24 de junio de 2026). *¿Orientación vocacional desde los 15 años? 1 de cada 2 jóvenes abandona o cambia de carrera.* https://gestion.pe/peru/orientacion-vocacional-desde-los-15-anos-lo-que-puede-costar-una-carrera-por-cambiar-o-abandonar-noticia/
- Gestión. (s. f.). *Estudios interrumpidos: las carreras universitarias con mayor nivel de deserción en el Perú.* https://gestion.pe/peru/estudios-interrumpidos-las-carreras-universitarias-con-mayor-nivel-de-desercion-en-el-peru-noticia/
- Pontificia Universidad Católica del Perú. (s. f.). *Modelo ProLab: Propuesta de aplicativo móvil con enfoque integral para la orientación vocacional de jóvenes* [Tesis de maestría]. https://tesis.pucp.edu.pe/bitstreams/4429f3e7-39db-4059-b9ce-cd926566c4dc/download
- Sanabria, H. (2002). Deserción en estudiantes de enfermería en cuatro universidades del Perú. *Anales de la Facultad de Medicina, UNMSM.* https://www.redalyc.org/pdf/379/37963408.pdf
- Heredia Alarcón, M., Andía Ticona, M., Ocampo Guabloche, H. y Ramos-Castillo, J. (2015). Deserción estudiantil en las carreras de ciencias de la salud en el Perú. *Anales de la Facultad de Medicina.* https://doaj.org/article/d15189246eaf4b99b85fa79aeab5c13b
- Yupanqui Bautista, K. (2026). *Sistema Inteligente de Orientación Vocacional y Académico para Postulantes y Estudiantes de la UNSCH* [Documento de propuesta]. Curso de Arquitectura de Software, UNSCH.
