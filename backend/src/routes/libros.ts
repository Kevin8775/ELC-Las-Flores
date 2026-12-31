import { Router } from "express";
import type { FormatoLibro } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const librosRouter = Router();

const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");

export const MAX_LIBRO_BYTES = 50 * 1024 * 1024;

const FORMATO_POR_MIME: Record<string, FormatoLibro> = {
  "application/pdf": "PDF",
  "application/msword": "WORD",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "WORD",
  "application/vnd.ms-powerpoint": "POWERPOINT",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "POWERPOINT",
};

const FORMATO_POR_EXTENSION: Record<string, FormatoLibro> = {
  pdf: "PDF",
  doc: "WORD",
  docx: "WORD",
  ppt: "POWERPOINT",
  pptx: "POWERPOINT",
};

/** Resuelve el formato permitido (PDF, Word, PowerPoint) por MIME o extensión. */
export function resolverFormato(archivoTipo: string, archivoNombre: string): FormatoLibro | null {
  const tipo = archivoTipo.trim().toLowerCase();
  if (tipo && FORMATO_POR_MIME[tipo]) return FORMATO_POR_MIME[tipo];
  const ext = archivoNombre.trim().toLowerCase().split(".").pop() ?? "";
  return FORMATO_POR_EXTENSION[ext] ?? null;
}

const metaSchema = z.object({
  titulo: z.string().trim().min(1, "Titulo requerido").max(200),
  autor: z.string().trim().max(200).optional().nullable(),
  descripcion: z.string().trim().max(2000).optional().nullable(),
});

const createLibroSchema = metaSchema.extend({
  archivoNombre: z.string().trim().min(1, "Archivo requerido").max(255),
  archivoUrl: z.string().trim().url("URL de archivo invalida"),
  archivoTipo: z.string().trim().max(150).optional().default(""),
  archivoTamano: z.number().int().positive(),
});

const updateLibroSchema = metaSchema.partial();

// Listado publico de libros activos: sin la URL directa del archivo.
// La descarga pasa por /:id/descarga y exige sesion iniciada.
librosRouter.get("/", async (_req, res) => {
  try {
    const libros = await prisma.libro.findMany({
      where: { estado: "ACTIVO" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        titulo: true,
        autor: true,
        descripcion: true,
        formato: true,
        archivoNombre: true,
        archivoTipo: true,
        archivoTamano: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    res.json({ libros });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener libros" });
  }
});

// Descarga: cualquier usuario autenticado recibe la URL firmada/publica
// del archivo. Sin sesion valida el backend responde 401.
librosRouter.get("/:id/descarga", requireAuth, async (req, res) => {
  try {
    const id = req.params.id as string;
    const libro = await prisma.libro.findFirst({
      where: { id, estado: "ACTIVO" },
      select: {
        id: true,
        titulo: true,
        formato: true,
        archivoNombre: true,
        archivoTipo: true,
        archivoUrl: true,
      },
    });
    if (!libro) {
      return res.status(404).json({ error: "Libro no encontrado" });
    }
    res.json({
      url: libro.archivoUrl,
      nombre: libro.archivoNombre,
      tipo: libro.archivoTipo,
      formato: libro.formato,
      titulo: libro.titulo,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener enlace de descarga" });
  }
});

librosRouter.post("/", requireAuth, adminOnly, async (req, res) => {
  try {
    const parsed = createLibroSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const data = parsed.data;
    if (data.archivoTamano > MAX_LIBRO_BYTES) {
      return res.status(400).json({ error: "El archivo supera el maximo de 50 MB" });
    }
    const formato = resolverFormato(data.archivoTipo, data.archivoNombre);
    if (!formato) {
      return res.status(400).json({
        error: "Formato no permitido: solo se aceptan archivos PDF, Word o PowerPoint",
      });
    }

    const libro = await prisma.libro.create({
      data: {
        titulo: data.titulo,
        autor: data.autor ?? null,
        descripcion: data.descripcion ?? null,
        formato,
        archivoNombre: data.archivoNombre,
        archivoUrl: data.archivoUrl,
        archivoTipo: data.archivoTipo || "application/octet-stream",
        archivoTamano: data.archivoTamano,
      },
    });
    res.status(201).json({ libro });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al crear libro" });
  }
});

librosRouter.put("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.libro.findFirst({ where: { id, estado: "ACTIVO" } });
    if (!existing) {
      return res.status(404).json({ error: "Libro no encontrado" });
    }
    const parsed = updateLibroSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const libro = await prisma.libro.update({
      where: { id },
      data: {
        ...(data.titulo !== undefined && { titulo: data.titulo }),
        ...(data.autor !== undefined && { autor: data.autor ?? null }),
        ...(data.descripcion !== undefined && { descripcion: data.descripcion ?? null }),
      },
    });
    res.json({ libro });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar libro" });
  }
});

// Si el libro tiene pagos asociados se desactiva (soft delete) para no
// romper el historial de ventas; si no tiene, se elimina de la base.
librosRouter.delete("/:id", requireAuth, adminOnly, async (req, res) => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.libro.findFirst({ where: { id, estado: "ACTIVO" } });
    if (!existing) {
      return res.status(404).json({ error: "Libro no encontrado" });
    }
    const ventas = await prisma.pago.count({ where: { libroId: id } });
    if (ventas > 0) {
      await prisma.libro.update({
        where: { id },
        data: { estado: "INACTIVO" },
      });
    } else {
      await prisma.libro.delete({ where: { id } });
    }
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al eliminar libro" });
  }
});
