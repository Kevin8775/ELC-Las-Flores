import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { z } from "zod";
import { docenteDelUsuario, estudiantesDelDocente } from "../lib/docente";

export const estudiantesRouter = Router();

estudiantesRouter.use(requireAuth);

// Nunca devolver el User completo: incluiría passwordHash.
const userSelect = { id: true, nombre: true, email: true, role: true } as const;

// Escrituras: solo administradores. Lecturas: administradores y docentes
// (el listado contiene PII de estudiantes y tutores; ESTUDIANTE no entra).
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");
const staffOnly = requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE");

const nivelAbr: Record<string, string> = {
  BASICO: "BAS",
  INTERMEDIO: "INT",
  AVANZADO: "AVA",
};

async function generarMatricula(nivel: string): Promise<string> {
  const year = new Date().getFullYear();
  const abr = nivelAbr[nivel] ?? "GEN";
  const prefix = `ELC-${year}-${abr}-`;
  const last = await prisma.estudiante.findFirst({
    where: { numeroMatricula: { startsWith: prefix } },
    orderBy: { numeroMatricula: "desc" },
    select: { numeroMatricula: true },
  });
  const seq = last ? String(Number(last.numeroMatricula.split("-").pop()) + 1).padStart(4, "0") : "0001";
  return `${prefix}${seq}`;
}

const createEstudianteSchema = z.object({
  nombre: z.string().min(1),
  fechaNacimiento: z.string().min(1),
  genero: z.enum(["M", "F"]),
  correoElectronico: z.string().email().optional().or(z.literal("")),
  telefono: z.string().optional().or(z.literal("")),
  direccion: z.string().min(1),
  nivel: z.enum(["BASICO", "INTERMEDIO", "AVANZADO"]),
  turno: z.enum(["MATUTINO", "VESPERTINO", "SABATINO"]).optional().default("SABATINO"),
  tutorNombre: z.string().min(1),
  tutorParentesco: z.string().min(1),
  tutorCorreo: z.string().email().optional().or(z.literal("")),
  tutorTelefono: z.string().min(1),
  tutorDireccion: z.string().optional().or(z.literal("")),
  docenteAsignadoId: z.string().optional().or(z.literal("")),
  // Opcional: grupo específico (si no se envía se usa el primer grupo
  // activo del nivel/turno). Permite mover estudiantes entre grupos.
  grupoId: z.string().optional().or(z.literal("")),
});

estudiantesRouter.post("/", adminOnly, async (req, res) => {
  try {
    const parsed = createEstudianteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    // Si se indica grupoId se valida y se usa ese grupo. Si no, con grupos
    // de nombre libre puede haber varios activos del mismo nivel/turno: se
    // asigna el primero creado. Si no hay ninguno, el estudiante queda sin
    // grupo (el admin podrá moverlo después).
    let grupo: { id: string; nombre: string; docenteId: string | null } | null;
    if (data.grupoId) {
      grupo = await prisma.grupo.findUnique({
        where: { id: data.grupoId },
        select: { id: true, nombre: true, docenteId: true },
      });
      if (!grupo) {
        return res.status(404).json({ error: "Grupo no encontrado" });
      }
    } else {
      grupo = await prisma.grupo.findFirst({
        where: {
          nivel: data.nivel,
          turno: data.turno,
          estado: "ACTIVO",
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          nombre: true,
          docenteId: true,
        },
      });
    }

    const numeroMatricula = await generarMatricula(data.nivel);
    const estudiante = await prisma.estudiante.create({
      data: {
        numeroMatricula,
        nombre: data.nombre,
        fechaNacimiento: new Date(data.fechaNacimiento),
        genero: data.genero,
        correoElectronico: data.correoElectronico || undefined,
        telefono: data.telefono || undefined,
        direccion: data.direccion,
        nivel: data.nivel,
        turno: data.turno,
        grupoId: grupo?.id,
        tutorNombre: data.tutorNombre,
        tutorParentesco: data.tutorParentesco,
        tutorCorreo: data.tutorCorreo || undefined,
        tutorTelefono: data.tutorTelefono,
        tutorDireccion: data.tutorDireccion || undefined,
        docenteAsignadoId: grupo?.docenteId ?? (data.docenteAsignadoId || undefined),
      },
    });
    res.status(201).json({ estudiante, grupo: grupo ?? null });
  } catch (error) {
    console.error(error);
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2002") {
      return res.status(409).json({ error: "Ya existe un estudiante con esos datos" });
    }
    res.status(500).json({ error: "Error al crear estudiante" });
  }
});

