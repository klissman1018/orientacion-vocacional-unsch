# Validación de F01 según el quickstart (T167)

**Fecha**: 2026-11-29 · **Rama**: `001-auth-roles-consent` · **Equipo**: PC de desarrollo con Windows 11 Pro, 16 hilos y 16 GB, Docker Desktop, Node 24.

**Resultado general**: ✅ **F01 validada**, con las desviaciones de la sección 7, ninguna bloqueante. Quedan pendientes, porque requieren personas reales o el despliegue:
- la sesión de usabilidad (T166, [usabilidad-f01.md](./usabilidad-f01.md));
- la prueba de carga completa de 500 VU ([quickstart §4.3](../quickstart.md)).

---

## §1 · Levantar el entorno local

| Paso | Resultado |
|---|---|
| `docker compose up -d` | ✅ PostgreSQL 16 y Redis 7 en marcha (healthy) |
| `npm ci` | ➖ No se reinstaló: las dependencias ya estaban instaladas desde el mismo `package-lock.json`. `npm ls --workspaces` no informa problemas y la CI ejecuta `npm ci` en cada push |
| `npm run db:migrate -w backend` | ✅ `prisma migrate status`: *Database schema is up to date* |
| `npm run db:seed -w backend` | ✅ Idempotente: "UNSCH, 31 carreras, 0 documento(s) legal(es) nuevo(s), administrador existente" |
| `npm run dev` | ⚠️→✅ La primera vez **falló en Windows** (desviación D-01, corregida). Después: API :3000, worker y Vite :5173 |
| `GET /health` | ✅ 200, `database: up`, `redis: up` |
| `/api/docs` | ✅ 200. Coincide con contracts/api-v1.md (T161): 107 respuestas de error documentadas, todas con `ProblemaDto`, y la cookie `rt` declarada |
| Proxy de Vite (`:5173/api/v1/...`) | ✅ 200 |
| Worker (`:3001/health`) | ✅ `database: up`, `redis: up` |
| Logs | ✅ JSON con `requestId` en cada línea de acceso |

## §2 · Pruebas automáticas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ ESLint sin errores ni advertencias, Prettier sin cambios, `tsc --noEmit` limpio en backend y frontend |
| `npm run test:unit -w backend -- --coverage` | ✅ 33 suites, 318 pruebas. Cobertura de `domain/` y `application/`: 99,41 % sentencias, 86,17 % ramas, 99,25 % funciones, 99,34 % líneas (umbral: 70 %) |
| `npm run test:unit -w frontend` | ✅ 15 archivos, 252 pruebas |
| `npm run test:integration -w backend` | ✅ 14 suites, 139 pruebas (PostgreSQL y Redis reales de `docker-compose.test.yml`) |
| `npm run test:e2e -w frontend` | ✅ 16 pruebas en Pixel 7 con `checkA11y` en cada pantalla. Corren sobre la base `orientacion_e2e`; al terminar: 0 usuarios en esa base y 0 cuentas `@prueba.local` en la de desarrollo |

Sin pruebas omitidas (`skip`/`only`).

## §3 · Validación por historia (filas 1 a 15)

Se ejecutó con `node tests/validacion/quickstart-f01.mjs` en un celular emulado (Pixel 7, Chromium), sobre un entorno **aislado** para no escribir en la base de desarrollo:
- base `orientacion_validacion` en el PostgreSQL de pruebas, migrada y sembrada con el `.env` real;
- API compilada en :3500 con `JWT_ACCESS_TTL=60`;
- build de producción servido con `vite preview` en :4175.

