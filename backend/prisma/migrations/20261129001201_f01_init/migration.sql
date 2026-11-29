-- Extensión para la búsqueda del administrador por correo y por nombre (FR-028).
-- Añadida a mano: debe existir antes del índice GIN trigram de usuarios.email.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('postulante', 'estudiante', 'orientador', 'administrador');

-- CreateEnum
CREATE TYPE "EstadoCuenta" AS ENUM ('activa', 'suspendida', 'pendiente_eliminacion', 'anonimizada');

-- CreateEnum
CREATE TYPE "AreaAcademica" AS ENUM ('ciencias', 'letras', 'biomedicas', 'ingenierias');

-- CreateEnum
CREATE TYPE "TipoDocumentoLegal" AS ENUM ('terminos', 'privacidad');

-- CreateEnum
CREATE TYPE "TipoConsentimiento" AS ENUM ('terminos', 'privacidad', 'tutor');

-- CreateEnum
CREATE TYPE "MotivoRevocacion" AS ENUM ('rotacion', 'logout', 'reutilizacion', 'suspension', 'eliminacion', 'cambio_password', 'cambio_rol');

-- CreateEnum
CREATE TYPE "AccionAuditoria" AS ENUM ('registro', 'login_exitoso', 'login_fallido', 'login_bloqueado', 'alerta_intentos_masivos', 'logout', 'sesion_reutilizacion_detectada', 'cambio_password', 'password_temporal_asignada', 'cambio_rol', 'consentimiento_aceptado', 'usuario_creado_por_admin', 'cuenta_suspendida', 'cuenta_reactivada', 'eliminacion_solicitada', 'eliminacion_cancelada', 'cuenta_anonimizada');

-- CreateTable
CREATE TABLE "universidades" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "siglas" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "universidades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carreras" (
    "id" UUID NOT NULL,
    "universidad_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "area_academica" "AreaAcademica" NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "carreras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "universidad_id" UUID NOT NULL,
    "email" TEXT,
    "password_hash" TEXT,
    "rol" "Rol" NOT NULL,
    "es_mentor" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoCuenta" NOT NULL DEFAULT 'activa',
    "debe_cambiar_password" BOOLEAN NOT NULL DEFAULT false,
    "email_verificado" BOOLEAN NOT NULL DEFAULT false,
    "eliminacion_solicitada_at" TIMESTAMPTZ(6),
    "anonimizar_desde" TIMESTAMPTZ(6),
    "anonimizada_at" TIMESTAMPTZ(6),
    "ultimo_acceso" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perfiles" (
    "usuario_id" UUID NOT NULL,
    "nombres" TEXT,
    "apellidos" TEXT,
    "anio_nacimiento" SMALLINT,
    "colegio_procedencia" TEXT,
    "carrera_id" UUID,
    "ciclo" SMALLINT,
    "preferencias" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "perfiles_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateTable
CREATE TABLE "documentos_legales" (
    "id" UUID NOT NULL,
    "universidad_id" UUID NOT NULL,
    "tipo" "TipoDocumentoLegal" NOT NULL,
    "version" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "contenido" TEXT NOT NULL,
    "publicado_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documentos_legales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consentimientos" (
    "id" UUID NOT NULL,
    "universidad_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "tipo" "TipoConsentimiento" NOT NULL,
    "documento_id" UUID,
    "version_documento" TEXT NOT NULL,
    "aceptado_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" INET,
    "email_tutor" TEXT,

    CONSTRAINT "consentimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "familia_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expira_at" TIMESTAMPTZ(6) NOT NULL,
    "familia_expira_at" TIMESTAMPTZ(6) NOT NULL,
    "revocado_at" TIMESTAMPTZ(6),
    "revocado_motivo" "MotivoRevocacion",
    "reemplazado_por_id" UUID,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" BIGSERIAL NOT NULL,
    "universidad_id" UUID,
    "usuario_id" UUID,
    "accion" "AccionAuditoria" NOT NULL,
    "entidad" TEXT,
    "entidad_id" UUID,
    "cambios" JSONB NOT NULL DEFAULT '{}',
    "ip" INET,
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "universidades_siglas_key" ON "universidades"("siglas");

-- CreateIndex
CREATE UNIQUE INDEX "universidades_slug_key" ON "universidades"("slug");

-- CreateIndex
CREATE INDEX "carreras_universidad_id_idx" ON "carreras"("universidad_id");

-- CreateIndex
CREATE INDEX "carreras_universidad_id_activa_idx" ON "carreras"("universidad_id", "activa");

-- CreateIndex
CREATE UNIQUE INDEX "carreras_universidad_id_slug_key" ON "carreras"("universidad_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "usuarios_email_trgm_idx" ON "usuarios" USING GIN ("email" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "usuarios_universidad_id_idx" ON "usuarios"("universidad_id");

-- CreateIndex
CREATE INDEX "usuarios_universidad_id_rol_idx" ON "usuarios"("universidad_id", "rol");

-- CreateIndex
CREATE INDEX "usuarios_universidad_id_estado_idx" ON "usuarios"("universidad_id", "estado");

-- CreateIndex
CREATE INDEX "usuarios_universidad_id_created_at_idx" ON "usuarios"("universidad_id", "created_at");

-- CreateIndex
CREATE INDEX "perfiles_carrera_id_idx" ON "perfiles"("carrera_id");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_legales_universidad_id_tipo_version_key" ON "documentos_legales"("universidad_id", "tipo", "version");

-- CreateIndex
CREATE INDEX "consentimientos_usuario_id_tipo_idx" ON "consentimientos"("usuario_id", "tipo");

-- CreateIndex
CREATE INDEX "consentimientos_documento_id_idx" ON "consentimientos"("documento_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_usuario_id_idx" ON "refresh_tokens"("usuario_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_familia_id_idx" ON "refresh_tokens"("familia_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expira_at_idx" ON "refresh_tokens"("expira_at");

-- CreateIndex
CREATE INDEX "auditoria_usuario_id_idx" ON "auditoria"("usuario_id");

-- CreateIndex
CREATE INDEX "auditoria_universidad_id_created_at_idx" ON "auditoria"("universidad_id", "created_at");

-- AddForeignKey
ALTER TABLE "carreras" ADD CONSTRAINT "carreras_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perfiles" ADD CONSTRAINT "perfiles_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "perfiles" ADD CONSTRAINT "perfiles_carrera_id_fkey" FOREIGN KEY ("carrera_id") REFERENCES "carreras"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_legales" ADD CONSTRAINT "documentos_legales_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos_legales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Índices añadidos a mano (Prisma no representa índices de expresión ni parciales).
-- Revisa que ninguna migración futura generada por Prisma incluya un DROP INDEX de ellos.
-- ---------------------------------------------------------------------------

-- Búsqueda del administrador por nombre completo (FR-028).
CREATE INDEX "perfiles_nombre_completo_trgm_idx" ON "perfiles"
  USING GIN ((coalesce("nombres", '') || ' ' || coalesce("apellidos", '')) gin_trgm_ops);

-- Lote diario del worker de anonimización (research R-10).
CREATE INDEX "usuarios_anonimizar_desde_pendiente_idx" ON "usuarios" ("anonimizar_desde")
  WHERE "estado" = 'pendiente_eliminacion';
