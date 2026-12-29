import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const notasRouter = Router();

notasRouter.use(requireAuth);

// Calificaciones: las ven administradores y docentes (ESTUDIANTE no entra;
// sus notas se verán desde su propio flujo cuando exista).
notasRouter.use(requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE"));

notasRouter.get("/", async (req, res) => {
  try {
    const { estudianteId, docenteId } = req.query;

    const where: Record<string, string> = {};
    if (typeof estudianteId === "string" && estudianteId) where.estudianteId = estudianteId;
    if (typeof docenteId === "string" && docenteId) where.docenteId = docenteId;

    const notas = await prisma.nota.findMany({
      where,
      include: {
        estudiante: {
          select: { nombre: true, numeroMatricula: true, nivel: true, turno: true },
        },
        docente: { select: { nombre: true } },
      },
      orderBy: { fechaRegistro: "desc" },
    });

    res.json({ notas });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener notas" });
  }
});
