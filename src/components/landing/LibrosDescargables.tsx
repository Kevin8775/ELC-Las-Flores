"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Cookies from "js-cookie";
import { BookOpen, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/blob";

interface Libro {
  id: string;
  titulo: string;
  autor: string | null;
  descripcion: string | null;
  formato: "PDF" | "WORD" | "POWERPOINT";
  archivoNombre: string;
  archivoTamano: number;
}

const FORMATO_LABEL: Record<string, string> = {
  PDF: "PDF",
  WORD: "Word",
  POWERPOINT: "PowerPoint",
};

/**
 * Biblioteca digital del landing. El listado es público, pero la descarga
 * exige sesión iniciada: sin cookie se redirige a /login y el backend
 * valida el token en GET /libros/:id/descarga.
 */
export function LibrosDescargables() {
  const router = useRouter();
  const [libros, setLibros] = useState<Libro[]>([]);
  const [loading, setLoading] = useState(true);
  const [descargandoId, setDescargandoId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ libros: Libro[] }>("/libros", { skipAuth: true })
      .then((data) => {
        if (!cancelled) setLibros(data.libros);
      })
      .catch(() => {
        if (!cancelled) setLibros([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function descargar(libro: Libro) {
    if (!Cookies.get("session_token")) {
      toast.info("Inicia sesion para descargar este libro");
      router.push("/login");
      return;
    }
    setDescargandoId(libro.id);
    try {
      const data = await api<{ url: string; nombre: string }>(
        `/libros/${libro.id}/descarga`
      );
      const link = document.createElement("a");
      link.href = data.url;
      link.download = data.nombre;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al descargar libro");
    } finally {
      setDescargandoId(null);
    }
  }

  if (loading) {
    return (
      <div className="mt-10 flex justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Cargando libros" />
      </div>
    );
  }

  if (libros.length === 0) return null;

  return (
    <div className="mt-12 border-t border-slate-200 pt-10">
      <h3 className="font-serif text-2xl font-black text-primary">Biblioteca digital</h3>
      <p className="mt-2 text-sm text-slate-600">
        Descarga los libros en PDF, Word o PowerPoint. Necesitas iniciar sesión.
      </p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {libros.map((libro) => (
          <li
            key={libro.id}
            className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{libro.titulo}</p>
                <p className="text-xs text-slate-500">
                  {FORMATO_LABEL[libro.formato] ?? libro.formato}
                  {libro.autor ? ` · ${libro.autor}` : ""} · {formatBytes(libro.archivoTamano)}
                </p>
                {libro.descripcion && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{libro.descripcion}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => descargar(libro)}
              disabled={descargandoId === libro.id}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white transition hover:bg-primary-light disabled:opacity-60"
              aria-label={`Descargar ${libro.titulo}`}
            >
              {descargandoId === libro.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Descargar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
