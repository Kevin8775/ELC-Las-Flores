import { Router } from "express";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const usuariosRouter = Router();

usuariosRouter.use(requireAuth);
usuariosRouter.use(requireRole("ADMIN", "SUPER_ADMIN"));

// Nunca devolver passwordHash.
const userSelect = {
  id: true,
  nombre: true,
  email: true,
  role: true,
  activo: true,
  createdAt: true,
  docente: { select: { id: true, nombre: true } },
  estudiante: { select: { id: true, nombre: true, numeroMatricula: true } },
  admin: { select: { id: true } },
} as const;

const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;
const esRolAdmin = (role: string) => (ADMIN_ROLES as readonly string[]).includes(role);

const createUsuarioSchema = z.object({
  nombre: z.string().trim().min(1, "Nombre requerido").max(120),
  email: z.string().trim().email("Correo invalido"),
  password: z.string().min(8, "La contrasena debe tener al menos 8 caracteres"),
  role: z.enum(["ADMIN", "DOCENTE", "ESTUDIANTE"]),
  estudianteId: z.string().optional(),
});

const updateUsuarioSchema = z.object({
  nombre: z.string().trim().min(1).max(120).optional(),
  role: z.enum(["ADMIN", "SUPER_ADMIN", "DOCENTE", "ESTUDIANTE"]).optional(),
  activo: z.boolean().optional(),
  password: z.string().min(8, "La contrasena debe tener al menos 8 caracteres").optional().or(z.literal("")),
  estudianteId: z.string().optional(),
});

function isUniqueError(error: unknown, target?: string): boolean {
  if (!(error instanceof Error && "code" in error)) return false;
  const err = error as { code?: string; meta?: { target?: unknown } };
  if (err.code !== "P2002") return false;
  if (!target) return true;
  return JSON.stringify(err.meta?.target ?? "").includes(target);
}

function isFkError(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error as { code?: string }).code === "P2003";
}

async function contarAdminsActivos(): Promise<number> {
  return prisma.user.count({
    where: { role: { in: [...ADMIN_ROLES] }, activo: true },
  });
}

// Listado de cuentas (sin hashes ni datos sensibles)
usuariosRouter.get("/", async (_req, res) => {
  try {
    const usuarios = await prisma.user.findMany({
      select: userSelect,
      orderBy: [{ role: "asc" }, { nombre: "asc" }],
    });
    res.json({ usuarios });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener usuarios" });
  }
});

// Crear cuenta: ADMIN (solo si quien crea es SUPER_ADMIN), DOCENTE o ESTUDIANTE.
// Para DOCENTE se vincula el perfil de docente con ese correo o se crea uno
// mínimo; para ESTUDIANTE se exige vincular un estudiante existente sin cuenta.
usuariosRouter.post("/", async (req, res) => {
  try {
    const parsed = createUsuarioSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const { nombre, email, password, role, estudianteId } = parsed.data;
    const requester = req.user!;

    if (esRolAdmin(role) && requester.role !== "SUPER_ADMIN") {
      return res.status(403).json({ error: "Solo un super administrador puede crear cuentas de administrador" });
    }

    const existe = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existe) {
      return res.status(409).json({ error: "Ya existe un usuario con ese correo" });
    }

    const passwordHash = await hash(password, 12);

    if (role === "ESTUDIANTE") {
      if (!estudianteId) {
        return res.status(400).json({ error: "Selecciona el estudiante al que pertenece la cuenta" });
      }
      const estudiante = await prisma.estudiante.findUnique({
        where: { id: estudianteId },
        select: { id: true, userId: true },
      });
      if (!estudiante) {
        return res.status(404).json({ error: "Estudiante no encontrado" });
      }
      if (estudiante.userId) {
        return res.status(409).json({ error: "Ese estudiante ya tiene una cuenta de acceso" });
      }

      const usuario = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { nombre, email, passwordHash, role: "ESTUDIANTE" },
        });
        await tx.estudiante.update({
          where: { id: estudianteId },
          data: { userId: user.id },
        });
        return tx.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect });
      });
      return res.status(201).json({ usuario });
    }

    if (role === "DOCENTE") {
      const docenteMismoCorreo = await prisma.docente.findUnique({
        where: { correoElectronico: email },
        select: { id: true, userId: true },
      });
      if (docenteMismoCorreo?.userId) {
        return res.status(409).json({ error: "Ya existe un docente con cuenta para ese correo" });
      }

      const usuario = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { nombre, email, passwordHash, role: "DOCENTE" },
        });
        if (docenteMismoCorreo) {
          await tx.docente.update({
            where: { id: docenteMismoCorreo.id },
            data: { userId: user.id },
          });
        } else {
          await tx.docente.create({
            data: { nombre, correoElectronico: email, userId: user.id },
          });
        }
        return tx.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect });
      });
      return res.status(201).json({ usuario });
    }

    // ADMIN / SUPER_ADMIN: perfil Admin mínimo
    const usuario = await prisma.user.create({
      data: {
        nombre,
        email,
        passwordHash,
        role,
        admin: {
          create: { nombre, correoElectronico: email, nivelAcceso: role },
        },
      },
      select: userSelect,
    });

    return res.status(201).json({ usuario });
  } catch (error) {
    console.error(error);
    if (isUniqueError(error, "email") || isUniqueError(error, "correoElectronico")) {
      return res.status(409).json({ error: "Ya existe un usuario o docente con ese correo" });
    }
    res.status(500).json({ error: "Error al crear usuario" });
  }
});

