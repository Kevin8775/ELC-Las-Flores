import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { z } from "zod";

export const slidesRouter = Router();

// El carrusel de la landing lo gestionan solo administradores.
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

const createSlideSchema = z.object({
  src: z.string().min(1),
  alt: z.string().optional().nullable(),
});

const updateSlideSchema = z.object({
  alt: z.string().optional().nullable(),
  orden: z.number().int().optional(),
});

slidesRouter.get("/", async (_req, res) => {
  try {
    const slides = await prisma.slide.findMany({ orderBy: { orden: "asc" } });
    res.json({ slides });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener slides" });
  }
});

slidesRouter.post("/", requireAuth, adminOnly, async (req, res) => {
  try {
    const parsed = createSlideSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const { src, alt } = parsed.data;
    const maxOrden = await prisma.slide.aggregate({ _max: { orden: true } });
    const slide = await prisma.slide.create({
      data: {
        src,
        alt: alt || null,
        orden: (maxOrden._max.orden ?? -1) + 1,
      },
    });
    res.status(201).json({ slide });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear slide" });
  }
});

slidesRouter.put("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    const parsed = updateSlideSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const { alt, orden } = parsed.data;
    const id = req.params.id as string;
    const slide = await prisma.slide.update({
      where: { id },
      data: { ...(alt !== undefined && { alt }), ...(orden !== undefined && { orden }) },
    });
    res.json({ slide });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al actualizar slide" });
  }
});

slidesRouter.delete("/:id", requireAuth, adminOnly, async (req, res) => {
  const id = req.params.id as string;
  try {
    await prisma.slide.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar slide" });
  }
});
