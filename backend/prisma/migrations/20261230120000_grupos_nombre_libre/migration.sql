-- Grupos con nombre libre: se agrega Grupo.nombre, se rellenan los grupos
-- existentes con "<Nivel> <Turno>" y se elimina la unicidad por
-- (nivel, turno) para permitir varios grupos de la misma combinacion.
--
-- Idempotente: `migrate deploy` puede correr sobre bases creadas con
-- `db push` en some entornos.

-- AddColumn
ALTER TABLE "Grupo" ADD COLUMN IF NOT EXISTS "nombre" TEXT;

-- Backfill con nombres legibles y unicos (antes nivel+turno era unico)
UPDATE "Grupo"
SET "nombre" = (
  CASE "nivel"
    WHEN 'BASICO' THEN 'Basico'
    WHEN 'INTERMEDIO' THEN 'Intermedio'
    WHEN 'AVANZADO' THEN 'Avanzado'
    ELSE "nivel"::text
  END
  || ' '
  || CASE "turno"
    WHEN 'MATUTINO' THEN 'Matutino'
    WHEN 'VESPERTINO' THEN 'Vespertino'
    WHEN 'SABATINO' THEN 'Sabatino'
    ELSE "turno"::text
  END
)
WHERE "nombre" IS NULL;

ALTER TABLE "Grupo" ALTER COLUMN "nombre" SET NOT NULL;

-- DropIndex (unicidad vieja nivel+turno)
DROP INDEX IF EXISTS "Grupo_nivel_turno_key";
ALTER TABLE "Grupo" DROP CONSTRAINT IF EXISTS "Grupo_nivel_turno_key";

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Grupo_nombre_key" ON "Grupo"("nombre");
CREATE INDEX IF NOT EXISTS "Grupo_nivel_turno_idx" ON "Grupo"("nivel", "turno");
