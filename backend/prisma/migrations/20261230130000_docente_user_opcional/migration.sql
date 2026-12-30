-- La cuenta de acceso (User) pasa a ser opcional en Docente: el alta de
-- cuentas se hace explicitamente desde /usuarios y ya no al crear el
-- docente. Las cuentas existentes conservan su userId.
ALTER TABLE "Docente" ALTER COLUMN "userId" DROP NOT NULL;
