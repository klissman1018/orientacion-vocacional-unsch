# Seguridad de dependencias

Registro de los hallazgos de `npm audit`, de cómo se resolvieron y de los riesgos aceptados. Se actualiza cada vez que cambian las dependencias o aparece un aviso nuevo.

**Última revisión**: 2026-11-29 · rama `002-infra-despliegue` (F02, fases 1 y 2: se añade `wrangler`; `prisma` pasa a producción y `esbuild` se declara en el backend).

## 1. Scripts de instalación (`allowScripts`)

npm 11 no ejecuta los scripts `preinstall`, `install` ni `postinstall` de un paquete hasta que se aprueban. La decisión queda en el bloque `allowScripts` del `package.json` raíz.

| Paquete | Decisión | Motivo |
|---|---|---|
| `prisma`, `@prisma/client`, `@prisma/engines` | Aprobado | Descargan los motores de Prisma (consultas y esquemas) y generan el cliente |
| `bcrypt` | Aprobado | Carga el binario nativo ya compilado (`node-gyp-build`); se usa para las contraseñas |
| `esbuild` | Aprobado | Comprueba el binario de la plataforma; lo usan Vite y `wrangler` (la misma versión, 0.28.2) |
| `workerd` | Aprobado | Lo trae `wrangler` (F02, solo desarrollo y despliegue). Como `esbuild`, su `postinstall` solo comprueba el binario de la plataforma (`@cloudflare/workerd-*`, dependencia opcional) y lo descarga si falta; no compila nada |
| `msgpackr-extract` | Aprobado | Binario nativo opcional que acelera MessagePack en BullMQ; el script solo elige el binario ya compilado |
| `@parcel/watcher` | Denegado | Lo trae Jest (solo desarrollo). Su script solo compila desde el código fuente si se define `npm_config_build_from_source=true`; el binario ya compilado funciona sin él |
| `@scarf/scarf` | Denegado | Solo envía telemetría de instalación |

Las aprobaciones de la tabla fijan una versión exacta (por ejemplo, `prisma@6.19.3`). Al actualizar uno de esos paquetes, npm pedirá aprobarlo de nuevo con `npm install-scripts ls` y `npm install-scripts approve <paquete>`. Después, `npm rebuild <paquete>` ejecuta el script.

### Dependencias nuevas de F02

| Paquete | Dónde | Por qué | Versión |
|---|---|---|---|
| `wrangler` | `frontend` (`devDependencies`) | Desplegar el frontend como Worker de archivos estáticos ([F02 research R-01](../specs/002-infra-despliegue/research.md)) | `4.162.0` exacta, publicada el 2026-11-13. Se eligió una versión con al menos dos semanas de antigüedad, no la última (4.169.1, del 2026-11-29), para reducir el riesgo de cadena de suministro |
| `prisma` (CLI) | `backend`: de `devDependencies` a `dependencies` | El comando previo al despliegue de Railway (`npx prisma migrate deploy`) se ejecuta en la imagen de la API ([F02 R-07](../specs/002-infra-despliegue/research.md)). La imagen copia los motores (`@prisma/engines`) de la etapa de compilación, porque las dependencias de producción se instalan sin scripts | `^6.19.3`, sin cambio de versión |
| `esbuild` | `backend` (`devDependencies`) | Compila los scripts puntuales a `dist/scripts/*.js` (`npm run build:scripts`, F02 R-04). Ya estaba en el árbol por `tsx`, Vite y `wrangler`; ahora se declara | `0.28.2` exacta, la misma ya aprobada |

Como `prisma` ya se contaba en el árbol de producción (es *peer* de `@prisma/client`, ver sección 2), moverlo no cambia `npm audit --omit=dev`: sigue en 0.

`wrangler` solo se usa en la máquina del desarrollador y en la CI. No entra en el bundle del frontend ni en la imagen de la API. Con él, `npm audit` sigue en los mismos 22 avisos de desarrollo de la sección 3: no añade ninguno, y `npm audit --omit=dev` sigue en 0.

## 2. Vulnerabilidades encontradas y corregidas

Antes del cambio, `npm audit --omit=dev` reportaba **4 vulnerabilidades altas**. Venían de 2 librerías; `@prisma/config` y `prisma` se contaban solo por depender de ellas.

| Librería | Versión | Aviso | Ruta | Corrección |
|---|---|---|---|---|
| `deepmerge-ts` | 7.1.5 | [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx): agotamiento de la pila al combinar objetos recursivos | `prisma` → `@prisma/config` | Override `^8` → 8.0.2 |
| `effect` | 3.21.0 | [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw): ReDoS en `Schema.TemplateLiteral` | `prisma` → `@prisma/config`; además, peer opcional de `@hookform/resolvers` en el frontend | Override `^3.22.5` → 3.22.5 |

