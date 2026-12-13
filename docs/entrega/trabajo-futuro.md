# Trabajo futuro: lo que no entra en esta entrega

Fecha de corte: 2026-12-12. Esta entrega incluye F01 (autenticación, roles, perfiles y consentimiento), la mayor parte de la infraestructura de F02 (entornos, borde, CI/CD y prueba de carga) y el **test vocacional RIASEC (F05b)**, que se adelantó a la exploración guiada (ADR-010). Lo siguiente queda planificado, pero sin implementar.

## Funcionalidades del producto

La numeración sigue la priorización de [docs/01-analisis-requerimientos.md](../01-analisis-requerimientos.md) (tabla de funcionalidades).

| Funcionalidad | Requerimientos | Prioridad | Estado |
|---|---|---|---|
| **F04 · Exploración guiada** (pasiones → carreras → actividades → conclusión) | RF-24 a RF-28 | M (MVP) | **Siguiente fase** tras el test RIASEC (ADR-010). Sin especificación. Su modelo de datos (`exploraciones`, `carrera_pasiones`…) está diseñado en [docs/03](../03-modelo-datos.md) |
| **F05 · Motor de recomendaciones explicables** | RF-06, RF-07 | M (MVP) | Sin especificación. El resultado RIASEC ya está disponible como su primer factor (similitud con el perfil de cada carrera, `s_int` en [docs/04](../04-arquitectura-bajo-nivel.md)). Su caché en Redis está prevista en [docs/02 §7](../02-arquitectura-alto-nivel.md) |
| **F13 · Contenido destacado** (versión PC: panel de la universidad y carrusel de universidades públicas) | RF-30, RF-31 | S | Sin especificación |
| **Catálogo completo**: administración del catálogo base (universidad, carreras, áreas, pasiones, actividades, ponderaciones) y catálogo, ficha y comparación de carreras | RF-22, RF-29 (administración) · RF-08 a RF-10 (catálogo) | M (MVP) | Solo existe `GET /api/v1/carreras/opciones`, que alimenta los selectores del registro y del perfil. Lo sirven la caché del borde y Redis, con las 31 carreras de la UNSCH cargadas por la semilla. Faltan la administración, la ficha, la comparación y las áreas, pasiones y actividades. En la priorización de docs/01 son F02 y F03; la carpeta `specs/002-` del repositorio se usó para la infraestructura |

El resto de la priorización (F06–F12) es para las versiones 1.1, 1.2 y posteriores.

### Mejoras del test RIASEC (F05b)

El MVP se entregó con recortes deliberados ([specs/003](../../specs/003-test-riasec/spec.md), *Assumptions*):
- **Validación psicométrica** de los 42 ítems y del mapeo de las 31 carreras por un orientador o la Escuela de Psicología: hoy son una aproximación propia basada en la teoría de Holland, y por eso el resultado se presenta como orientativo.
- **Historial de resultados** (RF-05 completo): hoy se guarda solo el último.
- Guardar el avance en el servidor para retomar el test en otro dispositivo (hoy vive en `sessionStorage`).
- Acceso del orientador a los resultados, con consentimiento, y reportes agregados.
- Revisar el umbral provisional de "perfil poco diferenciado" (15 puntos) con datos reales.

## Infraestructura (F02)

### Fase 8 · Copias de seguridad (US5, T070–T082)

Las 13 tareas están pendientes. El diseño está en [specs/002…/contracts/respaldos.md](../../specs/002-infra-despliegue/contracts/respaldos.md) y en research R-13:
- respaldo diario de PostgreSQL de producción con un *cron* de Railway;
- cifrado con `age` y guardado en Cloudflare R2, fuera de Railway;
- ensayo de restauración automático en GitHub Actions, con verificación de los datos;
- reconciliación de las cuentas eliminadas tras una restauración;
- nueva versión de la política de privacidad.

**Hoy** la recuperación depende de lo que ofrezca Railway para PostgreSQL. No hay una copia propia fuera de la plataforma.

### Fase 9 · Monitoreo (US6, T083–T094)

Las 12 tareas están pendientes:
- Sentry en la API y en el frontend, con *source maps* y sin datos personales;
- monitor externo de disponibilidad y *heartbeat* del worker en Better Stack, con alertas por correo;
- simulación de una caída para medir que el aviso llega en menos de 5 minutos.

**Hoy** hay logs estructurados (JSON con `requestId`), métricas Prometheus en `/metrics` (bloqueadas en el borde) y el *healthcheck* que Railway usa al desplegar. No hay alertas fuera de Railway.

### Reducir la imagen Docker

La imagen de la API y del worker (`backend/Dockerfile`) ocupa **unos 893 MB** (`docker image inspect` de una compilación local del 2026-12-12). Ya es multietapa: compila aparte, copia solo las dependencias de producción y corre sin root. Sobre esa base, las opciones son:
- medir qué pesa más (`docker history` o `dive`);
- sacar el CLI de Prisma y sus motores (necesarios solo para `migrate deploy`) a una imagen o un paso propio de migraciones;
- quitar los motores de otras plataformas;
- probar una base más ligera que `node:22-bookworm-slim` (por ejemplo, `distroless`), manteniendo OpenSSL para Prisma.

Una imagen menor acorta los pasos `construir` y `desplegar` de cada despliegue y ocupa menos en GHCR.

### Otros pendientes de F02 (fase 11, pulido)

- **T104:** terminar de actualizar docs/02. Las §5 y §8 ya describen Workers y la zona `impulsov.com`; faltan la §9 (pipeline real), los ADR de infraestructura que research R-21 numeraba como ADR-010 y ADR-011 (el número ADR-010 lo tomó el test RIASEC: pasarán a ser ADR-011 y ADR-012) y el enlace desde el quickstart de F01.
- **T106:** documento de costos, con el costo medido tras 7 días (T110, SC-010).
- **T107:** revisión de los workflows (permisos mínimos y acciones fijadas).
- **T108:** pasada completa de pruebas.
- **T109:** guía para la temporada de admisión.
- **T111:** validación del runbook por otra persona del equipo.

## Pendiente de F01

- **T166 · Sesión de usabilidad** con 5 a 8 jóvenes (postulantes de 14 a 18 años y estudiantes). Necesita personas reales. El protocolo y la plantilla están en [usabilidad-f01.md](../../specs/001-auth-roles-consent/checklists/usabilidad-f01.md).
