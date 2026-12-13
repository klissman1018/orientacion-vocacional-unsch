# Feature Specification: F05b · Test vocacional RIASEC (MVP)

**Feature Branch**: `003-test-riasec`

**Created**: 2026-12-12

**Status**: En revisión (ítems y mapeo pendientes de aprobación del autor)

**Input**: "MVP de test vocacional RIASEC (Holland) para la entrega: 42 ítems originales en español con escala Likert, resultado por dimensión y código de 3 letras, carreras sugeridas a partir de un perfil RIASEC de las 31 carreras de la UNSCH, resultado visible en el perfil. SDD en versión ligera."

**Trazabilidad**: RF-04, RF-05 (sin historial) · RNF-01, RNF-06, RNF-08, RNF-10, RNF-12 · Constitución: principios de modularidad, privacidad y pruebas obligatorias · ADR-010.

**Versión ligera de SDD**: esta funcionalidad usa solo `spec.md` (con el contrato y el modelo de datos incluidos), `tasks.md` y el anexo de revisión [`revision-items-y-mapeo.md`](./revision-items-y-mapeo.md). No hay `plan.md`, `research.md` ni `contracts/` separados.

## Cambio de dirección (ADR-010)

En la v1.1 del análisis (27/11/2026), la **exploración guiada** (F04) pasó a ser el flujo principal y el test RIASEC quedó como un paso opcional de confirmación con prioridad *Should*. Para la entrega del 15/12/2026, el test RIASEC se adelanta: es la primera herramienta de orientación funcional y la exploración guiada queda como la siguiente fase.

- **Motivo**: el test es autocontenido (no depende del catálogo completo, de pasiones ni de actividades) y entrega valor de orientación en un plazo de dos días.
- **Consecuencia**: el resultado RIASEC del usuario será el primer factor disponible para el motor de recomendaciones (F05). La regla RN-10 no cambia: cuando exista la exploración guiada, el test se sumará como un factor más.
- **Registro**: fila ADR-010 en `docs/02-arquitectura-alto-nivel.md` §11 y nota en la priorización de `docs/01-analisis-requerimientos.md`.

## Clarifications

### Session 2026-12-12

- Q: ¿Se puede repetir el test? ¿Se guarda el historial? → A: Se puede repetir cuantas veces se quiera; **solo se guarda el último resultado** (sin historial). Repetirlo reemplaza el anterior.
- Q: ¿Dónde viven las respuestas mientras se responde? → A: En el navegador (`sessionStorage`), y se envían todas juntas al final. Si la persona cierra la pestaña, empieza de nuevo. Se borran del navegador al enviar o al cerrar sesión.
- Q: ¿Dónde viven los ítems? → A: Como una **constante versionada en el código del backend** (`riasec-v1`), que el frontend obtiene por la API. No hay tablas de cuestionarios ni de preguntas.
- Q: ¿Cómo se trata la nueva política de privacidad para los menores de 14 a 17 años? → A: Al aceptar la v2, los usuarios de 14 a 17 años vuelven a marcar la declaración de autorización de su tutor (el mismo mecanismo del registro). Se registra un nuevo consentimiento `tutor` ligado a la v2. No se bloquea a nadie ni se omite la declaración (ver FR-012).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Responder el test (Priority: P1) 🎯 MVP

Un postulante o estudiante entra a su inicio y, en lugar de la tarjeta "Muy pronto", ve "Descubre tus intereses". Lee una introducción corta que le explica que el resultado es orientativo y no un diagnóstico, y responde 42 actividades en 7 páginas de 6, indicando cuánto le gustaría hacer cada una. Ve su avance en todo momento y no puede pasar de página sin responder las 6. Al final envía sus respuestas.

**Independent Test**: con una cuenta de postulante, responder las 42 actividades y comprobar que se muestra el resultado y que queda guardado.

**Acceptance Scenarios**:

1. **Given** un postulante o estudiante con la sesión iniciada y sin documentos pendientes, **When** abre el test, **Then** ve la introducción con el aviso "Este resultado es orientativo, no es un diagnóstico" y la explicación de qué se guarda.
2. **Given** una página con alguna actividad sin responder, **When** intenta avanzar, **Then** no puede hacerlo y se le indica cuál falta.
3. **Given** que respondió las páginas 1 a 3, **When** recarga la pestaña, **Then** conserva sus respuestas (están en `sessionStorage`); si cierra la pestaña, empieza de nuevo.
4. **Given** las 42 respuestas, **When** envía, **Then** el sistema calcula y guarda el resultado, borra las respuestas del navegador y muestra la pantalla de resultados.
5. **Given** un orientador o administrador, **When** intenta abrir el test o llamar a sus endpoints, **Then** recibe 403.

### User Story 2 - Ver el resultado (Priority: P1)

La persona ve su código de 3 letras (por ejemplo, **SIA**) con una explicación breve de cada letra, un gráfico de barras con sus 6 dimensiones (0–100) y hasta 5 carreras de la UNSCH sugeridas, cada una con su código. El aviso de resultado orientativo aparece siempre. Si sus intereses están muy parejos, se le dice que su perfil es poco diferenciado y que pruebe la exploración guiada cuando esté disponible.

