import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { sendNewTestimonialNotification } from "../lib/email";
import { z } from "zod";

export const testimoniosRouter = Router();

// Moderación (listado completo, aprobar, borrar): solo administradores.
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

const createTestimonioSchema = z.object({
  nombre: z.string().min(1).max(200),
  texto: z.string().min(1).max(2000),
  rol: z.string().max(120).optional().nullable(),
});

testimoniosRouter.get("/", async (_req, res) => {
  try {
    const testimonios = await prisma.testimonio.findMany({
      where: { aprobado: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ testimonios });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener testimonios" });
  }
});

testimoniosRouter.post("/", async (req, res) => {
  const parsed = createTestimonioSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
  }
  const { nombre, texto, rol } = parsed.data;

  try {
    const testimonio = await prisma.testimonio.create({
      data: { nombre: nombre.trim(), texto: texto.trim(), rol: rol?.trim() || null },
    });

    sendNewTestimonialNotification(nombre).catch(() => {});

    res.status(201).json({ testimonio });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear testimonio" });
  }
});

testimoniosRouter.get("/todos", requireAuth, adminOnly, async (_req, res) => {
  try {
    const testimonios = await prisma.testimonio.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json({ testimonios });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener testimonios" });
  }
});

testimoniosRouter.patch("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    const { aprobado } = req.body;

    if (typeof aprobado !== "boolean") {
      return res.status(400).json({ error: "aprobado debe ser booleano" });
    }

    const testimonio = await prisma.testimonio.update({
      where: { id: req.params.id as string },
      data: { aprobado },
    });

    res.json({ testimonio });
  } catch (err) {
    console.error(err);
    if (err instanceof Error && "code" in err && (err as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Testimonio no encontrado" });
    }
    res.status(500).json({ error: "Error al actualizar testimonio" });
  }
});

testimoniosRouter.delete("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    await prisma.testimonio.delete({ where: { id: req.params.id as string } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar testimonio" });
  }
});
