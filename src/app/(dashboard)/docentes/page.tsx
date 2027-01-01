"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { z } from "zod";
import { api } from "@/lib/api";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { MultiStepForm, Step } from "@/components/ui/MultiStepForm";
import { confirmAction } from "@/lib/confirm";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Pagination } from "@/components/ui/Pagination";
import { usePagination } from "@/hooks/usePagination";

interface Docente {
  id: string;
  nombre: string;
  correoElectronico: string;
  telefono?: string;
  genero?: string;
  direccion?: string;
  especialidad?: string;
  estado: string;
}

const step1Schema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  correoElectronico: z.string().email("Correo invalido").min(1, "Correo requerido"),
  telefono: z.string().optional().or(z.literal("")),
  genero: z.string().optional().or(z.literal("")),
});

const step2Schema = z.object({
  direccion: z.string().optional().or(z.literal("")),
  especialidad: z.string().optional().or(z.literal("")),
});

// Los pasos se definen a nivel de módulo: definirlos dentro del componente
// los recrea en cada render y React los desmonta (pierde el foco del campo).
function DocenteStep1() {
  const { register } = useFormContext();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input name="nombre" label="Nombre completo" required registerReturn={register("nombre")} />
      <Input name="correoElectronico" label="Correo electronico" type="email" required registerReturn={register("correoElectronico")} />
      <Input name="telefono" label="Telefono" registerReturn={register("telefono")} />
      <Select name="genero" label="Genero" options={["M", "F"]} registerReturn={register("genero")} />
    </div>
  );
}

function DocenteStep2() {
  const { register } = useFormContext();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input name="direccion" label="Direccion" className="sm:col-span-2" registerReturn={register("direccion")} />
      <Input name="especialidad" label="Especialidad" registerReturn={register("especialidad")} />
    </div>
  );
}

export default function DocentesPage() {
  const [docentes, setDocentes] = useState<Docente[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const editingDocente = docentes.find((d) => d.id === editingId) ?? null;
  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return docentes;
    return docentes.filter((d) =>
      [d.nombre, d.correoElectronico, d.especialidad ?? "", d.estado].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [docentes, busqueda]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(filtrados, 10);

  useEffect(() => {
    api<{ docentes: Docente[] }>("/docentes")
      .then((data) => setDocentes(data.docentes))
      .catch(() => toast.error("Error al cargar docentes"))
      .finally(() => setLoading(false));
  }, []);

  const defaultValues = useMemo(() => {
    if (editingDocente) {
      return {
        nombre: editingDocente.nombre,
        correoElectronico: editingDocente.correoElectronico,
        telefono: editingDocente.telefono ?? "",
        genero: editingDocente.genero ?? "",
        direccion: editingDocente.direccion ?? "",
        especialidad: editingDocente.especialidad ?? "",
      };
    }
    return {
      nombre: "",
      correoElectronico: "",
      telefono: "",
      genero: "",
      direccion: "",
      especialidad: "",
    };
  }, [editingDocente]);

  async function handleSubmit(data: Record<string, unknown>) {
    setSubmitting(true);
    try {
      if (editingId) {
        const result = await api<{ docente: Docente }>(`/docentes/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(data),
        });
        setDocentes((prev) => prev.map((d) => (d.id === editingId ? result.docente : d)));
        toast.success("Docente actualizado");
      } else {
        const result = await api<{ docente: Docente }>("/docentes", {
          method: "POST",
          body: JSON.stringify(data),
        });
        setDocentes((prev) => [...prev, result.docente]);
        toast.success("Docente creado");
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar docente");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("¿Eliminar este docente? Esta acción no se puede deshacer.", "Eliminar docente"))) return;
    try {
      await api(`/docentes/${id}`, { method: "DELETE" });
      setDocentes((prev) => prev.filter((d) => d.id !== id));
      toast.success("Docente eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar docente");
    }
  }

  const steps: Step[] = [
    { label: "Datos personales", schema: step1Schema, children: <DocenteStep1 /> },
    { label: "Detalles", schema: step2Schema, children: <DocenteStep2 /> },
  ];

  return (
    <main>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Gestión de docentes</h1>
          <p className="mt-1 text-sm text-ink-subtle">Personal docente y sus datos de contacto</p>
        </div>
        <Button onClick={() => { setEditingId(null); setShowForm(true); }}>
          Nuevo docente
        </Button>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm">
          <SearchInput
            value={busqueda}
            onChange={(v) => {
              setBusqueda(v);
              setPage(1);
            }}
            label="Buscar docente"
            placeholder="Buscar por nombre, correo o especialidad..."
          />
        </div>
        <span className="text-xs font-medium text-ink-faint">
          {totalItems} docente{totalItems === 1 ? "" : "s"}
        </span>
      </div>

      {showForm && (
        <MultiStepForm
          steps={steps}
          onSubmit={handleSubmit}
          defaultValues={defaultValues}
          isEditing={!!editingId}
          title={editingId ? "Editar docente" : "Nuevo docente"}
          onClose={() => { setShowForm(false); setEditingId(null); }}
          submitting={submitting}
        />
      )}

      {loading ? (
        <div className="mt-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A5F]" />
        </div>
      ) : (
        <div className="elc-card mt-6 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-sunken text-left">
                <tr>
                  <th scope="col" className="p-3">Nombre</th>
                  <th scope="col" className="p-3">Correo</th>
                  <th scope="col" className="p-3">Especialidad</th>
                  <th scope="col" className="p-3">Estado</th>
                  <th scope="col" className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((d) => (
                  <tr key={d.id} className="border-t border-line">
                    <td className="p-3 font-medium">{d.nombre}</td>
                    <td className="p-3">{d.correoElectronico}</td>
                    <td className="p-3">{d.especialidad ?? "—"}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                          d.estado === "ACTIVO"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {d.estado}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-3">
                        <button onClick={() => { setEditingId(d.id); setShowForm(true); }} className="text-sm font-medium text-[#1E3A5F] underline-offset-2 hover:underline">Editar</button>
                        <button onClick={() => handleDelete(d.id)} className="text-sm font-medium text-red-700 underline-offset-2 hover:underline">Eliminar</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtrados.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-ink-faint">
                      {docentes.length === 0 ? "No hay docentes registrados" : "Sin resultados para la búsqueda"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} />
        </div>
      )}
    </main>
  );
}