**Acceptance Scenarios**:

1. **Given** un resultado guardado, **When** abre la pantalla de resultados, **Then** ve el código, las 6 barras con su valor en texto, la explicación de las letras, las carreras sugeridas y el aviso.
2. **Given** dos dimensiones empatadas dentro de las tres primeras, **When** ve su resultado, **Then** el código usa el orden fijo R-I-A-S-E-C para desempatar y se le indica qué dimensiones empataron.
3. **Given** la gráfica, **When** se usa un lector de pantalla, **Then** se lee como una tabla de 6 filas (dimensión y valor).

### User Story 3 - Resultado en el perfil y repetir (Priority: P2)

En su perfil, la persona ve una sección "Tu test vocacional" con su código y un enlace al resultado. En el inicio, la tarjeta cambia a "Tu código: SIA · Ver resultado · Repetir test". Repetir el test reemplaza el resultado anterior.

**Acceptance Scenarios**:

1. **Given** un usuario sin resultado, **When** abre su perfil, **Then** ve una invitación a hacer el test.
2. **Given** un usuario con resultado, **When** repite el test y lo envía, **Then** solo queda guardado el nuevo resultado.

### User Story 4 - Privacidad del resultado (Priority: P1)

El resultado es personal: solo lo ve su dueño, nunca se guarda en caché y desaparece cuando la cuenta se anonimiza. La política de privacidad v2 explica qué se guarda y para qué.

**Acceptance Scenarios**:

1. **Given** dos usuarios, **When** uno pide su resultado, **Then** nunca recibe el del otro (el resultado se obtiene por el usuario del token, no por un id en la URL).
2. **Given** una cuenta cuyo periodo de gracia venció, **When** el worker la anonimiza, **Then** su resultado del test se borra.
3. **Given** la política de privacidad v2 publicada, **When** un usuario de 14 a 17 años ingresa, **Then** para continuar debe aceptarla y volver a marcar la declaración de su tutor; queda registrado un consentimiento `tutor` con la versión 2.
4. **Given** un usuario adulto, **When** acepta la v2, **Then** no se le pide la declaración del tutor.

### Edge Cases

- Una versión de cuestionario distinta de la vigente → 422 `version_cuestionario_desactualizada`; el frontend descarta las respuestas guardadas y recarga el cuestionario.
- Respuestas incompletas, fuera de 1–5 o más de 42 → 422 con el detalle por campo.
- Todas las respuestas iguales (perfil plano) → resultado válido con el aviso de perfil poco diferenciado; las carreras sugeridas no se muestran porque no hay base para ordenarlas.
- Un usuario que cumplió 18 desde su registro → al aceptar la v2 se le trata como adulto (la edad se calcula con el año de nacimiento en el momento de aceptar).
- Una carrera sin perfil RIASEC en `carrera_dimensiones` → no se sugiere.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El cuestionario `riasec-v1` tiene 42 ítems originales en español (7 por dimensión), redactados como actividades y sin términos que exijan conocer una profesión. Ningún ítem se copia ni se parafrasea de inventarios con derechos (SDS, Strong, O*NET IP u otros).
- **FR-002**: La escala tiene 5 puntos: 1 "No me gusta nada", 2 "No me gusta", 3 "Me da igual", 4 "Me gusta" y 5 "Me encanta". La consigna aclara que no importa si la persona sabe hacer la actividad.
- **FR-003**: Los ítems se presentan intercalados, en páginas de 6 con una actividad de cada dimensión, y en el orden fijo de la constante.
- **FR-004**: Solo los roles postulante y estudiante pueden ver el cuestionario, enviar respuestas y consultar su resultado.
- **FR-005**: El puntaje bruto de cada dimensión es la suma de sus 7 respuestas (7–35). El puntaje normalizado es `round((bruto − 7) / 28 × 100)`, de 0 a 100.
- **FR-006**: El código está formado por las 3 dimensiones con mayor puntaje. Si hay empates se ordenan según R-I-A-S-E-C y la respuesta indica las dimensiones empatadas.
- **FR-007**: El perfil es **poco diferenciado** si la diferencia entre el puntaje normalizado más alto y el más bajo es menor que 15 (umbral provisional, documentado como tal).
- **FR-008**: Las carreras sugeridas son hasta 5 carreras activas de la universidad del usuario, ordenadas por la **correlación** entre el vector de 6 puntajes del usuario y el vector de pesos de la carrera (similitud coseno de ambos vectores centrados en su media). Los empates se ordenan por nombre. Solo se sugieren carreras con correlación mayor que 0. No se muestra un porcentaje de afinidad.
- **FR-009**: Se guarda **un único resultado por usuario** (las respuestas, los puntajes, el código y la versión del cuestionario). Volver a enviar el test lo reemplaza.
- **FR-010**: El perfil RIASEC de cada carrera vive en la tabla `carrera_dimensiones`, que carga la semilla de forma idempotente y se documenta como una aproximación elaborada por el autor.
- **FR-011**: La política de privacidad v2 agrega el dato "tus respuestas del test vocacional y tu resultado". Su finalidad es sugerirte carreras; solo tú lo ves, se guarda únicamente el último resultado y se borra al eliminar tu cuenta. El lenguaje es comprensible para una persona de 14 años.
- **FR-012**: Al aceptar una nueva versión de la política de privacidad, un usuario de 14 a 17 años (según su año de nacimiento al momento de aceptar) debe enviar `declaracionTutor: true`; si no lo hace, recibe 422 `tutor_requerido`. Se registra un consentimiento `tutor` con la versión aceptada de la política. La sesión indica si el usuario requiere tutor para que la pantalla de aceptación muestre la casilla.
- **FR-013**: Al anonimizar una cuenta se borra su resultado del test en la misma transacción.
- **FR-014**: La auditoría registra `test_completado` sin puntajes ni código.
- **FR-015**: Todas las respuestas de los endpoints del test usan `Cache-Control: no-store`. Las respuestas del navegador se borran al enviar y al cerrar sesión.
- **FR-016**: El aviso "Este resultado es orientativo, no es un diagnóstico" aparece en la introducción y en la pantalla de resultados.