| # | Fila | Resultado | Evidencia |
|---|---|---|---|
| 1 | Registro de un postulante de 16 años con tutor | ✅ | `/inicio` en 2,0 s; consentimientos: `terminos`, `privacidad`, `tutor` |
| 2 | Registro con 13 años | ✅ | `/registro/menor`; usuarios en la BD: 2 → 2 |
| 3 | Registro con un correo ya registrado | ✅ | "Ya existe una cuenta con este correo. ¿Quieres ingresar?" |
| 4 | Bloqueo tras 5 fallos y acceso desde otro origen | ✅ | 5 mensajes genéricos; en el 6.º, con la contraseña correcta, bloqueo con cuenta regresiva desde 15:00; desde otra `X-Forwarded-For` → 200 |
| 5 | Renovación silenciosa (TTL de 60 s) | ✅ | Tras 65 s, `/auth/refresh` 200 y `/perfil` sin pedir la contraseña |
| 6 | Token copiado tras el cierre de sesión | ✅ | Logout 204; `GET /perfil` con el token anterior → 401 `sesion_invalida` |
| 7 | Postulante en la administración | ✅ | `/sin-permiso`, y `GET /admin/usuarios` → 403 `sin_permiso` |
| 8 | Guardado parcial del perfil | ✅ | El nombre se conserva al salir y volver; avance del 25 % con lo que falta |
| 9 | Postulante → estudiante | ✅ | Rol `estudiante` sin aprobación; 1 fila `cambio_rol` en auditoría |
| 10 | Primer ingreso del administrador inicial | ✅ | Pide cambiar la contraseña antes de continuar; después, aceptar los documentos con el texto de bienvenida |
| 11 | Orientador: crear, buscar, suspender y reactivar | ✅ | Aviso "Tu cuenta está suspendida…"; tras reactivarla entra (y debe cambiar la contraseña temporal) |
| 12 | Único administrador | ⚠️ ✅ | Ver D-02: su fila no ofrece "Suspender"; la API responde 409 `no_puede_suspenderse_a_si_mismo`; al eliminar su cuenta, 409 `ultimo_administrador` ("La universidad necesita al menos un administrador activo.") |
| 13 | Eliminar la cuenta y cancelar dentro del plazo | ✅ | Despedida con la fecha; al ingresar, `/cancelar-eliminacion`; tras cancelar: estado `activa` y perfil idéntico, fila por fila |
| 14 | Eliminar otra vez y `worker:anonimizar-ahora --vencer` | ✅ | "Cuentas anonimizadas: 1"; `usuarios.email` NULL; perfil vacío (`preferencias = {}`); 3 consentimientos conservados con 0 `ip` y 0 `email_tutor`; el mismo correo se registra de nuevo → 201 con otro id |
| 15 | Publicar la versión 2 de los términos e ingresar | ✅ | `legal:publicar` publicó la v2; al ingresar se pide aceptarla con "Actualizamos nuestras reglas…" |

## §4 · Carga (k6)

Script `tests/k6/auth.js` (T156), ejecutado con `grafana/k6:1.3.0` en Docker contra la API en perfil `loadtest`, con una base propia (`orientacion_carga`), a 50 y 150 VU. Rampa de 1 min, meseta de 2 min y bajada de 20 s. Tabla completa y lectura en [quickstart §4.2](../quickstart.md).

| Escenario | VU | ¿Umbrales? | Errores |
|---|---|---|---|
| 1 API en Docker | 50 | ✅ (login p95 236 ms, password 438 ms, sesión 15 ms, refresh 29 ms) | 0 % |
| 2 réplicas + nginx | 50 | ✅ (login 232 ms, password 431 ms) | 0 % |
| 1 API en Docker | 150 | ❌ registro p95 1,98 s, password 2,74 s | 0 % |
| 2 réplicas + nginx | 150 | ✅ (login 360 ms, registro 395 ms, password 622 ms, sesión 47 ms, refresh 84 ms) | 0 % |
| 1 API con Node nativo en Windows | 50 | ❌ registro 1,25 s, password 1,99 s | 0 % |

Verificación entre réplicas (T158, `node docker/verificar-replicas.mjs`): ✅ login en una réplica y refresh en la otra; los 5 fallos, repartidos entre ambas, producen el bloqueo; el límite de registros por IP se cuenta entre las dos.

