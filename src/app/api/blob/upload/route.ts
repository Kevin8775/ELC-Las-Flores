import { put, type PutBlobResult } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Límites de subida: solo imágenes, tamaño acotado.
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Subida autenticada a Vercel Blob. Requiere la cookie `session_token`
 * (JWT firmado por el backend) con rol ADMIN o SUPER_ADMIN, y valida
 * tipo y tamaño del archivo. Sin esta verificación cualquiera podría
 * alojar archivos públicos a costa del proyecto.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const token = request.cookies.get("session_token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Sesion requerida" }, { status: 401 });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    // Fail closed: sin secreto no se puede verificar nada.
    return NextResponse.json(
      { error: "Configuracion de sesion no disponible" },
      { status: 500 }
    );
  }

  let role = "";
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    role = String(payload.role ?? "");
  } catch {
    return NextResponse.json({ error: "Sesion invalida" }, { status: 401 });
  }

  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "No tienes permiso para esta accion" }, { status: 403 });
  }

  const form = await request.formData();
  const file = form.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Tipo de archivo no permitido (solo imagenes)" },
      { status: 400 }
    );
  }
  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: "La imagen supera el maximo de 5 MB" },
      { status: 400 }
    );
  }

  const blob: PutBlobResult = await put(file.name, file, {
    access: "public",
    addRandomSuffix: true,
    cacheControlMaxAge: 365 * 24 * 60 * 60,
  });

  return NextResponse.json({ url: blob.url });
}
