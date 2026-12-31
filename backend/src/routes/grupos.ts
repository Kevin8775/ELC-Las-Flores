import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { docenteDelUsuario } from "../lib/docente";

export const gruposRouter = Router();

gruposRouter.use(requireAuth);

// Lectura de grupos (incluye listas de estudiantes): administradores y
// docentes; escritura ya restringida por requireRole en cada ruta.
gruposRouter.use(
  requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE")
);

const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

const grupoSchema = z.object({
  nombre: z.string().trim().min(1, "Nombre requerido").max(80),
  nivel: z.enum(["BASICO", "INTERMEDIO", "AVANZADO"]),
  turno: z.enum(["MATUTINO", "VESPERTINO", "SABATINO"]),
});

const grupoUpdateSchema = grupoSchema.partial();

// Get all groups with their students and teacher info.
// Ya no hay combinaciones fijas: cualquier grupo activo creado por el admin
// se devuelve (antes se filtraba contra una lista hardcodeada de 6).
gruposRouter.get("/", async (req, res) => {
  try {
    // Un docente solo ve los grupos que tiene asignados; el admin ve todos.
    let filtroDocente: { docenteId?: string } = {};
    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio) {
        return res.status(403).json({ error: "Tu cuenta no está vinculada a un perfil docente" });
      }
      filtroDocente = { docenteId: propio };
    }

    const grupos = await prisma.grupo.findMany({
      where: { estado: "ACTIVO", ...filtroDocente },
      include: {
        docente: {
          select: {
            id: true,
            nombre: true,
            correoElectronico: true,
          },
        },
        estudiantes: {
          where: { estado: "ACTIVO" },
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
          },
          orderBy: { nombre: "asc" },
        },
      },
      orderBy: [{ nivel: "asc" }, { turno: "asc" }, { nombre: "asc" }],
    });

    const gruposFormateados = grupos.map((grupo) => ({
      id: grupo.id,
      nombre: grupo.nombre,
      nivel: grupo.nivel,
      turno: grupo.turno,
      docente: grupo.docente
        ? {
            id: grupo.docente.id,
            nombre: grupo.docente.nombre,
            email: grupo.docente.correoElectronico,
          }
        : null,
      estudiantes: grupo.estudiantes,
      estudianteCount: grupo.estudiantes.length,
    }));

    res.json({ grupos: gruposFormateados });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener grupos" });
  }
});

// Get groups assigned to a specific teacher
gruposRouter.get("/teacher/:docenteId", async (req, res) => {
  try {
    const { docenteId } = req.params;
    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio || propio !== docenteId) {
        return res.status(403).json({ error: "No puedes ver los grupos de otro docente" });
      }
    }

    const grupos = await prisma.grupo.findMany({
      where: { docenteId, estado: "ACTIVO" },
      select: {
        id: true,
        nombre: true,
        nivel: true,
        turno: true,
      },
      orderBy: [{ nivel: "asc" }, { turno: "asc" }, { nombre: "asc" }],
    });

    res.json({ grupos });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener grupos del docente" });
  }
});

// Get all available teachers (for assignment dropdown, admin only)
gruposRouter.get("/available/teachers", adminOnly, async (_req, res) => {
  try {
    const docentes = await prisma.docente.findMany({
      where: { estado: "ACTIVO" },
      select: {
        id: true,
        nombre: true,
        correoElectronico: true,
      },
      orderBy: { nombre: "asc" },
    });

    res.json({ docentes });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener docentes" });
  }
});

// Create a group (admin only)
gruposRouter.post("/", adminOnly, async (req, res) => {
  try {
    const parsed = grupoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const { nombre, nivel, turno } = parsed.data;
    const grupo = await prisma.grupo.create({
      data: { nombre, nivel, turno },
      include: {
        docente: {
          select: { id: true, nombre: true, correoElectronico: true },
        },
      },
    });

    res.status(201).json({
      grupo: {
        id: grupo.id,
        nombre: grupo.nombre,
        nivel: grupo.nivel,
        turno: grupo.turno,
        docente: null,
        estudiantes: [],
        estudianteCount: 0,
      },
    });
  } catch (error) {
    console.error(error);
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2002") {
      return res.status(409).json({ error: "Ya existe un grupo con ese nombre" });
    }
    res.status(500).json({ error: "Error al crear grupo" });
  }
});

// Update a group (admin only)
gruposRouter.put("/:id", adminOnly, async (req, res) => {
  try {
    const parsed = grupoUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Datos invalidos" });
    }

    const grupo = await prisma.grupo.update({
      where: { id: req.params.id },
      data,
      include: {
        docente: {
          select: { id: true, nombre: true, correoElectronico: true },
        },
      },
    });

    res.json({
      grupo: {
        id: grupo.id,
        nombre: grupo.nombre,
        nivel: grupo.nivel,
        turno: grupo.turno,
        docente: grupo.docente
          ? {
              id: grupo.docente.id,
              nombre: grupo.docente.nombre,
              email: grupo.docente.correoElectronico,
            }
          : null,
      },
    });
  } catch (error) {
    console.error(error);
    const code = error instanceof Error && "code" in error ? (error as { code?: string }).code : undefined;
    if (code === "P2025") {
      return res.status(404).json({ error: "Grupo no encontrado" });
    }
    if (code === "P2002") {
      return res.status(409).json({ error: "Ya existe un grupo con ese nombre" });
    }
    res.status(500).json({ error: "Error al actualizar grupo" });
  }
});

