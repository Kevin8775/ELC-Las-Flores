import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const asistenciaRouter = Router();

asistenciaRouter.use(requireAuth);
asistenciaRouter.use(requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE"));

const fechaRegex = /^\d{4}-\d{2}-\d{2}$/;

function parseFecha(fecha: string): Date | null {
  if (!fechaRegex.test(fecha)) return null;
  const d = new Date(`${fecha}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function docenteDelUsuario(userId: string): Promise<string | null> {
  const docente = await prisma.docente.findUnique({
    where: { userId },
    select: { id: true },
  });
  return docente?.id ?? null;
}

const guardarSchema = z.object({
  grupoId: z.string().min(1),
  fecha: z.string().regex(fechaRegex, "Fecha invalida (YYYY-MM-DD)"),
  registros: z
    .array(
      z.object({
        estudianteId: z.string().min(1),
        estado: z.enum(["PRESENTE", "AUSENTE", "TARDANZA", "JUSTIFICADO"]),
        observacion: z.string().trim().max(200).optional().or(z.literal("")),
      })
    )
    .min(1, "Debe incluir al menos un estudiante"),
});

// GET /api/asistencia?grupoId=...&fecha=YYYY-MM-DD
// Lista de estudiantes activos del grupo con su estado de asistencia para
// esa fecha (o el estado por defecto PRESENTE si aún no se ha guardado).
asistenciaRouter.get("/", async (req, res) => {
  try {
    const { grupoId, fecha, estudianteId } = req.query;

    // Historial de un estudiante (panel/administración).
    if (typeof estudianteId === "string" && estudianteId) {
      const asistencias = await prisma.asistencia.findMany({
        where: { estudianteId },
        include: { grupo: { select: { nombre: true } } },
        orderBy: { fecha: "desc" },
        take: 200,
      });
      return res.json({ asistencias });
    }

    if (typeof grupoId !== "string" || !grupoId || typeof fecha !== "string") {
      return res.status(400).json({ error: "grupoId y fecha son requeridos" });
    }
    const fechaDate = parseFecha(fecha);
    if (!fechaDate) {
      return res.status(400).json({ error: "Fecha invalida (formato YYYY-MM-DD)" });
    }

    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: {
        id: true,
        nombre: true,
        docenteId: true,
        estudiantes: {
          where: { estado: "ACTIVO" },
          select: { id: true, nombre: true, numeroMatricula: true },
          orderBy: { nombre: "asc" },
        },
      },
    });
    if (!grupo) return res.status(404).json({ error: "Grupo no encontrado" });

    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio || grupo.docenteId !== propio) {
        return res.status(403).json({ error: "Solo puedes registrar asistencia de tus grupos" });
      }
    }

    const existentes = await prisma.asistencia.findMany({
      where: { fecha: fechaDate, estudianteId: { in: grupo.estudiantes.map((e) => e.id) } },
    });
    const porEstudiante = new Map(existentes.map((a) => [a.estudianteId, a]));

    const registros = grupo.estudiantes.map((e) => {
      const a = porEstudiante.get(e.id);
      return {
        estudianteId: e.id,
        nombre: e.nombre,
        numeroMatricula: e.numeroMatricula,
        estado: a?.estado ?? "PRESENTE",
        observacion: a?.observacion ?? "",
        asistenciaId: a?.id ?? null,
        guardada: !!a,
      };
    });

    res.json({
      fecha,
      grupo: { id: grupo.id, nombre: grupo.nombre },
      registros,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener asistencia" });
  }
});

// POST /api/asistencia: guarda/actualiza la asistencia del grupo para una fecha.
asistenciaRouter.post("/", async (req, res) => {
  try {
    const parsed = guardarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const { grupoId, fecha, registros } = parsed.data;
    const fechaDate = parseFecha(fecha);
    if (!fechaDate) {
      return res.status(400).json({ error: "Fecha invalida (formato YYYY-MM-DD)" });
    }

    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: {
        id: true,
        docenteId: true,
        estudiantes: { select: { id: true } },
      },
    });
    if (!grupo) return res.status(404).json({ error: "Grupo no encontrado" });

    let docenteId = grupo.docenteId;
    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio || grupo.docenteId !== propio) {
        return res.status(403).json({ error: "Solo puedes registrar asistencia de tus grupos" });
      }
      docenteId = propio;
    }

    const alumnosDelGrupo = new Set(grupo.estudiantes.map((e) => e.id));
    const ajenos = registros.filter((r) => !alumnosDelGrupo.has(r.estudianteId));
    if (ajenos.length > 0) {
      return res.status(400).json({
        error: "Hay estudiantes que no pertenecen al grupo seleccionado",
      });
    }

    const duplicados = new Set<string>();
    for (const r of registros) {
      if (duplicados.has(r.estudianteId)) {
        return res.status(400).json({ error: "Hay estudiantes repetidos en la lista" });
      }
      duplicados.add(r.estudianteId);
    }

    await prisma.$transaction(
      registros.map((r) =>
        prisma.asistencia.upsert({
          where: {
            estudianteId_fecha: { estudianteId: r.estudianteId, fecha: fechaDate },
          },
          create: {
            estudianteId: r.estudianteId,
            grupoId,
            docenteId,
            fecha: fechaDate,
            estado: r.estado,
            observacion: r.observacion || undefined,
            registradoPor: req.user!.id,
          },
          update: {
            grupoId,
            docenteId,
            estado: r.estado,
            observacion: r.observacion || null,
            registradoPor: req.user!.id,
          },
        })
      )
    );

    res.status(201).json({ guardadas: registros.length, fecha, grupoId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al guardar asistencia" });
  }
});
