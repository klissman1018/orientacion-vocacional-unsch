# Contrato: borde de Cloudflare (`infra/cloudflare/borde.json`)

`borde.mjs aplicar` deja la zona `impulsov.com` exactamente así, y `borde.mjs --verificar` falla si encuentra diferencias. Los valores secretos (`${…}`) se leen de variables de entorno en el momento de aplicar. Plan: **Free**.

## 1. DNS

| Nombre | Tipo | Contenido | Proxy | Lo gestiona |
|---|---|---|---|---|
| `impulsov.com` | (dominio propio del Worker) | Worker `impulsov` | 🟠 | `wrangler` |
| `staging` | (dominio propio del Worker) | Worker `impulsov-staging` | 🟠 | `wrangler` |
| `www` | `AAAA` | `100::` | 🟠 | `borde.mjs` |
| `api` | `CNAME` | `<destino de Railway del servicio api, production>` | 🟠 (primero ⚪ hasta emitir el certificado, R-11) | `borde.mjs` |
| `api-staging` | `CNAME` | `<destino de Railway del servicio api, staging>` | 🟠 (igual) | `borde.mjs` |
| `_railway-verify.api`, `_railway-verify.api-staging` (los que indique Railway) | `TXT` | valor de Railway | ⚪ | `borde.mjs` |

No hay registros de más de un nivel de subdominio.

## 2. Ajustes de zona

| Ajuste | Valor |
|---|---|
| SSL/TLS | `strict` (Full strict) |
| Versión mínima de TLS | `1.2` |
| TLS 1.3 | `on` |
| Always Use HTTPS | `on` |
| Automatic HTTPS Rewrites | `on` |
| HSTS | `enabled`, `max_age=31536000`, `include_subdomains=true`, `preload=false`, `nosniff=true` |
| Brotli / compresión | `on` (valor por defecto) |
| Security Level | `medium` (valor por defecto) |
| Bot Fight Mode | `off` (no se puede saltar con reglas, R-12) |

## 3. Redirecciones (`http_request_dynamic_redirect`)

| ref | Expresión | Acción |
|---|---|---|
| `www-a-raiz` | `http.host eq "www.impulsov.com"` | 301 a `concat("https://impulsov.com", http.request.uri.path)`, conservando la consulta |

## 4. Reglas personalizadas del WAF (`http_request_firewall_custom`)

| ref | Expresión | Acción |
|---|---|---|
| `bloquear-internos` | `(http.host in {"api.impulsov.com" "api-staging.impulsov.com"} and http.request.uri.path eq "/metrics") or (http.host eq "api.impulsov.com" and starts_with(http.request.uri.path, "/api/docs"))` | `block` |
| `prueba-carga` (temporal, solo la crea `carga.yml`) | `http.host eq "api-staging.impulsov.com" and any(http.request.headers["x-prueba-carga"][*] eq "${SECRETO_CARGA}")` (alternativa: `ip.src eq <runner>`) | `skip` → fase `http_ratelimit` |

`borde.mjs --verificar` informa la regla `prueba-carga` como diferencia (sobrante) y oculta el valor de la cabecera; durante una ejecución de `carga.yml` esa diferencia es esperada. La crean y la borran `borde.mjs regla-carga crear|borrar` (con `CLOUDFLARE_WAF_TOKEN`), que añaden o quitan solo esa regla, sin reemplazar la fase. El *Cloudflare Free Managed Ruleset* queda activo con su configuración por defecto.

## 5. Límite de peticiones (`http_ratelimit`, 1 regla)

| Campo | Valor |
|---|---|
| ref | `limite-auth` |
| Expresión | `http.request.uri.path in {"/api/v1/auth/login" "/api/v1/auth/registro" "/api/v1/auth/password"}` |
| Características | `ip.src` (y `cf.colo.id`, obligatoria) |
| Periodo | 10 s |
| Peticiones por periodo | 50 (≈ 300 por minuto) |
| Mitigación | `block` durante 10 s, respuesta 429 con un JSON tipo Problem Details: `{"type":"about:blank","title":"Demasiadas solicitudes","status":429,"code":"limite_borde"}` |

## 6. Caché (`http_request_cache_settings`)

| ref | Expresión | Acción |
|---|---|---|
| `cache-publico-api` | `http.host in {"api.impulsov.com" "api-staging.impulsov.com"} and http.request.method eq "GET" and (starts_with(http.request.uri.path, "/api/v1/carreras/opciones") or http.request.uri.path eq "/api/v1/documentos-legales/vigentes") and not any(lower(http.request.headers.names[*])[*] eq "authorization")` | `cache: true`; `edge_ttl.mode = respect_origin`; `browser_ttl.mode = respect_origin` |
| `sin-cache-api` | `http.host in {"api.impulsov.com" "api-staging.impulsov.com"} and not (<expresión anterior>)` | `cache: false` |

Frontend (Workers, `frontend/public/_headers`):
```text
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.impulsov.com https://api-staging.impulsov.com https://*.ingest.sentry.io; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Content-Type-Options: nosniff
```
`lower()` es necesario (T056, 2026-12-02): `http.request.headers.names` conserva las mayúsculas que envía el cliente con HTTP/1.1. Sin él, `Authorization` no se excluía (fila 12).

