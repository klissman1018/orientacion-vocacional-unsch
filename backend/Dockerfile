# syntax=docker/dockerfile:1.7
#
# Imagen de la API (y del worker) del sistema de orientación vocacional.
# El contexto de construcción es la RAÍZ del monorepo, porque `npm ci` necesita el
# package-lock.json de los workspaces:
#
#   docker build -f backend/Dockerfile -t orientacion-api .
#
# Las exclusiones del contexto están en backend/Dockerfile.dockerignore (BuildKit usa el archivo
# `<Dockerfile>.dockerignore` junto al Dockerfile en lugar del .dockerignore de la raíz).
#
# Servicios (Railway u otro orquestador):
#   - API:    CMD por defecto, `node dist/main.js` (HEALTHCHECK contra /health en PORT).
#   - Worker: misma imagen con el comando `node dist/worker.js`; su salud está en
#             WORKER_HEALTH_PORT (/health), así que redefine también el HEALTHCHECK.
#   - Migraciones (paso de release, antes de desplegar):
#             docker build -f backend/Dockerfile --target migraciones -t orientacion-migraciones .
#             docker run --rm -e DATABASE_URL=... orientacion-migraciones

ARG NODE_IMAGE=node:22-bookworm-slim

# --- Base: Node 22 sobre Debian Bookworm, con OpenSSL para los motores de Prisma ---
FROM ${NODE_IMAGE} AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false NPM_CONFIG_AUDIT=false

# --- Dependencias completas del workspace backend (para compilar) ---
FROM base AS deps
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --include-workspace-root

# --- Compilación: cliente de Prisma y `nest build` ---
FROM deps AS build
COPY backend/ backend/
RUN npm run db:generate -w backend && npm run build -w backend

# --- Migraciones: usa el CLI de Prisma (dependencia de desarrollo) ---
FROM build AS migraciones
WORKDIR /app/backend
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# --- Solo dependencias de producción ---
FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --omit=dev --ignore-scripts \
  && npm rebuild bcrypt --workspace backend

# --- Imagen final: sin herramientas de compilación y sin root ---
FROM base AS runtime
ENV NODE_ENV=production \
  PORT=3000 \
  UV_THREADPOOL_SIZE=8
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/backend/package.json ./backend/package.json
# Cliente de Prisma generado (con el motor para Debian/OpenSSL 3) y el esquema.
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/backend/prisma ./backend/prisma
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
WORKDIR /app/backend
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
