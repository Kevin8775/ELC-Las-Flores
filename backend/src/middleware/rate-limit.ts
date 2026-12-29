import type { NextFunction, Request, Response } from "express";

// Rate limiting en memoria (sin dependencias). Cubre login y recuperación
// de contraseña: fuerza bruta y enumeración de correos. En Render hay una
// sola instancia, por lo que el mapa en memoria es suficiente; si algún día
// hay varias, moverlo a Redis.
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function prune(now: number) {
  // Limpieza perezosa: solo cuando el mapa crece demasiado.
  if (buckets.size < 10_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function rateLimit(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message: string;
}) {
  const { windowMs, max, keyPrefix, message } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    prune(now);

    // Identificador: IP + correo intentado (si el body es válido), para no
    // castigar a toda una red compartida por un solo usuario con errores.
    const email = typeof req.body?.email === "string" ? req.body.email.toLowerCase() : "";
    const key = `${keyPrefix}|${req.ip ?? "ip-desconocida"}|${email}`;

    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const secondsLeft = Math.ceil((bucket.resetAt - now) / 1000);
      const minutes = Math.max(1, Math.ceil(secondsLeft / 60));
      res.setHeader("Retry-After", String(secondsLeft));
      return res.status(429).json({
        error: `${message}. Intenta de nuevo en ${minutes} minuto${minutes === 1 ? "" : "s"}.`,
      });
    }
    return next();
  };
}