La disponibilidad de `http.request.headers.names` en las reglas de caché del plan gratuito se comprueba al aplicar. Alternativa: `len(http.request.headers["authorization"]) eq 0`. Además, el frontend nunca envía `Authorization` a estas rutas.

`index.html` conserva el valor por defecto de Workers (`public, max-age=0, must-revalidate`). La CSP exacta se valida con las E2E y el humo (T066, 2026-12-11): `vite preview` sirve las mismas cabeceras (`vite.config.ts`) y el humo escucha `securitypolicyviolation`. `style-src 'unsafe-inline'` se eliminó porque el build no lo necesita (React aplica `style` por CSSOM). Zod 4 se configura con `jitless` (`frontend/src/shared/validacion/zod.ts`, impuesto por ESLint), porque su comprobación de `new Function('')` provocaba una violación de `script-src` en cada formulario.

## 7. Transformaciones

| Fase | ref | Expresión | Acción |
|---|---|---|---|
| `http_request_late_transform` | `origen-prod` | `http.host eq "api.impulsov.com"` | `set` cabecera `X-Origen-Borde: ${ORIGEN_BORDE_PROD}` |
| `http_request_late_transform` | `origen-staging` | `http.host eq "api-staging.impulsov.com"` | `set` cabecera `X-Origen-Borde: ${ORIGEN_BORDE_STAGING}` |
| `http_response_headers_transform` | `noindex-staging` | `http.host in {"staging.impulsov.com" "api-staging.impulsov.com"}` | `set` `X-Robots-Tag: noindex, nofollow` |
| `http_response_headers_transform` | `noindex-api` | `http.host eq "api.impulsov.com"` | `set` `X-Robots-Tag: noindex` |
| `http_response_headers_transform` | `assets-html-sin-cache` | `http.host in {"impulsov.com" "staging.impulsov.com"} and starts_with(http.request.uri.path, "/assets/") and any(http.response.headers["content-type"][*] contains "text/html")` | `set` `Cache-Control: no-store` |

Motivo de `assets-html-sin-cache` (T057): Workers responde a un archivo inexistente de `/assets/` con `index.html` y le aplica `_headers`. Sin esta regla, el navegador guardaría ese HTML un año en lugar del *chunk* (comprobado con `wrangler dev`).

Cloudflare elimina la cabecera `X-Origen-Borde` que envíe un cliente, porque la regla la reemplaza con `set`.

## 8. Comportamiento observable (lo que verifica `tests/validacion/borde-f02.mjs`)

| # | Petición | Respuesta esperada |
|---|---|---|
| 1 | `http://impulsov.com/ingresar` | 301 → `https://impulsov.com/ingresar` |
| 2 | `https://www.impulsov.com/perfil?x=1` | 301 → `https://impulsov.com/perfil?x=1` |
| 3 | `https://impulsov.com/perfil` | 200 HTML de la SPA; `strict-transport-security` con `max-age≥15552000; includeSubDomains` |
| 4 | `https://impulsov.com/assets/<archivo>.js` | 200; `cache-control` contiene `immutable`. Un `/assets/` inexistente responde `no-store` |
| 5 | `GET https://api.impulsov.com/api/v1/carreras/opciones` × 2 | La 2.ª con `cf-cache-status: HIT` |
| 6 | `GET https://api.impulsov.com/api/v1/auth/sesion` (sin token) | 401, `cache-control: no-store`, sin `HIT` |
| 7 | Tandas de 10 `POST https://api-staging.impulsov.com/api/v1/auth/login` cada 0,8 s desde una IP, hasta la primera 429 del borde (máximo 120, en menos de 10 s) | Alguna 429 del borde (`code: limite_borde`). El contador del borde tarda "unos segundos" en actualizarse (documentación de Cloudflare): con 60 peticiones, las 10 de margen sobre el umbral llegaban antes de que actuara (2026-12-11) |
| 8 | `https://staging.impulsov.com/` | `x-robots-tag: noindex, nofollow` |
| 9 | `https://api.impulsov.com/metrics` y `/api/docs`; en staging, `/metrics` | 403 del borde. En staging, `/api/docs` llega a la API (Swagger, `SWAGGER_HABILITADO=true`; R-10) |
| 10 | Petición directa al destino de Railway con `Host: api.impulsov.com` y sin `X-Origen-Borde` a `/api/v1/carreras/opciones` | 403 `origen_no_permitido`; `/health` → 200 |
| 11 | SSL Labs (`api.ssllabs.com/api/v3/analyze`) sobre `impulsov.com`, `api.impulsov.com`, `staging.impulsov.com` y `api-staging.impulsov.com` | Calificación `A` o `A+` en los cuatro (SC-005) |
| 12 | `GET https://api.impulsov.com/api/v1/carreras/opciones` × 3 con `Authorization: Bearer x` | Ninguna con `cf-cache-status: HIT` (FR-025) |
| 13 | `GET https://impulsov.com/` y `/ingresar` con cabeceras de navegador (`Accept: text/html`, `User-Agent` de Chrome móvil) | 200 y ningún `<script>` de otro origen ni en línea: la CSP `script-src 'self'` los bloquearía. Cloudflare solo inyecta en el HTML de navegadores (Web Analytics, 2026-12-11) |

La prueba 7 solo se ejecuta contra staging y con la opción `--incluir-limite`, para no bloquear la IP del equipo en producción.