### Contrato de la API (v1)

| Operación | Rol | Respuesta |
|---|---|---|
| `GET /api/v1/test-vocacional/cuestionario` | postulante, estudiante | 200 `{ version, escala: [{valor, texto}], items: [{id, texto}] }` (sin la dimensión de cada ítem) |
| `POST /api/v1/test-vocacional/respuestas` · body `{ version, respuestas: number[42] }` | postulante, estudiante | 201 `Resultado` · 422 `validacion` / `version_cuestionario_desactualizada` |
| `GET /api/v1/test-vocacional/resultado` | postulante, estudiante | 200 `Resultado` · 404 `sin_resultado` |
| `POST /api/v1/consentimientos` (cambio) · body `+ declaracionTutor?: boolean` | cualquiera | 422 `tutor_requerido` si es de 14 a 17 años y falta la declaración |

`Resultado = { version, codigo: "SIA", empates: Dimension[], pocoDiferenciado: boolean, puntajes: { R, I, A, S, E, C } (0–100), carreras: [{ id, nombre, codigo }], completadoEn }`

### Modelo de datos (migración solo de expansión)

Todas son tablas y valores nuevos: no se modifica ni se borra nada existente, así que no hace falta la fase de contracción. La migración se aplica antes del código nuevo, como ya hace el pipeline.

- `enum DimensionRiasec { R I A S E C }`
- `carrera_dimensiones (carrera_id FK → carreras ON DELETE CASCADE, dimension, peso decimal(3,2) 0–1, PK (carrera_id, dimension))`
- `resultados_test (usuario_id PK FK → usuarios ON DELETE CASCADE, universidad_id FK, version_cuestionario text, respuestas smallint[], puntajes jsonb, codigo char(3), completado_at timestamptz)`
- `AccionAuditoria` + `test_completado`
- Documento legal `privacidad` versión 2 (semilla)

### Key Entities

- **Cuestionario `riasec-v1`** (constante en el código): versión, escala y 42 ítems con `id`, `texto` y `dimension`.
- **Resultado del test**: uno por usuario; las respuestas, los puntajes, el código y la versión.
- **Perfil RIASEC de carrera**: 6 pesos por carrera.

## Success Criteria *(mandatory)*

- **SC-001**: Una persona completa el test y ve su resultado en menos de 10 minutos desde el celular.
- **SC-002**: El cálculo (puntajes, código, empates, perfil plano y carreras sugeridas) tiene pruebas unitarias con 100 % de ramas en `domain/`.
- **SC-003**: Las pruebas de integración cubren los 3 endpoints, el aislamiento por usuario y por rol, la validación, el reemplazo del resultado, el borrado al anonimizar y el reconsentimiento con tutor.
- **SC-004**: Un E2E con axe recorre registro → test → resultado → perfil sin violaciones de accesibilidad.
- **SC-005**: El PR pasa los 6 checks y se despliega por el pipeline normal (staging con humo → producción) antes del domingo 13/12/2026 en la noche.
- **SC-006**: El autor aprobó los 42 ítems y el mapeo de las 31 carreras antes de cargarlos en producción.

## Assumptions

- Los ítems y el mapeo son una **aproximación propia basada en la teoría de Holland**, sin validación psicométrica. Por eso el resultado se presenta como orientativo, y queda como trabajo futuro que los revise un orientador o la Escuela de Psicología.
- Según el reglamento de la Ley N.° 29733, una persona de 14 a 17 años puede consentir por sí misma si la información está en un lenguaje comprensible. Además, el proyecto mantiene la declaración de autorización del tutor que ya exige en el registro. Esta interpretación conviene confirmarla con la asesoría legal de la universidad.
- Fuera de alcance: el historial de resultados, el acceso del orientador a los resultados, los reportes agregados, guardar el avance en el servidor y retomar en otro dispositivo.
