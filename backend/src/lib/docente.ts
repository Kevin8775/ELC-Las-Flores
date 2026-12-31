import { prisma } from "./prisma";

/** Perfil docente (id) del usuario autenticado; null si la cuenta no está vinculada. */
export async function docenteDelUsuario(userId: string): Promise<string | null> {
  const docente = await prisma.docente.findUnique({
    where: { userId },
    select: { id: true },
  });
  return docente?.id ?? null;
}

/**
 * Filtro Prisma para los estudiantes que pertenecen a un docente: los de sus
 * grupos activos o los que tiene asignados directamente.
 */
export function estudiantesDelDocente(docenteId: string) {
  return {
    OR: [
      { grupo: { docenteId } },
      { docenteAsignadoId: docenteId },
    ],
  };
}

/** ¿El estudiante pertenece a los grupos/asignaciones de este docente? */
export async function estudianteEsDelDocente(
  estudianteId: string,
  docenteId: string
): Promise<boolean> {
  const estudiante = await prisma.estudiante.findUnique({
    where: { id: estudianteId },
    select: {
      docenteAsignadoId: true,
      grupo: { select: { docenteId: true } },
    },
  });
  if (!estudiante) return false;
  return (
    estudiante.docenteAsignadoId === docenteId ||
    estudiante.grupo?.docenteId === docenteId
  );
}