// Editar cuenta: nombre, rol, activo y/o reset de contraseña.
usuariosRouter.put("/:id", async (req, res) => {
  try {
    const parsed = updateUsuarioSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const id = req.params.id;
    const requester = req.user!;

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        email: true,
        role: true,
        activo: true,
        docente: { select: { id: true } },
        estudiante: { select: { id: true } },
        admin: { select: { id: true } },
      },
    });
    if (!target) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    const esPropia = target.id === requester.id;
    const nuevoRol = data.role && data.role !== target.role ? data.role : null;
    const cambiaActivo = data.activo !== undefined && data.activo !== target.activo;

    if (esPropia && data.activo === false) {
      return res.status(400).json({ error: "No puedes desactivar tu propia cuenta" });
    }
    if (esPropia && nuevoRol) {
      return res.status(400).json({ error: "No puedes cambiar tu propio rol" });
    }

    // Solo un SUPER_ADMIN gestiona cuentas de administrador ajenas o
    // concede ese rol.
    const tocaAdmin = esRolAdmin(target.role) || (nuevoRol !== null && esRolAdmin(nuevoRol));
    if (tocaAdmin && !esPropia && requester.role !== "SUPER_ADMIN") {
      return res.status(403).json({ error: "Solo un super administrador puede gestionar cuentas de administrador" });
    }
    if (nuevoRol !== null && esRolAdmin(nuevoRol) && requester.role !== "SUPER_ADMIN") {
      return res.status(403).json({ error: "Solo un super administrador puede asignar el rol de administrador" });
    }

    // Nunca dejar el sistema sin al menos un administrador activo.
    const dejaDeSerAdminActivo =
      esRolAdmin(target.role) &&
      target.activo &&
      ((data.activo === false) || (nuevoRol !== null && !esRolAdmin(nuevoRol)));
    if (dejaDeSerAdminActivo && (await contarAdminsActivos()) <= 1) {
      return res.status(400).json({ error: "Debe existir al menos un administrador activo" });
    }

    const update: {
      nombre?: string;
      role?: "ADMIN" | "SUPER_ADMIN" | "DOCENTE" | "ESTUDIANTE";
      activo?: boolean;
      passwordHash?: string;
    } = {};
    if (data.nombre !== undefined) update.nombre = data.nombre;
    if (data.role !== undefined) update.role = data.role;
    if (cambiaActivo) update.activo = data.activo;
    if (data.password) update.passwordHash = await hash(data.password, 12);

    await prisma.$transaction(async (tx) => {
      if (Object.keys(update).length > 0) {
        await tx.user.update({ where: { id }, data: update });
      }

      if (data.nombre !== undefined) {
        if (target.docente) {
          await tx.docente.update({ where: { id: target.docente.id }, data: { nombre: data.nombre } });
        }
        if (target.admin) {
          await tx.admin.update({ where: { id: target.admin.id }, data: { nombre: data.nombre } });
        }
      }

      if (nuevoRol) {
        // Si deja de ser estudiante, se libera el registro académico para
        // que pueda vincularse a otra cuenta en el futuro.
        if (nuevoRol !== "ESTUDIANTE" && target.estudiante) {
          await tx.estudiante.update({
            where: { id: target.estudiante.id },
            data: { userId: null },
          });
        }
        if (esRolAdmin(nuevoRol)) {
          if (target.admin) {
            await tx.admin.update({
              where: { id: target.admin.id },
              data: { nivelAcceso: nuevoRol },
            });
          } else {
            await tx.admin.create({
              data: {
                nombre: data.nombre ?? target.nombre,
                correoElectronico: target.email,
                nivelAcceso: nuevoRol,
                userId: target.id,
              },
            });
          }
        } else if (nuevoRol === "DOCENTE") {
          if (!target.docente) {
            const docenteMismoCorreo = await tx.docente.findUnique({
              where: { correoElectronico: target.email },
              select: { id: true, userId: true },
            });
            if (docenteMismoCorreo?.userId) {
              throw new Error("DOCENTE_CUENTA_DUPLICADA");
            }
            if (docenteMismoCorreo) {
              await tx.docente.update({
                where: { id: docenteMismoCorreo.id },
                data: { userId: target.id },
              });
            } else {
              await tx.docente.create({
                data: {
                  nombre: data.nombre ?? target.nombre,
                  correoElectronico: target.email,
                  userId: target.id,
                },
              });
            }
          }
        } else if (nuevoRol === "ESTUDIANTE") {
          let estudianteId = target.estudiante?.id;
          if (!estudianteId) {
            if (!data.estudianteId) {
              throw new Error("ESTUDIANTE_REQUERIDO");
            }
            const estudiante = await tx.estudiante.findUnique({
              where: { id: data.estudianteId },
              select: { id: true, userId: true },
            });
            if (!estudiante) throw new Error("ESTUDIANTE_NO_ENCONTRADO");
            if (estudiante.userId) throw new Error("ESTUDIANTE_CON_CUENTA");
            await tx.estudiante.update({
              where: { id: estudiante.id },
              data: { userId: target.id },
            });
            estudianteId = estudiante.id;
          }
        }
      } else if (data.estudianteId && target.role === "ESTUDIANTE" && !target.estudiante) {
        // Cuenta ESTUDIANTE sin estudiante vinculado: permitir vincularlo.
        const estudiante = await tx.estudiante.findUnique({
          where: { id: data.estudianteId },
          select: { id: true, userId: true },
        });
        if (!estudiante) throw new Error("ESTUDIANTE_NO_ENCONTRADO");
        if (estudiante.userId) throw new Error("ESTUDIANTE_CON_CUENTA");
        await tx.estudiante.update({
          where: { id: estudiante.id },
          data: { userId: target.id },
        });
      }
    });

    const usuario = await prisma.user.findUniqueOrThrow({ where: { id }, select: userSelect });
    res.json({ usuario });
  } catch (error) {
    console.error(error);
    if (error instanceof Error) {
      const mensajes: Record<string, [number, string]> = {
        DOCENTE_CUENTA_DUPLICADA: [409, "Ya existe un docente con cuenta para ese correo"],
        ESTUDIANTE_REQUERIDO: [400, "Selecciona el estudiante para vincular la cuenta"],
        ESTUDIANTE_NO_ENCONTRADO: [404, "Estudiante no encontrado"],
        ESTUDIANTE_CON_CUENTA: [409, "Ese estudiante ya tiene una cuenta de acceso"],
      };
      const msg = mensajes[error.message];
      if (msg) return res.status(msg[0]).json({ error: msg[1] });
    }
    if (isUniqueError(error, "email") || isUniqueError(error, "correoElectronico")) {
      return res.status(409).json({ error: "Ya existe un usuario o docente con ese correo" });
    }
    res.status(500).json({ error: "Error al actualizar usuario" });
  }
});

