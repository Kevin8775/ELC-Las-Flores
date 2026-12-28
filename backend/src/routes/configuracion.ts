import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { z } from "zod";

export const configuracionRouter = Router();

// Allowlist de campos editables: sin esto, `data: req.body` permitía
// sobrescribir cualquier columna (mass assignment) o romper la petición
// con campos inexistentes.
const updateConfigSchema = z
  .object({
    nombreAcademia: z.string().min(1),
    direccion: z.string().min(1),
    telefono: z.string().min(1),
    correo: z.string().email(),
    logoUrl: z.string().nullable().optional(),
    tarifaMensual: z.coerce.number().nonnegative(),
    tarifaSemanal: z.coerce.number().nonnegative(),
    anioEscolarActivo: z.coerce.number().int().min(2000).max(2100),
    emailNotificaciones: z.string().email().nullable().optional(),
  })
  .partial();

configuracionRouter.get("/", async (_req, res) => {
  try {
    const config = await prisma.configuracionGeneral.findFirst();
    res.json({ config });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener la configuración" });
  }
});

// Solo administradores pueden cambiar la configuración global (tarifas,
// correos de notificación, datos de la academia).
configuracionRouter.put(
  "/",
  requireAuth,
  requireRole("ADMIN", "SUPER_ADMIN"),
  async (req, res) => {
    try {
      const parsed = updateConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: "Datos invalidos", details: parsed.error.flatten() });
      }

      const existing = await prisma.configuracionGeneral.findFirst();
      if (!existing) {
        // Alta inicial (solo en una BD sin seed): los campos no
        // obligatorios reciben valores por defecto seguros.
        const config = await prisma.configuracionGeneral.create({
          data: {
            nombreAcademia: "The English Language Center - Las Flores",
            direccion: "",
            telefono: "",
            correo: "",
            tarifaMensual: 0,
            tarifaSemanal: 0,
            anioEscolarActivo: new Date().getFullYear(),
            ...parsed.data,
          },
        });
        return res.json({ config });
      }
      const config = await prisma.configuracionGeneral.update({
        where: { id: existing.id },
        data: parsed.data,
      });
      res.json({ config });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Error al actualizar la configuración" });
    }
  }
);
