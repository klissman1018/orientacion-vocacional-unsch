# Secretos · inventario y rotación

> **Borrador.** El inventario completo, los procedimientos de rotación y qué hacer ante una filtración se escriben en T040, según [contracts/variables-y-secretos.md](../../specs/002-infra-despliegue/contracts/variables-y-secretos.md) §6. Por ahora este documento solo registra las fechas de caducidad.

Aquí **nunca** se escriben valores: solo nombres, dónde viven y fechas.

## Caducidades

| Secreto | Dónde vive | Permisos | Creado | Caduca |
|---|---|---|---|---|
| `CLOUDFLARE_BORDE_TOKEN` | GitHub Environment `infra` | Zona `impulsov.com`: *Zone Settings*, *Zone WAF*, *Cache Rules*, *Transform Rules*, *Single Redirect* y *DNS* (edición) | 2026-11-30 (T024) | **2027-11-30** |
| `CLOUDFLARE_LECTURA_TOKEN` | GitHub Environment `infra` | Los mismos, en solo lectura | 2026-11-30 (T024) | **2027-11-30** |
| `CLOUDFLARE_API_TOKEN` (staging) | GitHub Environment `staging` | Cuenta: *Workers Scripts* (edición). Zona `impulsov.com`: *Workers Routes* (edición), *Zone* (lectura) y *DNS* (edición) | 2026-11-30 (T024) | **2027-11-30** |
| `CLOUDFLARE_API_TOKEN` (production) | GitHub Environment `production` | Los mismos que el de staging, con un token distinto | 2026-11-30 (T024) | **2027-11-30** |

**Antes de que caduquen** (por ejemplo, a principios de noviembre de 2027): crea el token nuevo en Cloudflare con los mismos permisos, sustitúyelo en su GitHub Environment, comprueba el workflow que lo usa y, después, revoca el anterior. Actualiza esta tabla.
