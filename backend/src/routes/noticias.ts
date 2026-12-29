import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { z } from "zod";

export const noticiasRouter = Router();

// Solo administradores gestionan noticias (crear/editar/borrar).
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

const noticiaImagenSchema = z.object({
  url: z.string().min(1),
  alt: z.string().optional().nullable(),
  orden: z.number().int().optional(),
});

const createNoticiaSchema = z.object({
  titulo: z.string().min(1).max(300),
  contenido: z.string().min(1),
  categoria: z.enum(["NOTICIA", "EVENTO", "COMUNICADO", "LOGRO"]).optional(),
  imagenes: z.array(noticiaImagenSchema).max(10).optional(),
});

const updateNoticiaSchema = createNoticiaSchema.partial();

// Nunca exponer el objeto Admin completo (correo, teléfono, nivelAcceso).
const autorSelect = { nombre: true } as const;

noticiasRouter.get("/", async (_req, res) => {
  try {
    const noticias = await prisma.noticia.findMany({
      include: { autor: { select: autorSelect }, imagenes: { orderBy: { orden: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ noticias });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener noticias" });
  }
});

noticiasRouter.get("/:id", async (req, res) => {
  try {
    const id = req.params.id as string;
    const noticia = await prisma.noticia.findUnique({
      where: { id },
      include: { autor: { select: autorSelect }, imagenes: { orderBy: { orden: "asc" } } },
    });
    if (!noticia) return res.status(404).json({ error: "Noticia no encontrada" });
    res.json({ noticia });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener noticia" });
  }
});

noticiasRouter.post("/", requireAuth, adminOnly, async (req, res) => {
  try {
    const parsed = createNoticiaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const admin = await prisma.admin.findUnique({ where: { userId: req.user!.id } });
    if (!admin) return res.status(403).json({ error: "Solo los administradores pueden crear noticias" });

    const { titulo, contenido, categoria, imagenes } = parsed.data;
    const imagenesData = imagenes ?? [];

    const noticia = await prisma.noticia.create({
      data: {
        titulo,
        contenido,
        categoria: categoria ?? "NOTICIA",
        fechaPublicacion: new Date(),
        publicado: true,
        autorId: admin.id,
        imagenes: imagenesData.length > 0
          ? { create: imagenesData.map((img, i) => ({ url: img.url, alt: img.alt || null, orden: img.orden ?? i })) }
          : undefined,
      },
      include: { imagenes: true },
    });
    res.status(201).json({ noticia });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear noticia" });
  }
});

noticiasRouter.put("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    const id = req.params.id as string;
    const parsed = updateNoticiaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const { titulo, contenido, categoria, imagenes } = parsed.data;

    const data: Record<string, unknown> = {};
    if (titulo) data.titulo = titulo;
    if (contenido) data.contenido = contenido;
    if (categoria) data.categoria = categoria;

    await prisma.noticia.update({
      where: { id },
      data,
    });

    if (Array.isArray(imagenes)) {
      // Reemplazo completo: acumular imágenes en cada edición duplicaba
      // las anteriores.
      await prisma.noticiaImagen.deleteMany({ where: { noticiaId: id } });
      if (imagenes.length > 0) {
        await prisma.noticiaImagen.createMany({
          data: imagenes
            .filter((img) => img.url)
            .map((img, i) => ({
              url: img.url,
              alt: img.alt || null,
              orden: img.orden ?? i,
              noticiaId: id,
            })),
        });
      }
    }

    const updated = await prisma.noticia.findUnique({
      where: { id },
      include: { imagenes: { orderBy: { orden: "asc" } } },
    });
    res.json({ noticia: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al actualizar noticia" });
  }
});

noticiasRouter.delete("/:id", requireAuth, adminOnly, async (req, res) => {
  const id = req.params.id as string;
  try {
    await prisma.noticia.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar noticia" });
  }
});
