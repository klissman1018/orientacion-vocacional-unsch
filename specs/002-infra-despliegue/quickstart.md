# Quickstart: validación de F02 · Infraestructura y despliegue

Guía para comprobar de punta a punta que F02 cumple la [spec](./spec.md). Las tareas que solo puede hacer el dueño de las cuentas están en `docs/operacion/runbook.md`, marcadas **[DUEÑO]**. Esta guía supone que ya se hicieron.

## 0. Requisitos previos

- **Cuentas** (dueño): Railway (Hobby), Cloudflare (zona `impulsov.com` activa), Sentry, Better Stack y GitHub (admin del repositorio).
- **Configurado** según el runbook:
  - proyecto de Railway con los entornos `production` y `staging` y sus servicios ([contracts/variables-y-secretos.md](./contracts/variables-y-secretos.md));
  - bucket de R2 con su ciclo de vida;
  - GitHub Environments con sus secretos;
  - *branch protection* de `main`;
  - primer certificado de Railway emitido;
  - `borde.mjs aplicar` ejecutado.
- **En local**: Node 22, Docker (k6 por imagen) y `npx playwright install chromium`.

## 1. Comprobaciones locales (antes del primer despliegue)

```bash
npm run lint && npm run test:unit && npm run test:integration   # incluye los cambios del backend y del frontend
node --test infra/                                              # railway.mjs y borde.mjs con la API simulada
docker build -f backend/Dockerfile --build-arg APP_VERSION=local -t impulsov-api:local .
docker run --rm impulsov-api:local npx prisma --version         # el CLI de Prisma está en la imagen (comando previo)
docker build -t impulsov-respaldo:local docker/respaldo
gitleaks git --redact                                           # historial completo: 0 hallazgos (SC-006)
```

**Esperado**: todo en verde y gitleaks sin hallazgos.

## 2. Configuración de Railway y del borde

```bash
node infra/railway/railway.mjs verificar          # con el token de cada entorno: réplicas, healthcheck, comando previo, serverless
node infra/cloudflare/borde.mjs --verificar       # la zona coincide con borde.json
node infra/cloudflare/certificado-origen.mjs api.impulsov.com api-staging.impulsov.com
```

**Esperado**: sin diferencias, y los certificados de origen válidos para el nombre, con al menos 21 días de vigencia.

## 3. Despliegue continuo (US2 · SC-001, SC-002)

| # | Acción | Resultado esperado |
|---|---|---|
| 1 | Merge a `main` de un PR con un cambio visible (por ejemplo, un texto de la bienvenida) | `deploy.yml` termina en verde. El resumen muestra `promovida` y una duración < 15 min. El cambio se ve en `https://impulsov.com`. Tras una semana: al menos 9 de cada 10 ejecuciones de `deploy.yml` terminan en < 15 min (SC-001) |
| 2 | `curl -s https://api.impulsov.com/health` y la versión en Sentry/logs | `status: ok`; `APP_VERSION` = SHA del merge |
| 3 | Desplegar una rama de prueba con la API rota al arrancar (`workflow_dispatch` con `sha` de esa rama; un commit fuera de `main` solo llega a staging) | Falla en `staging.api`; producción sigue con el SHA anterior; se abre el issue `despliegue-fallido` |
| 4 | Igual, con una migración inválida | Falla en el comando previo de staging; el esquema de producción no cambia (`prisma migrate status`, desde el runbook) |
| 5 | Igual, con el humo roto (por ejemplo, una CSP que bloquea la API) | Falla `staging.humo`; producción intacta |
| 6 | Igual, con un fallo que solo aparece en la comprobación de producción (variable de prueba `HUMO_FORZAR_FALLO=1` en el environment `production`) | Se ejecuta `revertir`: la API, el worker y el frontend vuelven a la versión anterior en menos de 10 min; resultado `revertida`; issue abierto |
| 7 | Dos merges seguidos | La segunda ejecución espera a la primera (concurrencia `deploy`) |
| 8 | Reversión manual según el runbook | La versión anterior queda activa en menos de 10 min (FR-015) |
| 9 | Igual que la fila 3, con un **build roto** (por ejemplo, un error de tipos en una rama de prueba) | Falla en `construir`; ni staging ni producción cambian; issue abierto |

## 4. Entornos, HTTPS y borde (US1, US4 · SC-004, SC-005)

```bash
node tests/validacion/borde-f02.mjs                     # tabla de contracts/borde-cloudflare.md §8 (filas 1–6, 8–10, 12 y 13)
node tests/validacion/borde-f02.mjs --incluir-limite    # fila 7: 429 del borde, solo contra staging
node tests/validacion/borde-f02.mjs --ssllabs           # fila 11: calificación A o A+ en los 4 hosts de los dos entornos (tarda unos minutos)
node tests/validacion/aula-simulada.mjs --confirmar     # aula de 40 registros desde una IP en 1 min contra staging → 0 respuestas 429 (crea cuentas aula-*@prueba.local)
```

Además, desde un **celular con datos móviles**:
1. `http://impulsov.com`, `www.impulsov.com` y `https://impulsov.com/perfil` terminan en `https://impulsov.com/...`.
2. Registrarse con una cuenta de prueba en **staging**, cerrar la pestaña, volver y seguir con la sesión iniciada (refresh entre `staging.impulsov.com` y `api-staging.impulsov.com`).
3. Abrir `https://impulsov.com`: no hay sesión (FR-004), y no se ve el aviso de entorno de pruebas, que en staging sí aparece.

**Caché (SC-004)**: el script hace 20 peticiones repetidas al catálogo y a los documentos legales, y espera al menos 18 `HIT`. Ninguna respuesta de `/auth/*`, `/perfil` o `/admin/*` es `HIT`, y tampoco el catálogo pedido con `Authorization` (fila 12).

