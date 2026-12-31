import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Límites y tipos permitidos: imágenes para noticias/slides y documentos
// (PDF, Word, PowerPoint) para el módulo de libros.
const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const LIBRO_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
const LIBRO_MAX_BYTES = 50 * 1024 * 1024;
const LIBRO_EXT_RE = /\.(pdf|docx?|pptx?)$/i;

class UploadAuthError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function validarAdmin(request: NextRequest): Promise<void> {
  const token = request.cookies.get("session_token")?.value;
  if (!token) {
    throw new UploadAuthError("Sesion requerida", 401);
  }
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new UploadAuthError("Configuracion de sesion no disponible", 500);
  }
  let role = "";
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    role = String(payload.role ?? "");
  } catch {
    throw new UploadAuthError("Sesion invalida", 401);
  }
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    throw new UploadAuthError("No tienes permiso para esta accion", 403);
  }
}

/**
 * Emisión de tokens para subida directa a Vercel Blob desde el navegador
 * (`upload()` de `@vercel/blob/client`). Valida sesión admin, tipo de
 * archivo y tamaño antes de firmar el token.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Solicitud invalida" }, { status: 400 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        await validarAdmin(request);

        let kind: "image" | "libro" = "image";
        try {
          const parsed = JSON.parse(clientPayload ?? "{}") as { kind?: string };
          if (parsed.kind === "libro") kind = "libro";
        } catch {
          // Sin payload válido: se infiere por la ruta.
        }
        if (pathname.startsWith("elc/libros/")) kind = "libro";

        if (kind === "libro") {
          if (!LIBRO_EXT_RE.test(pathname)) {
            throw new UploadAuthError(
              "Formato no permitido: solo se aceptan archivos PDF, Word o PowerPoint",
              400
            );
          }
          return {
            allowedContentTypes: [...LIBRO_TYPES],
            maximumSizeInBytes: LIBRO_MAX_BYTES,
            addRandomSuffix: true,
            cacheControlMaxAge: 365 * 24 * 60 * 60,
          };
        }

        if (!pathname.startsWith("elc/")) {
          throw new UploadAuthError("Ruta de archivo no permitida", 400);
        }
        return {
          allowedContentTypes: [...IMAGE_TYPES],
          maximumSizeInBytes: IMAGE_MAX_BYTES,
          addRandomSuffix: true,
          cacheControlMaxAge: 365 * 24 * 60 * 60,
        };
      },
      onUploadCompleted: async () => {
        // La URL final la guarda el cliente mediante la API del backend.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    if (error instanceof UploadAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error al subir archivo" },
      { status: 400 }
    );
  }
}
