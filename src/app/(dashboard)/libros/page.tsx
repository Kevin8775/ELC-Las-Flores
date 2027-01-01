"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, BookOpen, Upload, Pencil, Trash2, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { confirmAction } from "@/lib/confirm";
import {
  formatBytes,
  formatoLibroDesdeArchivo,
  uploadLibro,
  LIBRO_ACCEPT,
  MAX_LIBRO_BYTES,
  esArchivoLibroValido,
} from "@/lib/blob";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { Pagination } from "@/components/ui/Pagination";
import { usePagination } from "@/hooks/usePagination";

interface Libro {
  id: string;
  titulo: string;
  autor: string | null;
  descripcion: string | null;
  formato: "PDF" | "WORD" | "POWERPOINT";
  archivoNombre: string;
  archivoTipo: string;
  archivoTamano: number;
  createdAt: string;
  updatedAt: string;
}

const FORMATO_LABEL: Record<string, string> = {
  PDF: "PDF",
  WORD: "Word",
  POWERPOINT: "PowerPoint",
};

const FORMATO_BADGE: Record<string, string> = {
  PDF: "bg-red-100 text-red-700",
  WORD: "bg-blue-100 text-blue-700",
  POWERPOINT: "bg-orange-100 text-orange-700",
};

export default function LibrosAdminPage() {
  const [libros, setLibros] = useState<Libro[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Libro | null>(null);
  const [titulo, setTitulo] = useState("");
  const [autor, setAutor] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const cargar = () =>
    api<{ libros: Libro[] }>("/libros")
      .then((data) => setLibros(data.libros))
      .catch((err) => toast.error(err instanceof Error ? err.message : "Error al cargar libros"))
      .finally(() => setLoading(false));

  useEffect(() => {
    cargar();
  }, []);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return libros;
    return libros.filter((l) =>
      [l.titulo, l.autor ?? "", l.descripcion ?? "", l.archivoNombre, l.formato].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [libros, busqueda]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(filtrados, 8);

  function abrirCrear() {
    setEditing(null);
    setTitulo("");
    setAutor("");
    setDescripcion("");
    setFile(null);
    setProgress(0);
    setOpen(true);
  }

  function abrirEditar(libro: Libro) {
    setEditing(libro);
    setTitulo(libro.titulo);
    setAutor(libro.autor ?? "");
    setDescripcion(libro.descripcion ?? "");
    setFile(null);
    setProgress(0);
    setOpen(true);
  }

  function cerrarModal() {
    if (saving) return;
    setOpen(false);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    if (!f) {
      setFile(null);
      return;
    }
    if (!esArchivoLibroValido(f)) {
      toast.error("Formato no permitido: solo se aceptan archivos PDF, Word o PowerPoint");
      e.target.value = "";
      return;
    }
    if (f.size > MAX_LIBRO_BYTES) {
      toast.error("El archivo supera el maximo de 50 MB");
      e.target.value = "";
      return;
    }
    setFile(f);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      toast.warning("Ingresa el titulo del libro");
      return;
    }
    if (!editing && !file) {
      toast.warning("Selecciona el archivo del libro");
      return;
    }

    setSaving(true);
    setProgress(0);
    try {
      if (editing) {
        const data = await api<{ libro: Libro }>(`/libros/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({
            titulo: titulo.trim(),
            autor: autor.trim() || null,
            descripcion: descripcion.trim() || null,
          }),
        });
        setLibros((prev) => prev.map((l) => (l.id === editing.id ? data.libro : l)));
        toast.success("Libro actualizado");
      } else if (file) {
        const subido = await uploadLibro(file, setProgress);
        const data = await api<{ libro: Libro }>("/libros", {
          method: "POST",
          body: JSON.stringify({
            titulo: titulo.trim(),
            autor: autor.trim() || null,
            descripcion: descripcion.trim() || null,
            archivoNombre: subido.nombre,
            archivoUrl: subido.url,
            archivoTipo: subido.tipo,
            archivoTamano: subido.tamano,
          }),
        });
        setLibros((prev) => [data.libro, ...prev]);
        toast.success(`Libro subido (${FORMATO_LABEL[formatoLibroDesdeArchivo(file)]})`);
      }
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar libro");
    } finally {
      setSaving(false);
    }
  }

  async function eliminar(libro: Libro) {
    if (
      !(await confirmAction(
        `¿Eliminar "${libro.titulo}"? Si tiene ventas registradas se desactivara para conservar el historial.`,
        "Eliminar libro"
      ))
    ) {
      return;
    }
    try {
      await api(`/libros/${libro.id}`, { method: "DELETE" });
      setLibros((prev) => prev.filter((l) => l.id !== libro.id));
      toast.success("Libro eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar libro");
    }
  }

  async function descargar(libro: Libro) {
    try {
      const data = await api<{ url: string; nombre: string }>(`/libros/${libro.id}/descarga`);
      const a = document.createElement("a");
      a.href = data.url;
      a.download = data.nombre;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al descargar libro");
    }
  }

  return (
    <main>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Libros</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            Sube material en PDF, Word o PowerPoint para descarga de usuarios con sesion
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" /> Agregar libro
        </Button>
      </div>

      <div className="mt-4 max-w-md">
        <SearchInput
          value={busqueda}
          onChange={(v) => {
            setBusqueda(v);
            setPage(1);
          }}
          label="Buscar libro"
          placeholder="Buscar por titulo, autor o archivo..."
        />
      </div>

      {loading ? (
        <div className="mt-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A5F]" />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {libros.length === 0 && (
            <div className="elc-card p-8 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-ink-ghost" />
              <p className="mt-3 text-sm text-ink-subtle">No hay libros subidos aun.</p>
            </div>
          )}
          {libros.length > 0 && filtrados.length === 0 && (
            <div className="elc-card border-dashed p-8 text-center text-sm text-ink-faint">
              Sin resultados para la busqueda
            </div>
          )}

          {pageItems.length > 0 && (
            <div className="elc-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-sunken text-left">
                  <tr>
                    <th scope="col" className="p-3">Libro</th>
                    <th scope="col" className="p-3">Formato</th>
                    <th scope="col" className="p-3">Archivo</th>
                    <th scope="col" className="p-3">Subido</th>
                    <th scope="col" className="p-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((l) => (
                    <tr key={l.id} className="border-t border-line">
                      <td className="p-3">
                        <p className="font-semibold text-ink">{l.titulo}</p>
                        {l.autor && <p className="text-xs text-ink-subtle">{l.autor}</p>}
                        {l.descripcion && (
                          <p className="mt-1 line-clamp-2 max-w-md text-xs text-ink-subtle">
                            {l.descripcion}
                          </p>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            FORMATO_BADGE[l.formato] ?? "bg-surface-muted text-ink-muted"
                          }`}
                        >
                          {FORMATO_LABEL[l.formato] ?? l.formato}
                        </span>
                      </td>
                      <td className="p-3">
                        <p className="max-w-[14rem] truncate text-xs text-ink-muted" title={l.archivoNombre}>
                          {l.archivoNombre}
                        </p>
                        <p className="text-xs text-ink-faint">{formatBytes(l.archivoTamano)}</p>
                      </td>
                      <td className="whitespace-nowrap p-3 text-xs text-ink-subtle">
                        {formatDate(l.createdAt)}
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => descargar(l)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-ink-mid transition hover:bg-surface-strong"
                            title="Descargar"
                            aria-label={`Descargar libro: ${l.titulo}`}
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirEditar(l)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-700 transition hover:bg-blue-200"
                            title="Editar"
                            aria-label={`Editar libro: ${l.titulo}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminar(l)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-700 transition hover:bg-red-200"
                            title="Eliminar"
                            aria-label={`Eliminar libro: ${l.titulo}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalItems > pageSize && (
            <div className="overflow-hidden rounded-2xl border border-line bg-surface-raised">
              <Pagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}

      <Modal
        open={open}
        onClose={cerrarModal}
        title={editing ? "Editar libro" : "Agregar libro"}
        className="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            required
            maxLength={200}
            placeholder="Ej: American English File 1"
          />
          <Input
            label="Autor"
            value={autor}
            onChange={(e) => setAutor(e.target.value)}
            maxLength={200}
            placeholder="Opcional"
          />
          <Textarea
            label="Descripcion"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Descripcion breve (opcional)"
          />

          {editing ? (
            <div className="rounded-xl border border-line bg-surface-sunken p-3 text-sm">
              <p className="font-medium text-ink-mid">{editing.archivoNombre}</p>
              <p className="text-xs text-ink-subtle">
                {FORMATO_LABEL[editing.formato]} · {formatBytes(editing.archivoTamano)}
              </p>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-ink-mid mb-1">
                Archivo <span className="text-red-500">*</span>
              </label>
              <input
                type="file"
                accept={LIBRO_ACCEPT}
                onChange={handleFileChange}
                required
                className="w-full rounded-xl border border-line px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10 file:mr-4 file:rounded-lg file:border-0 file:bg-[#1E3A5F] file:px-3 file:py-1 file:text-sm file:text-white file:font-semibold hover:file:bg-[#2E5587]"
              />
              <p className="mt-1 text-xs text-ink-subtle">
                PDF, Word o PowerPoint. Maximo 50 MB.
              </p>
              {file && (
                <p className="mt-2 flex items-center gap-2 text-xs text-ink-muted">
                  <Upload className="h-3.5 w-3.5" />
                  {file.name} · {formatBytes(file.size)}
                </p>
              )}
              {saving && progress > 0 && (
                <div className="mt-3">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    aria-label="Progreso de subida"
                  >
                    <div
                      className="h-full rounded-full bg-[#1E3A5F] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-subtle">Subiendo... {progress}%</p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={cerrarModal} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {saving ? "Guardando..." : editing ? "Guardar cambios" : "Subir libro"}
            </Button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