## §5 · Accesibilidad

- E2E: `checkA11y` en todas las pantallas de contracts/ui-rutas.md, sin violaciones graves, con un solo `<h1>` y controles táctiles de al menos 44 px ✅. El foco va al primer error ✅.
- Lighthouse 13 (móvil, Accesibilidad): `/` 100 · `/ingresar` 100 · `/registro/datos` 100 · `/perfil` 100 ✅ (SC-010 pide ≥ 90).

## §6 · Lista de carreras

`CARRERAS_VERIFICADAS = true` en `backend/prisma/seed-data/carreras-unsch.ts` desde los commits `f8cf43b` (28 escuelas, 2026-11-28) y `6d7ae62` (31 escuelas: + Arquitectura, Ingeniería Ambiental y Psicología, que funcionan desde el semestre 2026-I, 2026-11-29). Las fuentes citadas en el archivo son el portal institucional y la lista de carreras de admisión de la UNSCH, además de dos notas oficiales sobre las escuelas nuevas.

Pendiente menor (D-06): cotejarla con el **PDF del prospecto de admisión vigente** cuando se publique, y confirmar la facultad de las 3 escuelas nuevas; el esquema de F01 aún no guarda la facultad.

---

## 7. Desviaciones

| ID | Desviación | Tratamiento |
|---|---|---|
| D-01 | `npm run dev` fallaba en Windows: la API y el worker ejecutaban `nest start --watch` sobre la misma carpeta `backend/dist` con `deleteOutDir`, y uno la borraba mientras el otro la usaba (`EPERM: operation not permitted, rmdir …\dist\…`) | **Corregida**: el worker de desarrollo compila en `backend/dist-worker` (`nest-cli.worker.json` y `tsconfig.worker.json`). Producción no cambia (`nest build` → `dist/`, `node dist/worker.js`) |
| D-02 | Fila 12: el resultado esperado ("La universidad necesita al menos un administrador activo." al suspender al único administrador) no se puede provocar. Mientras el actor es un administrador activo, el único administrador activo es él mismo, y primero aplica "no puedes suspenderte" | Comportamiento correcto: FR-029 se cumple por dos vías (no suspenderse a sí mismo, 409; no eliminar al último administrador, 409 `ultimo_administrador`). **Se corrigió el texto de la fila 12 del quickstart** |
| D-03 | §3 se ejecutó en una base aislada (`orientacion_validacion`) con la API compilada y `vite preview`, no en la base de desarrollo con `npm run dev` | A propósito: la validación crea cuentas, publica una versión de los términos y anonimiza una cuenta. §1 sí usó `npm run dev` con la base de desarrollo |
| D-04 | Fila 5 con `JWT_ACCESS_TTL=60` en lugar de esperar 15 minutos | Opción prevista en el propio quickstart |
| D-05 | Prueba de carga a 50 y 150 VU, no a 500 | La PC comparte la CPU entre la API, las bases y k6. Con una sola API, `password` y `registro` superan p95 < 1000 ms a 150 VU (límite de bcrypt en un *threadpool* de 8 hilos); con 2 réplicas cumple. **La prueba de 500 VU se hace en *staging* tras el despliegue** (quickstart §4.3) |
| D-06 | Carreras verificadas con el portal institucional y la lista de admisión, no con el PDF del prospecto | Ver §6 |
| D-07 | Lighthouse en `/registro/datos` y `/perfil` en modo *snapshot* | Esas pantallas no se pueden abrir con una navegación directa: una necesita la contraseña del paso 2, que vive solo en memoria, y la otra una sesión |
| D-08 | Durante la validación, las E2E antiguas habían dejado 67 cuentas `@prueba.local` en la base de desarrollo | **Corregida**: las E2E usan ahora `orientacion_e2e` y se vacían al terminar. Las 67 cuentas se borraron con `scripts/limpiar-usuarios-prueba.ts`; las cuentas reales y el administrador inicial no se tocaron |
