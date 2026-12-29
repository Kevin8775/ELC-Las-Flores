import { Router } from "express";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { hash } from "bcryptjs";
import { prisma } from "../lib/prisma";
import { config } from "../config";
import { sendPasswordResetEmail } from "../lib/email";

export const recuperacionRouter = Router();

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

recuperacionRouter.post("/forgot-password", async (req, res) => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const { email } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.activo) {
      return res.json({ message: "Si el correo existe, te enviamos un enlace de recuperacion" });
    }

    const secret = new TextEncoder().encode(config.jwtSecret);
    const token = await new SignJWT({
      id: user.id,
      purpose: "reset",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);

    const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";
    const resetUrl = `${frontendUrl}/restablecer?token=${token}`;

    try {
      await sendPasswordResetEmail(email, resetUrl);
    } catch {
      // El envio de email es best-effort; la respuesta es la misma
    }

    return res.json({ message: "Si el correo existe, te enviamos un enlace de recuperacion" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Error al procesar la recuperacion de contrasena" });
  }
});

recuperacionRouter.post("/reset-password", async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
  }

  const { token, newPassword } = parsed.data;

  const secret = new TextEncoder().encode(config.jwtSecret);
  let payload: { id?: string; purpose?: string };
  try {
    const { payload: verified } = await jwtVerify(token, secret);
    if (verified.purpose !== "reset") {
      return res.status(400).json({ error: "Token invalido" });
    }
    payload = verified as unknown as { id?: string; purpose?: string };
  } catch {
    return res.status(400).json({ error: "Token invalido o expirado" });
  }

  if (!payload.id) {
    return res.status(400).json({ error: "Token invalido o expirado" });
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!user || !user.activo) {
      return res.status(400).json({ error: "Token invalido o expirado" });
    }

    const passwordHash = await hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return res.json({ message: "Contrasena actualizada" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Error al actualizar la contrasena" });
  }
});
