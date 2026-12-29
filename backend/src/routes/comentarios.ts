import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { sendNewCommentNotification } from "../lib/email";
import { z } from "zod";

export const comentariosRouter = Router();

// Gestión de comentarios (contiene correos de quien comenta): solo
// administradores, lectura y escritura.
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

const createComentarioSchema = z.object({
  correo: z.string().email().max(320),
  mensaje: z.string().min(1).max(2000),
});

comentariosRouter.post("/", async (req, res) => {
  const parsed = createComentarioSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
  }
  const { correo, mensaje } = parsed.data;

  try {
    const comentario = await prisma.comentario.create({
      data: { correo: correo.trim(), mensaje: mensaje.trim() },
    });

    sendNewCommentNotification(correo).catch(() => {});

    res.status(201).json({ comentario });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al crear comentario" });
  }
});

comentariosRouter.get("/", requireAuth, adminOnly, async (_req, res) => {
  try {
    const comentarios = await prisma.comentario.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json({ comentarios });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al obtener comentarios" });
  }
});

comentariosRouter.patch("/:id/leido", requireAuth, adminOnly, async (req, res) => {
  try {
    const comentario = await prisma.comentario.update({
      where: { id: req.params.id as string },
      data: { leido: true },
    });
    res.json({ comentario });
  } catch (err) {
    console.error(err);
    if (err instanceof Error && "code" in err && (err as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Comentario no encontrado" });
    }
    res.status(500).json({ error: "Error al actualizar comentario" });
  }
});

comentariosRouter.delete("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    await prisma.comentario.delete({ where: { id: req.params.id as string } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error al eliminar comentario" });
  }
});
