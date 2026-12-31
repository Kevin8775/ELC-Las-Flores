import { upload } from "@vercel/blob/client";

// Límites de subida compartidos entre cliente y servidor.
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_LIBRO_BYTES = 50 * 1024 * 1024; // 50 MB

export const LIBRO_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
] as const;

export const LIBRO_ACCEPT =
  ".pdf,.doc,.docx,.ppt,.pptx," +
  LIBRO_MIME_TYPES.join(",");

const LIBRO_EXT_RE = /\.(pdf|docx?|pptx?)$/i;

const MIME_POR_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function esArchivoLibroValido(file: File): boolean {
  if (LIBRO_EXT_RE.test(file.name)) return true;
  return (LIBRO_MIME_TYPES as readonly string[]).includes(file.type);
}

export function mimeLibro(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_POR_EXTENSION[ext] ?? "application/octet-stream";
}

export function formatoLibroDesdeArchivo(file: File): "PDF" | "WORD" | "POWERPOINT" {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf" || file.type === "application/pdf") return "PDF";
  if (ext === "doc" || ext === "docx" || file.type.includes("word")) return "WORD";
  return "POWERPOINT";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const unidades = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), unidades.length - 1);
  const valor = bytes / Math.pow(1024, i);
  return `${valor.toFixed(i === 0 ? 0 : valor >= 10 ? 0 : 1)} ${unidades[i]}`;
}

/**
 * Sube una imagen desde el navegador directo a Vercel Blob usando el
 * token firmado por `/api/blob/handle-upload`.
 */
export async function uploadImage(file: File, folder: string): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Solo se permiten imagenes");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("La imagen supera el maximo de 5 MB");
  }
  const blob = await upload(`${folder}/${file.name}`, file, {
    access: "public",
    handleUploadUrl: "/api/blob/handle-upload",
    clientPayload: JSON.stringify({ kind: "image" }),
    contentType: file.type,
  });
  return blob.url;
}

export interface SubidaLibroResultado {
  url: string;
  nombre: string;
  tipo: string;
  tamano: number;
}

/**
 * Sube un libro (PDF, Word o PowerPoint) directo a Vercel Blob con
 * progreso. El servidor valida sesión admin, tipo y tamaño máximo (50 MB).
 */
export async function uploadLibro(
  file: File,
  onProgress?: (progress: number) => void
): Promise<SubidaLibroResultado> {
  if (!esArchivoLibroValido(file)) {
    throw new Error("Formato no permitido: solo se aceptan archivos PDF, Word o PowerPoint");
  }
  if (file.size > MAX_LIBRO_BYTES) {
    throw new Error("El archivo supera el maximo de 50 MB");
  }
  const contentType = mimeLibro(file);
  const blob = await upload(`elc/libros/${file.name}`, file, {
    access: "public",
    handleUploadUrl: "/api/blob/handle-upload",
    clientPayload: JSON.stringify({ kind: "libro" }),
    contentType,
    multipart: true,
    onUploadProgress: ({ percentage }) => {
      onProgress?.(Math.round(percentage));
    },
  });
  return {
    url: blob.url,
    nombre: file.name,
    tipo: contentType,
    tamano: file.size,
  };
}
