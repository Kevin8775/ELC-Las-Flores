import type { Request, Response, NextFunction } from "express";
import { jwtVerify } from "jose";
import { config } from "../config";
import { prisma } from "../lib/prisma";

export interface AuthPayload {
  id: string;
  email: string;
  role: string;
  nombre: string;
}

declare global {
  // Requiere un namespace: así lo pide la API de augmentation de Express.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token requerido" });
  }

  const token = header.slice(7);
  const secret = new TextEncoder().encode(config.jwtSecret);

  let payload: AuthPayload;
  try {
    const verified = await jwtVerify(token, secret);
    payload = verified.payload as unknown as AuthPayload;
  } catch {
    return res.status(401).json({ error: "Token invalido o expirado" });
  }

  // El token dura 7 dias: si la cuenta fue desactivada, eliminada o cambió
  // de rol, el JWT viejo no debe seguir dando acceso. Se consulta el usuario
  // real y se refresca req.user con sus datos vigentes.
  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, email: true, role: true, nombre: true, activo: true },
    });
    if (!user || !user.activo) {
      return res.status(401).json({ error: "Usuario no encontrado o inactivo" });
    }
    req.user = { id: user.id, email: user.email, role: user.role, nombre: user.nombre };
    next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Error al validar la sesion" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "No tienes permiso para esta accion" });
    }
    next();
  };
}
