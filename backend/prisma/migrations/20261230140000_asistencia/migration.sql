-- Asistencia por estudiante y fecha (un registro por estudiante/dia).
-- Idempotente: `migrate deploy` puede correr sobre bases creadas con
-- `db push` en some entornos.

DO $$
BEGIN
  CREATE TYPE "EstadoAsistencia" AS ENUM ('PRESENTE', 'AUSENTE', 'TARDANZA', 'JUSTIFICADO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Asistencia" (
  "id" TEXT NOT NULL,
  "estudianteId" TEXT NOT NULL,
  "grupoId" TEXT,
  "docenteId" TEXT,
  "fecha" DATE NOT NULL,
  "estado" "EstadoAsistencia" NOT NULL DEFAULT 'PRESENTE',
  "observacion" TEXT,
  "registradoPor" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Asistencia_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Asistencia_estudianteId_fecha_key"
  ON "Asistencia"("estudianteId", "fecha");
CREATE INDEX IF NOT EXISTS "Asistencia_grupoId_idx" ON "Asistencia"("grupoId");
CREATE INDEX IF NOT EXISTS "Asistencia_docenteId_idx" ON "Asistencia"("docenteId");
CREATE INDEX IF NOT EXISTS "Asistencia_fecha_idx" ON "Asistencia"("fecha");

DO $$
BEGIN
  ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_estudianteId_fkey"
    FOREIGN KEY ("estudianteId") REFERENCES "Estudiante"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_grupoId_fkey"
    FOREIGN KEY ("grupoId") REFERENCES "Grupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_docenteId_fkey"
    FOREIGN KEY ("docenteId") REFERENCES "Docente"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