**Por qué npm las contaba como producción**: `@prisma/client` (dependencia de producción del backend) declara a `prisma` como *peer*, así que el árbol de producción incluye la CLI. En el frontend, `effect` es un *peer* opcional de `@hookform/resolvers` que npm reutilizaba porque ya estaba instalado por Prisma; solo entraría al bundle si se importara el resolver de Effect, y el proyecto usa Zod.

**Por qué overrides y no otra versión de Prisma**:
- De la 6.13.0 a la 6.19.3 (la última 6.x), `@prisma/config` fija versiones exactas vulnerables de las dos librerías.
- La 6.12.0 y anteriores no las usan, pero volver a ellas significaría retroceder 7 versiones menores.
- La solución que propone `npm audit`, `prisma@7.10.1`, es un cambio de versión mayor fuera del plan (Prisma 6), y su `@prisma/config` todavía fija `effect` 3.20.0, que también está en el rango vulnerable.

Los overrides están en el `package.json` raíz:

```json
"overrides": {
  "effect": "^3.22.5",
  "deepmerge-ts": "^8"
}
```

**Comprobación de que Prisma sigue funcionando** con `deepmerge-ts` 8 (versión mayor nueva) y `effect` 3.22.5, usando un schema mínimo temporal:

| Comando | Resultado |
|---|---|
| `npx prisma --version` | ✅ prisma y @prisma/client 6.19.3 |
| `npx prisma validate` | ✅ schema válido |
| `npx prisma generate` | ✅ cliente generado |
| Consulta `select 1` con `PrismaClient` contra el PostgreSQL de docker-compose | ✅ |

**Resultado**: `npm audit --omit=dev` → `found 0 vulnerabilities`.

## 3. Riesgos aceptados

### Dependencias de producción

Ninguno: `npm audit --omit=dev` no reporta vulnerabilidades.

Si un override deja de funcionar y hay que quitarlo, el riesgo de estas dos librerías se puede aceptar de forma temporal porque **solo afectan a la CLI de Prisma**. La CLI lee archivos de configuración que escribe el equipo, se usa en desarrollo y en el paso previo al despliegue (`prisma migrate deploy`), y **no está en el camino de las peticiones HTTP**. La API usa `@prisma/client` y el motor de consultas, que no dependen de ninguna de las dos.

### Dependencias de desarrollo (`npm audit` completo)

Quedan **22 avisos en dependencias de desarrollo** (20 moderados y 2 críticos). Ninguno llega a la imagen de producción ni al bundle del frontend.

| Origen | Severidad | Avisos | Corrección que propone npm |
|---|---|---|---|
| `vitest` 3.2 → `tinypool`, `@vitest/mocker` | Crítica (2) y moderada | Contaminación de prototipo en las opciones de los workers de tinypool; lectura de archivos por *path traversal* en los mocks de redirección | `vitest@5` (versión mayor) |
| `jest` 30 → `glob`, `minimatch`, `test-exclude`, `babel-plugin-istanbul` | Moderada | DoS en `minimatch`; omisión de la cancelación con `AbortSignal` en `glob` | `jest@29` (bajar de versión mayor) |
| `@nestjs/cli` 11 → `glob`, `minimatch` | Moderada | Los mismos de `glob` y `minimatch` | `@nestjs/cli@12` (versión mayor, para NestJS 12) |

Se aceptan por ahora porque:
- Solo corren en la máquina del desarrollador y en la CI, con código y configuración del propio repositorio. No procesan entradas de los usuarios.
- Todas las correcciones exigen cambiar de versión mayor, algo que el plan no contempla (Vite 7 y NestJS 11).

## 4. Cuándo revisar

- **Al actualizar Prisma**: comprobar si `@prisma/config` ya trae versiones corregidas de `effect` y `deepmerge-ts`. Si es así, quitar los overrides y repetir la comprobación de la sección 2.
- **Al actualizar Vitest, Jest o `@nestjs/cli`**, o antes de la versión mayor de Vite o NestJS: repetir `npm audit` y actualizar la sección 3.
- **En cada PR que cambie `package-lock.json`**: `npm audit --omit=dev` debe seguir en 0.
- **Ante un aviso nuevo de severidad alta o crítica en producción**: corregirlo o documentar aquí por qué se acepta, antes de hacer merge.
