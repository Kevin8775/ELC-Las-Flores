import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const notasRouter = Router();

notasRouter.use(requireAuth);

// Calificaciones: las gestionan administradores y docentes. El estudiante
// ve sus propias notas desde /api/panel/estudiante.
notasRouter.use(requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE"));

/** Perfil docente del usuario autenticado (si es DOCENTE). */
async function docenteDelUsuario(userId: string): Promise<string | null> {
  const docente = await prisma.docente.findUnique({
    where: { userId },
    select: { id: true },
  });
  return docente?.id ?? null;
}

/** Escala de letras simple a partir de la nota 0-100. */
function escalaLetras(calificacion: number): string {
  if (calificacion >= 90) return "A";
  if (calificacion >= 80) return "B";
  if (calificacion >= 70) return "C";
  if (calificacion >= 60) return "D";
  return "F";
}

const notaBaseSchema = z.object({
  estudianteId: z.string().min(1),
  docenteId: z.string().optional(),
  periodo: z.string().trim().min(1).max(60),
  tipoPeriodo: z.enum(["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"]),
  unidad: z.string().trim().min(1).max(80),
  descripcion: z.string().trim().min(1).max(200),
  calificacion: z.number().min(0).max(100),
  observaciones: z.string().trim().max(300).optional().or(z.literal("")),
});

const notaUpdateSchema = z.object({
  periodo: z.string().trim().min(1).max(60).optional(),
  tipoPeriodo: z.enum(["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"]).optional(),
  unidad: z.string().trim().min(1).max(80).optional(),
  descripcion: z.string().trim().min(1).max(200).optional(),
  calificacion: z.number().min(0).max(100).optional(),
  observaciones: z.string().trim().max(300).optional().or(z.literal("")),
});

const notaInclude = {
  estudiante: {
    select: { nombre: true, numeroMatricula: true, nivel: true, turno: true },
  },
  docente: { select: { nombre: true } },
} as const;

notasRouter.get("/", async (req, res) => {
  try {
    const { estudianteId, docenteId } = req.query;

    const where: Record<string, string> = {};
    if (typeof estudianteId === "string" && estudianteId) where.estudianteId = estudianteId;
    if (req.user!.role === "DOCENTE") {
      // Un docente solo ve sus propias notas.
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio) {
        return res.status(403).json({ error: "Tu cuenta no está vinculada a un perfil docente" });
      }
      where.docenteId = propio;
    } else if (typeof docenteId === "string" && docenteId) {
      where.docenteId = docenteId;
    }

    const notas = await prisma.nota.findMany({
      where,
      include: notaInclude,
      orderBy: { fechaRegistro: "desc" },
    });

    res.json({ notas });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener notas" });
  }
});

notasRouter.post("/", async (req, res) => {
  try {
    const parsed = notaBaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const user = req.user!;

    let docenteId: string;
    if (user.role === "DOCENTE") {
      const propio = await docenteDelUsuario(user.id);
      if (!propio) {
        return res.status(403).json({ error: "Tu cuenta no está vinculada a un perfil docente" });
      }
      docenteId = propio;
    } else {
      if (!data.docenteId) {
        return res.status(400).json({ error: "Selecciona el docente que registra la nota" });
      }
      const docente = await prisma.docente.findUnique({
        where: { id: data.docenteId },
        select: { id: true },
      });
      if (!docente) return res.status(404).json({ error: "Docente no encontrado" });
      docenteId = docente.id;
    }

    const estudiante = await prisma.estudiante.findUnique({
      where: { id: data.estudianteId },
      select: {
        id: true,
        docenteAsignadoId: true,
        grupo: { select: { docenteId: true } },
      },
    });
    if (!estudiante) {
      return res.status(404).json({ error: "Estudiante no encontrado" });
    }
    if (
      user.role === "DOCENTE" &&
      estudiante.docenteAsignadoId !== docenteId &&
      estudiante.grupo?.docenteId !== docenteId
    ) {
      return res.status(403).json({ error: "No puedes registrar notas para un estudiante que no está en tus grupos" });
    }

    const nota = await prisma.nota.create({
      data: {
        estudianteId: data.estudianteId,
        docenteId,
        periodo: data.periodo,
        tipoPeriodo: data.tipoPeriodo,
        unidad: data.unidad,
        descripcion: data.descripcion,
        calificacion: data.calificacion,
        escalaLetras: escalaLetras(data.calificacion),
        observaciones: data.observaciones || undefined,
        registradoPor: user.id,
      },
      include: notaInclude,
    });

    res.status(201).json({ nota });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar nota" });
  }
});

notasRouter.put("/:id", async (req, res) => {
  try {
    const parsed = notaUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const data = parsed.data;
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Datos invalidos" });
    }

    const actual = await prisma.nota.findUnique({
      where: { id: req.params.id },
      select: { id: true, docenteId: true, calificacion: true },
    });
    if (!actual) return res.status(404).json({ error: "Nota no encontrada" });

    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio || actual.docenteId !== propio) {
        return res.status(403).json({ error: "Solo puedes editar tus propias notas" });
      }
    }

    const nota = await prisma.nota.update({
      where: { id: actual.id },
      data: {
        ...(data.periodo !== undefined && { periodo: data.periodo }),
        ...(data.tipoPeriodo !== undefined && { tipoPeriodo: data.tipoPeriodo }),
        ...(data.unidad !== undefined && { unidad: data.unidad }),
        ...(data.descripcion !== undefined && { descripcion: data.descripcion }),
        ...(data.calificacion !== undefined && {
          calificacion: data.calificacion,
          escalaLetras: escalaLetras(data.calificacion),
        }),
        ...(data.observaciones !== undefined && { observaciones: data.observaciones || null }),
      },
      include: notaInclude,
    });

    res.json({ nota });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar nota" });
  }
});

notasRouter.delete("/:id", async (req, res) => {
  try {
    const actual = await prisma.nota.findUnique({
      where: { id: req.params.id },
      select: { id: true, docenteId: true },
    });
    if (!actual) return res.status(404).json({ error: "Nota no encontrada" });

    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio || actual.docenteId !== propio) {
        return res.status(403).json({ error: "Solo puedes eliminar tus propias notas" });
      }
    }

    await prisma.nota.delete({ where: { id: actual.id } });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Nota no encontrada" });
    }
    res.status(500).json({ error: "Error al eliminar nota" });
  }
});