// Eliminar cuenta. No se puede eliminar la propia, el último admin activo,
// una cuenta con perfil docente (borrar el usuario borraría al docente:
// mejor desactivar) ni una cuenta que registró pagos.
usuariosRouter.delete("/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const requester = req.user!;

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        activo: true,
        docente: { select: { id: true } },
        _count: { select: { pagos: true } },
      },
    });
    if (!target) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }
    if (target.id === requester.id) {
      return res.status(400).json({ error: "No puedes eliminar tu propia cuenta" });
    }
    if (esRolAdmin(target.role) && requester.role !== "SUPER_ADMIN") {
      return res.status(403).json({ error: "Solo un super administrador puede eliminar cuentas de administrador" });
    }
    if (esRolAdmin(target.role) && target.activo && (await contarAdminsActivos()) <= 1) {
      return res.status(409).json({ error: "No se puede eliminar el ultimo administrador activo" });
    }
    if (target.docente) {
      return res.status(409).json({
        error: "Esta cuenta tiene un perfil docente: desactiva la cuenta en lugar de eliminarla",
      });
    }
    if (target._count.pagos > 0) {
      return res.status(409).json({
        error: "No se puede eliminar: la cuenta registro pagos. Desactivala en su lugar.",
      });
    }

    await prisma.user.delete({ where: { id } });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    if (isFkError(error)) {
      return res.status(409).json({ error: "No se puede eliminar la cuenta: tiene registros asociados" });
    }
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2025") {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }
    res.status(500).json({ error: "Error al eliminar usuario" });
  }
});
