-- Faltaban en el historial de migraciones: las tablas NoticiaImagen y
-- Slide existían solo vía `db push` (nunca se migraron) y las columnas
-- FK no tenían índice.
--
-- IMPORTANTE: este archivo debe permanecer idempotente (IF NOT EXISTS y
-- bloque DO para la constraint): en some entornos las tablas ya fueron
-- creadas por `db push` y `migrate deploy` debe poder aplicarse encima.

-- CreateTable
CREATE TABLE IF NOT EXISTS "NoticiaImagen" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "noticiaId" TEXT NOT NULL,

    CONSTRAINT "NoticiaImagen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Slide" (
    "id" TEXT NOT NULL,
    "src" TEXT NOT NULL,
    "alt" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Slide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NoticiaImagen_noticiaId_idx" ON "NoticiaImagen"("noticiaId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ActivityLog_adminId_idx" ON "ActivityLog"("adminId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ControlPagos_estudianteId_idx" ON "ControlPagos"("estudianteId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ControlPagos_generadoPorId_idx" ON "ControlPagos"("generadoPorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Estudiante_docenteAsignadoId_idx" ON "Estudiante"("docenteAsignadoId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Estudiante_grupoId_idx" ON "Estudiante"("grupoId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Grupo_docenteId_idx" ON "Grupo"("docenteId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Nota_estudianteId_idx" ON "Nota"("estudianteId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Nota_docenteId_idx" ON "Nota"("docenteId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Noticia_autorId_idx" ON "Noticia"("autorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Pago_estudianteId_mes_anio_idx" ON "Pago"("estudianteId", "mes", "anio");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Pago_registradoPorId_idx" ON "Pago"("registradoPorId");

-- AddForeignKey (idempotente: en entornos con db push la constraint ya existe)
DO $$
BEGIN
  ALTER TABLE "NoticiaImagen" ADD CONSTRAINT "NoticiaImagen_noticiaId_fkey"
    FOREIGN KEY ("noticiaId") REFERENCES "Noticia"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
