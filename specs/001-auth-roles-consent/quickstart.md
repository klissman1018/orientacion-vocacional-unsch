# Quickstart · Validación de F01

Esta guía sirve para levantar el entorno y comprobar, de punta a punta, que F01 cumple la especificación. Los detalles de cada endpoint están en [contracts/api-v1.md](./contracts/api-v1.md) y los de las tablas en [data-model.md](./data-model.md).

## Requisitos previos

- Node.js ≥ 22.12 y npm ≥ 10
- Docker Desktop (con Docker Compose v2)
- Navegadores de Playwright: `npx playwright install chromium`
- k6 (solo para la prueba de carga)

## 1. Levantar el entorno local

```bash
cp .env.example .env          # completar ADMIN_INICIAL_EMAIL, ADMIN_INICIAL_PASSWORD y JWT_SECRET
docker compose up -d          # PostgreSQL 16 en :5432 y Redis 7 en :6379
npm ci                        # instala los workspaces backend y frontend
npm run db:migrate -w backend # prisma migrate dev
npm run db:seed -w backend    # UNSCH, carreras, administrador inicial y documentos legales v1
npm run dev                   # API :3000 + worker + Vite :5173 (con proxy de /api)
```

**Resultado esperado**:
- `GET http://localhost:3000/health` → 200 con `database: up` y `redis: up`.
- `http://localhost:3000/api/docs` muestra Swagger con los endpoints de [contracts/api-v1.md](./contracts/api-v1.md).
- Los logs salen en JSON con `requestId`.

## 2. Pruebas automáticas

```bash
npm run lint                               # ESLint + Prettier + tsc --noEmit
npm run test:unit -w backend -- --coverage # Jest; dominio y aplicación ≥ 70 %
npm run test:unit -w frontend              # Vitest; esquemas Zod con los mismos casos y cliente HTTP
docker compose -f docker-compose.test.yml up -d
npm run test:integration -w backend        # Supertest contra PostgreSQL y Redis reales
npm run test:e2e -w frontend               # Playwright (perfil Pixel 7) + axe
```

**Resultado esperado**: todo en verde, sin pruebas omitidas; el reporte de cobertura de Jest supera el umbral.

## 3. Validación manual por historia (desde el celular o con DevTools en 390 × 844)

| # | Pasos | Resultado esperado | Spec |
|---|---|---|---|
| 1 | En `/`, CREAR MI CUENTA → "Estoy por postular" → correo y contraseña `clave1234` → año 2010 → marcar tutor, términos y privacidad → CREAR MI CUENTA | Llega a `/inicio` con el saludo de Wari en menos de 2 minutos. En la BD hay 3 filas en `consentimientos` (terminos, privacidad y tutor) | US1, SC-001, SC-003 |
| 2 | Repetir con el año 2013 | Pantalla `/registro/menor`; en la BD no hay ningún usuario nuevo | FR-005a |
| 3 | Repetir con el mismo correo en otra pestaña | Mensaje "Ya existe una cuenta con este correo" | FR-002 |
| 4 | Cerrar sesión e ingresar 5 veces con una contraseña incorrecta, y una sexta con la correcta; después, desde otra red o con otra `X-Forwarded-For`, ingresar con la contraseña correcta | Las 5 primeras muestran el mensaje genérico; la sexta muestra el bloqueo con cuenta regresiva de 15 min; desde el otro origen entra sin bloqueo | US2, SC-005 |
| 5 | Ingresar bien, esperar más de 15 minutos (o poner `JWT_ACCESS_TTL=60s` en `.env`) y navegar | No se pide la contraseña; en Red se ve `/auth/refresh` 200 | FR-013, SC-006 |
| 6 | Copiar el access token, cerrar sesión y llamar `GET /api/v1/perfil` con ese token | 401 | FR-014, SC-007 |
| 7 | Como postulante, abrir `/admin/usuarios` y llamar `GET /api/v1/admin/usuarios` | `/sin-permiso` y 403 | US3, SC-004 |
| 8 | En `/perfil`, guardar solo los nombres, salir y volver | El nombre sigue ahí y el avance muestra lo que falta | US4 |
| 9 | "Ya ingresé, ahora soy estudiante" → elegir carrera y ciclo 1 | El rol cambia sin aprobación; `auditoria` registra `cambio_rol` | FR-023 |
| 10 | Con el administrador inicial: ingresar | Se pide cambiar la contraseña antes de continuar | FR-022 |
| 11 | Crear un orientador, buscarlo, suspenderlo e intentar ingresar con él; reactivarlo | Aviso de cuenta suspendida; tras reactivarlo, entra | US5 |
| 12 | Intentar suspender al único administrador | Mensaje "La universidad necesita al menos un administrador activo." | FR-029 |
| 13 | Como postulante, eliminar la cuenta; volver a ingresar dentro del plazo y cancelar | La cuenta vuelve intacta | US6, FR-031a |
| 14 | Volver a eliminarla y forzar el vencimiento: `npm run worker:anonimizar-ahora -w backend -- --vencer` | `usuarios.email` es `NULL` y `perfiles` está vacío; los consentimientos se conservan sin `ip` ni `email_tutor`; se puede registrar el mismo correo de nuevo | FR-031b, FR-032, SC-008 |
| 15 | Publicar la versión 2 de los términos: `npm run legal:publicar -w backend -- --tipo=terminos --archivo=prisma/legal/terminos-v2.md` e ingresar | Se pide aceptar la nueva versión antes de continuar | FR-009 |

## 4. Carga (k6)

```bash
npm run build && npm run start:prod -w backend   # API compilada (2 réplicas con el perfil "replicas" de docker-compose)
k6 run tests/k6/auth.js -e BASE_URL=http://localhost:3000
```

**Umbrales del script**:
- `http_req_duration{endpoint:login}`, `{endpoint:registro}` y `{endpoint:password}`: p95 < 1000 ms (SC-009; constitución v1.1.0, principio IV).
- `{endpoint:sesion}` y `{endpoint:refresh}`: p95 < 500 ms (constitución).
- `http_req_failed` < 1 %.
- Escenario `ramping-vus` hasta 500 usuarios virtuales.
- El bloqueo por intentos se desactiva **solo** en este perfil con `LOGIN_LOCK_DISABLED=true` y `NODE_ENV=loadtest`; la API se niega a arrancar con esa opción en `production`.

## 5. Accesibilidad

Las pruebas E2E ejecutan axe en cada pantalla de [contracts/ui-rutas.md](./contracts/ui-rutas.md), sin violaciones `serious` ni `critical`. Además, Lighthouse en `/`, `/registro/datos`, `/ingresar` y `/perfil` debe dar Accesibilidad ≥ 90 (SC-010).
