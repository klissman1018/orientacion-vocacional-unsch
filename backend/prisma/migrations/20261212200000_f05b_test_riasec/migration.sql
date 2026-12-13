-- F05b · Test vocacional RIASEC (specs/003-test-riasec, ADR-010).
-- Solo expansión: tipos, tablas y un valor de enum nuevos; no modifica ni borra nada existente.


-- CreateEnum
CREATE TYPE "DimensionRiasec" AS ENUM ('R', 'I', 'A', 'S', 'E', 'C');

-- AlterEnum
ALTER TYPE "AccionAuditoria" ADD VALUE 'test_completado';

-- CreateTable
CREATE TABLE "carrera_dimensiones" (
    "carrera_id" UUID NOT NULL,
    "dimension" "DimensionRiasec" NOT NULL,
    "peso" DECIMAL(3,2) NOT NULL,

    CONSTRAINT "carrera_dimensiones_pkey" PRIMARY KEY ("carrera_id","dimension")
);

-- CreateTable
CREATE TABLE "resultados_test" (
    "usuario_id" UUID NOT NULL,
    "universidad_id" UUID NOT NULL,
    "version_cuestionario" TEXT NOT NULL,
    "respuestas" SMALLINT[],
    "puntajes" JSONB NOT NULL,
    "codigo" CHAR(3) NOT NULL,
    "completado_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "resultados_test_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateIndex
CREATE INDEX "resultados_test_universidad_id_idx" ON "resultados_test"("universidad_id");

-- AddForeignKey
ALTER TABLE "carrera_dimensiones" ADD CONSTRAINT "carrera_dimensiones_carrera_id_fkey" FOREIGN KEY ("carrera_id") REFERENCES "carreras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resultados_test" ADD CONSTRAINT "resultados_test_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resultados_test" ADD CONSTRAINT "resultados_test_universidad_id_fkey" FOREIGN KEY ("universidad_id") REFERENCES "universidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que Prisma no expresa.
ALTER TABLE "carrera_dimensiones" ADD CONSTRAINT "carrera_dimensiones_peso_check" CHECK ("peso" >= 0 AND "peso" <= 1);
ALTER TABLE "resultados_test" ADD CONSTRAINT "resultados_test_respuestas_check" CHECK ("respuestas" IS NOT NULL AND cardinality("respuestas") > 0);
ALTER TABLE "resultados_test" ADD CONSTRAINT "resultados_test_codigo_check" CHECK ("codigo" ~ '^[RIASEC]{3}$');