## 5. Escalabilidad y disponibilidad (US3 · SC-009)

1. Con k6 en modo lectura en bucle durante 3 min contra producción (`tests/k6/humo.js -e MODO=lectura -e DURACION=3m`), reiniciar **una** réplica de `api` desde el panel de Railway.
2. **Esperado**: al menos el 99 % de `checks` correctos y ninguna sesión perdida (la renovación sigue funcionando).

## 6. Staging que duerme (FR-018a)

1. No usar staging durante 30 min tras un despliegue.
2. **Esperado**: Railway muestra `postgres` de staging en `SLEEPING` y `worker` detenido tras salir por inactividad (log "Sin trabajos en 15 min: el worker de staging se detiene"). `api` y `redis` siguen activos (desviación aceptada, R-08).
3. Abrir `https://staging.impulsov.com`: la aplicación funciona (PostgreSQL despierta con la primera consulta). `despertar-staging.yml` vuelve a levantar el worker.

## 7. Respaldos y restauración (US5 · SC-007)

1. Al día siguiente del primer despliegue, en R2 existe `produccion/AAAA/MM/DD/orientacion-*.dump.age` con su `.sha256`, y el heartbeat de Better Stack está en verde.
2. **Aviso de fallo**: cambiar `R2_BUCKET` a un valor inválido en el servicio `respaldo` y ejecutarlo a mano (*Run now*).
   - **Esperado**: correo de Better Stack el mismo día.
   - Restaurar el valor.
3. **Ensayo**: ejecutar `restauracion.yml` (*Run workflow*).
   - **Esperado**: todas las etapas en verde, RPO observado ≤ 24 h, RTO del ensayo con su duración, y el log sin filas ni datos personales (revisar el log completo).
   - Registrar la fila en `docs/operacion/restauraciones.md`.
4. **Acceso**: intentar descargar el objeto sin credenciales (URL pública de R2). **Esperado**: no existe acceso público.

## 8. Observabilidad (US6 · SC-008)

1. **Aviso de caída**: en staging no hay monitor, así que se simula en producción en una ventana de bajo uso. Poner temporalmente `/health` del monitor de Better Stack apuntando a `https://api.impulsov.com/health-inexistente`, o pausar `api` con 0 réplicas solo si el dueño lo aprueba.
   - **Esperado**: correo en menos de 5 minutos y otro al recuperarse.
2. **Errores**: provocar un error controlado en staging (`GET /api/v1/__error-prueba`, disponible solo con `SENTRY_ENVIRONMENT=staging`) y un error del frontend (botón oculto en `?probar-sentry=1`, solo en staging).
   - **Esperado**: los dos aparecen en Sentry con `environment=staging`, `release=<sha>` y `requestId`, sin correos, tokens ni cuerpos.
3. **Logs**: buscar en Railway un `requestId` de una petición del humo. **Esperado**: aparecen sus líneas, aunque las hayan atendido réplicas distintas.

## 9. Secretos (US7 · SC-006)

| # | Acción | Esperado |
|---|---|---|
| 1 | `gitleaks git --redact` sobre todo el historial | 0 hallazgos |
| 2 | PR de prueba que añade `AKIA…` con formato real en un archivo | El job `secretos` falla y no se puede fusionar |
| 3 | Comparar los secretos de staging y producción (en Railway, por nombre; el dueño revisa los valores) | Ninguno se repite, salvo `SENTRY_DSN` (un solo proyecto de Sentry por diseño, separado con `SENTRY_ENVIRONMENT`) |
| 4 | Arrancar la API con `NODE_ENV=production` sin `ORIGEN_BORDE_SECRETO` (en local) | Se niega a arrancar con un mensaje claro |
| 5 | Rotación de prueba de `ORIGEN_BORDE_SECRETO` en staging según `docs/operacion/secretos.md` | Sin errores 403 durante la rotación |

## 10. Prueba de carga de 500 usuarios (US8 · SC-003)

1. Ejecutar `carga.yml` con `max_vus=500`.
2. **Esperado**:
   - p95 < 1000 ms en login, registro y password;
   - p95 < 500 ms en sesion, refresh y catálogo;
   - `http_req_failed` < 1 %.
3. El job deja staging en su configuración normal: 1 réplica, `NODE_ENV=production`, `LOGIN_LOCK_DISABLED=false`, regla temporal borrada y 0 cuentas `k6-*`.
4. Registrar los resultados en `docs/operacion/carga-500.md`, incluido el catálogo con y sin caché del borde.
5. Si no se cumplen los umbrales: analizar el cuello de botella (CPU por bcrypt → más réplicas o más vCPU, nunca bajar `BCRYPT_COST`) y repetir.

## 11. Costo (SC-010)

1. Tras 7 días, el panel *Usage* de Railway proyecta el mes en ≤ 15 USD, con un objetivo de 5 a 10 USD.
2. La alerta de 10 USD y el límite duro de 15 USD están configurados.
3. Registrar en `docs/operacion/costos.md` el costo medido por servicio frente a la estimación de [research R-18](./research.md).

## 12. Documentación (SC-011)

Una persona del equipo que no hizo F02 sigue el runbook y completa:
- una reversión manual (§3, fila 8);
- un ensayo de restauración (§7, paso 3).

Se anotan las dudas y se corrige el runbook.

## Resultado

Se registra en `specs/002-infra-despliegue/checklists/validacion-f02.md`: una fila por sección, con la evidencia (enlaces a ejecuciones de Actions y capturas de SSL Labs), las desviaciones y el costo medido.