// Delete a group (admin only). Un grupo con estudiantes activos no se puede
// borrar: primero hay que reasignarlos. Los inactivos quedan sin grupo
// (la FK es SetNull).
gruposRouter.delete("/:id", adminOnly, async (req, res) => {
  try {
    const grupo = await prisma.grupo.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });
    if (!grupo) {
      return res.status(404).json({ error: "Grupo no encontrado" });
    }

    const activos = await prisma.estudiante.count({
      where: { grupoId: req.params.id, estado: "ACTIVO" },
    });
    if (activos > 0) {
      return res.status(409).json({
        error: `No se puede eliminar el grupo: tiene ${activos} estudiante${activos !== 1 ? "s" : ""} activo${activos !== 1 ? "s" : ""}. Reasignalos primero.`,
      });
    }

    await prisma.grupo.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Grupo no encontrado" });
    }
    res.status(500).json({ error: "Error al eliminar grupo" });
  }
});

// Assign a teacher to a group (admin only)
gruposRouter.post(
  "/:grupoId/assign-teacher",
  adminOnly,
  async (req, res) => {
    try {
      const { docenteId } = req.body;
      const { grupoId } = req.params;

    // Validate inputs
    if (!docenteId) {
      return res.status(400).json({ error: "docenteId es requerido" });
    }

    // Check if group exists
    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
    });

    if (!grupo) {
      return res.status(404).json({ error: "Grupo no encontrado" });
    }

    // Check if teacher exists
    const docente = await prisma.docente.findUnique({
      where: { id: docenteId },
    });

    if (!docente) {
      return res.status(404).json({ error: "Docente no encontrado" });
    }

    // Check if teacher already has another group in the same turno
    const existingGroups = await prisma.grupo.findMany({
      where: {
        docenteId,
        id: { not: grupoId }, // Exclude current group
        turno: grupo.turno,
      },
      select: {
        id: true,
        nombre: true,
        nivel: true,
        turno: true,
      },
    });

    // If teacher has conflicting groups in the same turno, return warning
    if (existingGroups.length > 0) {
      return res.json({
        hasExistingGroup: true,
        existingGroups: existingGroups,
        message: "El docente ya tiene otro grupo asignado en este turno",
      });
    }

    // Assign teacher to group
    const updatedGrupo = await prisma.grupo.update({
      where: { id: grupoId },
      data: { docenteId },
      include: {
        docente: {
          select: {
            id: true,
            nombre: true,
            correoElectronico: true,
          },
        },
      },
    });

    // Update students in this group to be linked to the new teacher
    await prisma.estudiante.updateMany({
      where: {
        grupoId,
      },
      data: {
        docenteAsignadoId: docenteId,
      },
    });

    res.json({
      success: true,
      grupo: {
        id: updatedGrupo.id,
        nombre: updatedGrupo.nombre,
        nivel: updatedGrupo.nivel,
        turno: updatedGrupo.turno,
        docente: updatedGrupo.docente,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al asignar docente al grupo" });
  }
});

// Reassign a teacher (confirm action) - admin only
gruposRouter.post(
  "/:grupoId/reassign-teacher",
  adminOnly,
  async (req, res) => {
    try {
      const { docenteId } = req.body;
      const { grupoId } = req.params;

    if (!docenteId) {
      return res.status(400).json({ error: "docenteId es requerido" });
    }

    // Find the group(s) that this teacher currently has in the same turno
    const targetGrupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { turno: true },
    });

    if (!targetGrupo) {
      return res.status(404).json({ error: "Grupo no encontrado" });
    }

    const currentTeacherGroups = await prisma.grupo.findMany({
      where: {
        docenteId,
        id: { not: grupoId },
        turno: targetGrupo.turno,
      },
    });

    // Unassign teacher from their current group(s)
    if (currentTeacherGroups.length > 0) {
      for (const currentGroup of currentTeacherGroups) {
        await prisma.grupo.update({
          where: { id: currentGroup.id },
          data: { docenteId: null },
        });

        // Unassign students from old group
        await prisma.estudiante.updateMany({
          where: { grupoId: currentGroup.id },
          data: { docenteAsignadoId: null },
        });
      }
    }

    // Assign teacher to new group
    const updatedGrupo = await prisma.grupo.update({
      where: { id: grupoId },
      data: { docenteId },
      include: {
        docente: {
          select: {
            id: true,
            nombre: true,
            correoElectronico: true,
          },
        },
      },
    });

    // Update students in new group
    await prisma.estudiante.updateMany({
      where: {
        grupoId,
      },
      data: {
        docenteAsignadoId: docenteId,
      },
    });

    res.json({
      success: true,
      grupo: {
        id: updatedGrupo.id,
        nombre: updatedGrupo.nombre,
        nivel: updatedGrupo.nivel,
        turno: updatedGrupo.turno,
        docente: updatedGrupo.docente,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al reasignar docente al grupo" });
  }
});
