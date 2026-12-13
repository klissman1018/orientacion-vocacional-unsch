---
description: "Lista de tareas de F05b · Test vocacional RIASEC (MVP, SDD ligero)"
---

# Tasks: F05b · Test vocacional RIASEC (MVP)

**Input**: [spec.md](./spec.md) · [revision-items-y-mapeo.md](./revision-items-y-mapeo.md)

**Tests**: obligatorios (constitución). Primero la prueba y verla fallar; luego implementar.

**Formato**: `[ID] [P?] [Etapa/Historia] Descripción`. `[P]` = paralelizable.

## Etapa 1 · Especificación y contenido

- [x] T001 [E1] Escribir `spec.md` con el cambio de dirección, el contrato y el modelo de datos
- [x] T002 [E1] Redactar los 42 ítems originales y la escala en `revision-items-y-mapeo.md`
- [x] T003 [E1] Redactar el mapeo RIASEC de las 31 carreras con sus justificaciones
- [x] T004 [P] [E1] Agregar la fila ADR-010 en `docs/02-arquitectura-alto-nivel.md` §11 y la nota de priorización en `docs/01-analisis-requerimientos.md`
- [x] T005 [E1] **Revisión del autor**: aprobar o corregir los ítems y el mapeo (bloquea T012 y T013 en producción, no el desarrollo)

## Etapa 2 · Backend y cálculo

### Pruebas primero

- [x] T006 [P] [US2] Unitarias de `domain/calculo-riasec.ts`: normalización, código, empates, perfil poco diferenciado, correlación, top 5, perfil plano y validación de 42 respuestas en 1–5
- [x] T007 [P] [US1] Unitarias del cuestionario `riasec-v1`: 42 ítems, 7 por dimensión, intercalados, ids únicos y textos sin repetir
- [x] T008 [P] [US4] Unitarias de la regla de reconsentimiento: el tutor se exige solo de 14 a 17 años y solo si la privacidad está pendiente
- [x] T009 [US1–US4] Integración (`backend/test/test-vocacional.e2e-spec.ts`): 401/403 por rol, GET cuestionario sin dimensiones, POST válido → 201, POST inválido → 422, versión desactualizada → 422, GET resultado 404 → 200, reemplazo al repetir, aislamiento entre usuarios, `no-store`, auditoría sin puntajes
- [x] T010 [US4] Integración: la anonimización borra `resultados_test`; aceptar la privacidad v2 siendo de 14 a 17 años sin declaración → 422 `tutor_requerido` y con declaración → consentimiento `tutor` v2

### Implementación

- [x] T011 [US1] Prisma: `DimensionRiasec`, `CarreraDimension`, `ResultadoTest` y `AccionAuditoria.test_completado`; migración `f05b_test_riasec` solo de expansión
- [x] T012 [US2] Semilla: `seed-data/carreras-riasec.ts` con el mapeo aprobado y upsert idempotente en `carrera_dimensiones`; comprobar que cada carrera tiene sus 6 pesos
- [x] T013 [US1] `domain/cuestionario-riasec-v1.ts`: la constante versionada con los ítems aprobados
- [x] T014 [US2] `domain/calculo-riasec.ts`: funciones puras
- [x] T015 [US1] `TestVocacionalModule` (api, application, infrastructure): controlador con roles postulante y estudiante, DTO validados, servicio que calcula, hace upsert y audita en una transacción, y repositorio
- [x] T016 [US4] Anonimización: borrar `resultados_test` en la transacción de `anonimizar-cuenta.service.ts`
- [x] T017 [US4] Política de privacidad v2 (`backend/prisma/legal/privacidad-v2.md`) en lenguaje para 14 años, y semilla de la versión 2
- [x] T018 [US4] Reconsentimiento: `declaracionTutor` en `AceptarConsentimientosDto`; regla de dominio en `consentimientos.ts`; el servicio exige la declaración y registra el consentimiento `tutor` de la v2; `requiereTutor` en la sesión o en los documentos pendientes
- [x] T019 [US1] Registrar el módulo en `app.module.ts` y comprobar `/api/v1/test-vocacional/*` con `no-store`

## Etapa 3 · Frontend

- [x] T020 [P] [US1] Vitest: almacenamiento de respuestas (guardar, leer, borrar al enviar y al cerrar sesión), validación de página completa y paginación de 7 × 6
- [x] T021 [P] [US2] Vitest: pantalla de resultados (código, 6 barras con tabla accesible, empates, perfil poco diferenciado, carreras y aviso)
- [x] T022 [US1] `features/test-vocacional/`: cliente de la API, `IntroTest`, `PaginaTest` (escala Likert accesible: radiogroup, áreas de 44 px y foco visible) y barra de progreso
- [x] T023 [US2] `ResultadoTest` con un gráfico de barras en SVG o CSS y una tabla alternativa
- [x] T024 [US3] Reemplazar la tarjeta "Muy pronto" de `InicioUsuario`: sin resultado, invitación al test; con resultado, el código, "Ver resultado" y "Repetir"
- [x] T025 [US3] Sección "Tu test vocacional" en el perfil
- [x] T026 [US4] `AceptarDocumentos`: casilla de declaración del tutor cuando `requiereTutor`; borrar las respuestas del test al cerrar sesión
- [x] T027 Rutas protegidas por rol (postulante y estudiante) y textos con el estilo Ruta Wari

## Etapa 4 · E2E, PR y despliegue

- [x] T028 E2E Playwright + axe (`frontend/e2e/test-vocacional.spec.ts`): registro → test (42 respuestas) → resultado → perfil → repetir
- [x] T029 ~~E2E: un menor acepta la privacidad v2 con la declaración del tutor~~ → **sustituida**: lo cubren la integración T010 (`test-vocacional.e2e-spec.ts`, 422 sin declaración y consentimiento `tutor` v2 con ella) y Vitest de `AceptarDocumentos`; además se verificó a mano en staging
- [x] T030 Correr local los 6 checks (gitleaks, lint, unitarias, integración, build y E2E)
- [x] T031 PR hacia `main` con el resumen y la evidencia; esperar los 6 checks en verde (PR #32)
- [x] T032 Fusión → despliegue: staging con humo → producción con comprobación; verificar en impulsov.com con una cuenta de prueba (2026-12-12: staging SIE con 5 carreras; producción RSI con aviso de empate y 5 carreras)
- [x] T033 Actualizar `docs/entrega/criterios.md` y `trabajo-futuro.md` (el test pasa a estar hecho)

## Dependencias

- E1 → E2 → E3 → E4. T005 (tu revisión) solo bloquea cargar los ítems y el mapeo definitivos: el desarrollo avanza con la versión propuesta y se ajusta después.
- T011 antes que T012 y T015 · T013 y T014 antes que T015 · T018 antes que T026.
- Pasos manuales tras el despliegue (2026-12-12, staging y producción): `seed.js --solo-riasec` y publicación de la privacidad v2, con la caché del borde purgada. Registro en [docs/operacion/runbook.md §3.1](../../docs/operacion/runbook.md#31-f05b-pasos-manuales-del-test-riasec-2026-12-12).