estudiantesRouter.get("/", staffOnly, async (req, res) => {
  try {
    // Un docente solo ve los estudiantes de sus grupos/asignaciones.
    let where = {};
    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio) {
        return res.status(403).json({ error: "Tu cuenta no está vinculada a un perfil docente" });
      }
      where = estudiantesDelDocente(propio);
    }

    const estudiantes = await prisma.estudiante.findMany({
      where,
      include: {
        user: { select: userSelect },
        docenteAsignado: { include: { user: { select: userSelect } } },
        grupo: { select: { id: true, nombre: true, nivel: true, turno: true } },
        pagos: true,
        notas: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ estudiantes });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener estudiantes" });
  }
});

estudiantesRouter.get("/:id", staffOnly, async (req, res) => {
  try {
    const estudiante = await prisma.estudiante.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: userSelect },
        docenteAsignado: { include: { user: { select: userSelect } } },
        grupo: { select: { id: true, nombre: true, nivel: true, turno: true, docenteId: true } },
        pagos: true,
        notas: true,
      },
    });
    if (!estudiante) return res.status(404).json({ error: "Estudiante no encontrado" });
    if (req.user!.role === "DOCENTE") {
      const propio = await docenteDelUsuario(req.user!.id);
      if (!propio) {
        return res.status(403).json({ error: "Tu cuenta no está vinculada a un perfil docente" });
      }
      if (
        estudiante.docenteAsignadoId !== propio &&
        estudiante.grupo?.docenteId !== propio
      ) {
        return res.status(403).json({ error: "El estudiante no pertenece a tus grupos" });
      }
    }
    res.json({ estudiante });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener estudiante" });
  }
});

estudiantesRouter.put("/:id", adminOnly, async (req, res) => {
  try {
    const parsed = createEstudianteSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;

    // Si se cambia de grupo, se valida que exista y se sincroniza el
    // docente asignado con el del nuevo grupo (salvo que se indique otro).
    let cambioGrupo: { grupoId: string | null; docenteAsignadoId?: string | null } | null = null;
    if (data.grupoId !== undefined) {
      if (!data.grupoId) {
        cambioGrupo = { grupoId: null };
      } else {
        const grupo = await prisma.grupo.findUnique({
          where: { id: data.grupoId },
          select: { id: true, docenteId: true },
        });
        if (!grupo) {
          return res.status(404).json({ error: "Grupo no encontrado" });
        }
        cambioGrupo = {
          grupoId: grupo.id,
          ...(data.docenteAsignadoId === undefined
            ? { docenteAsignadoId: grupo.docenteId }
            : {}),
        };
      }
    }

    const estudiante = await prisma.estudiante.update({
      where: { id: req.params.id },
      data: {
        ...(data.nombre && { nombre: data.nombre }),
        ...(data.fechaNacimiento && { fechaNacimiento: new Date(data.fechaNacimiento) }),
        ...(data.genero && { genero: data.genero }),
        ...(data.correoElectronico !== undefined && { correoElectronico: data.correoElectronico || null }),
        ...(data.telefono !== undefined && { telefono: data.telefono || null }),
        ...(data.direccion && { direccion: data.direccion }),
        ...(data.nivel && { nivel: data.nivel }),
        ...(data.turno && { turno: data.turno }),
        ...(data.tutorNombre && { tutorNombre: data.tutorNombre }),
        ...(data.tutorParentesco && { tutorParentesco: data.tutorParentesco }),
        ...(data.tutorCorreo !== undefined && { tutorCorreo: data.tutorCorreo || null }),
        ...(data.tutorTelefono && { tutorTelefono: data.tutorTelefono }),
        ...(data.tutorDireccion !== undefined && { tutorDireccion: data.tutorDireccion || null }),
        ...(data.docenteAsignadoId !== undefined && { docenteAsignadoId: data.docenteAsignadoId || null }),
        ...(cambioGrupo ?? {}),
      },
    });
    res.json({ estudiante });
  } catch (error) {
    console.error(error);
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Estudiante no encontrado" });
    }
    res.status(500).json({ error: "Error al actualizar estudiante" });
  }
});

estudiantesRouter.delete("/:id", adminOnly, async (req, res) => {
  try {
    const estudiante = await prisma.estudiante.findUnique({
      where: { id: req.params.id },
      select: { userId: true },
    });

    if (!estudiante) {
      return res.status(404).json({ error: "Estudiante no encontrado" });
    }

    await prisma.$transaction(async (tx) => {
      if (estudiante.userId) {
        await tx.user.delete({ where: { id: estudiante.userId } });
      }
      await tx.estudiante.delete({ where: { id: req.params.id } });
    });

    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al eliminar estudiante" });
  }
});
