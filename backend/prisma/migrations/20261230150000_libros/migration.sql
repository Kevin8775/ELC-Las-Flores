-- Modulo Libros: tipo de pago LIBRO, libro vinculado al pago y catalogo de
-- libros con archivo en Vercel Blob (PDF, Word, PowerPoint).
--
-- Idempotente: `migrate deploy` puede correr sobre bases creadas con
-- `db push` en algunos entornos.

ALTER TYPE "TipoPago" ADD VALUE IF NOT EXISTS 'LIBRO';

DO $$
BEGIN
  CREATE TYPE "FormatoLibro" AS ENUM ('PDF', 'WORD', 'POWERPOINT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Libro" (
  "id" TEXT NOT NULL,
  "titulo" TEXT NOT NULL,
  "autor" TEXT,
  "descripcion" TEXT,
  "formato" "FormatoLibro" NOT NULL,
  "archivoNombre" TEXT NOT NULL,
  "archivoUrl" TEXT NOT NULL,
  "archivoTipo" TEXT NOT NULL,
  "archivoTamano" INTEGER NOT NULL,
  "estado" "EstadoGeneral" NOT NULL DEFAULT 'ACTIVO',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Libro_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Libro_estado_idx" ON "Libro"("estado");
CREATE INDEX IF NOT EXISTS "Libro_formato_idx" ON "Libro"("formato");

ALTER TABLE "Pago" ADD COLUMN IF NOT EXISTS "libroId" TEXT;

CREATE INDEX IF NOT EXISTS "Pago_libroId_idx" ON "Pago"("libroId");
CREATE INDEX IF NOT EXISTS "Pago_tipoPago_idx" ON "Pago"("tipoPago");

DO $$
BEGIN
  ALTER TABLE "Pago" ADD CONSTRAINT "Pago_libroId_fkey"
    FOREIGN KEY ("libroId") REFERENCES "Libro"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
