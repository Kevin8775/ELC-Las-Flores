"use client";

import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { z } from "zod";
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
import { useEstudiantes, type GrupoDisponible } from "@/hooks/useEstudiantes";

const step1Schema = z.object({
  nombre: z.string().min(1, "Nombre requerido"),
  fechaNacimiento: z.string().min(1, "Fecha requerida"),
  genero: z.enum(["M", "F"], { message: "Genero requerido" }),
});

const step2Schema = z.object({
  nivel: z.enum(["BASICO", "INTERMEDIO", "AVANZADO"], { message: "Nivel requerido" }),
  turno: z.enum(["MATUTINO", "VESPERTINO"], { message: "Turno requerido" }),
});

const step3Schema = z.object({
  correoElectronico: z.string().email("Correo invalido").optional().or(z.literal("")),
  telefono: z.string().optional().or(z.literal("")),
  direccion: z.string().min(1, "Direccion requerida"),
});

const step4Schema = z.object({
  tutorNombre: z.string().min(1, "Nombre del tutor requerido"),
  tutorParentesco: z.string().min(1, "Parentesco requerido"),
  tutorTelefono: z.string().min(1, "Telefono del tutor requerido"),
  tutorCorreo: z.string().email("Correo invalido").optional().or(z.literal("")),
  tutorDireccion: z.string().optional().or(z.literal("")),
});

// Los pasos se definen a nivel de módulo: definirlos dentro del componente
// los recrea en cada render y React los desmonta (pierde el foco del campo).
function GrupoPreview({ grupos }: { grupos: GrupoDisponible[] }) {
  const { watch } = useFormContext();
  const nivel = watch("nivel");
  const turno = watch("turno");
  const candidatos = useMemo(() => {
    if (!nivel || !turno) return [];
    return grupos.filter((g) => g.nivel === nivel && g.turno === turno);
  }, [nivel, turno, grupos]);
  const grupo = candidatos[0] ?? null;

  return (
    <div className="mt-4 rounded-xl border border-line bg-surface-sunken p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">Grupo asignado</p>
        <span className="text-xs uppercase tracking-[0.2em] text-ink-faint">Automatico</span>
      </div>
      {grupo ? (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-mid">
            <span className="rounded-full bg-surface-raised px-3 py-1 font-semibold text-[#1E3A5F]">{grupo.nombre}</span>
            <span className="text-ink-subtle">{grupo.docente?.nombre ? `Docente: ${grupo.docente.nombre}` : "Sin docente"}</span>
          </div>
          {candidatos.length > 1 && (
            <p className="mt-2 text-xs text-ink-subtle">
              Hay {candidatos.length} grupos activos para ese nivel y turno; se asigna el primero creado.
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-subtle">
          {nivel && turno
            ? "No hay grupo activo para ese nivel y turno: el estudiante quedará sin grupo."
            : "Selecciona nivel y turno para ver el grupo."}
        </p>
      )}
    </div>
  );
}

function EstudianteStep1() {
  const { register } = useFormContext();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input name="nombre" label="Nombre completo" required registerReturn={register("nombre")} />
      <Input name="fechaNacimiento" label="Fecha de nacimiento" type="date" required registerReturn={register("fechaNacimiento")} />
      <Select name="genero" label="Genero" options={["M", "F"]} required registerReturn={register("genero")} />
    </div>
  );
}

function EstudianteStep2({ grupos }: { grupos: GrupoDisponible[] }) {
  const { register } = useFormContext();
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select name="nivel" label="Nivel" options={["BASICO", "INTERMEDIO", "AVANZADO"]} required registerReturn={register("nivel")} />
        <Select
          name="turno"
          label="Turno"
          options={[
            { value: "MATUTINO", label: "Sabatino - Mañana" },
            { value: "VESPERTINO", label: "Sabatino - Tarde" },
          ]}
          required
          registerReturn={register("turno")}
        />
      </div>
      <GrupoPreview grupos={grupos} />
    </div>
  );
}

function EstudianteStep3() {
  const { register } = useFormContext();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input name="correoElectronico" label="Correo electronico" type="email" registerReturn={register("correoElectronico")} />
      <Input name="telefono" label="Telefono" registerReturn={register("telefono")} />
      <Input name="direccion" label="Direccion completa" className="sm:col-span-2" required registerReturn={register("direccion")} />
    </div>
  );
}

function EstudianteStep4() {
  const { register } = useFormContext();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input name="tutorNombre" label="Nombre del tutor" required registerReturn={register("tutorNombre")} />
      <Input name="tutorParentesco" label="Parentesco" required registerReturn={register("tutorParentesco")} />
      <Input name="tutorTelefono" label="Telefono del tutor" required registerReturn={register("tutorTelefono")} />
      <Input name="tutorCorreo" label="Correo del tutor" type="email" registerReturn={register("tutorCorreo")} />
      <Input name="tutorDireccion" label="Direccion del tutor" className="sm:col-span-2" registerReturn={register("tutorDireccion")} />
    </div>
  );
}

export default function EstudiantesPage() {
  const { estudiantes, grupos, loading, submit, remove } = useEstudiantes();
  const [busqueda, setBusqueda] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const editingEstudiante = estudiantes.find((e) => e.id === editingId) ?? null;
  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return estudiantes;
    return estudiantes.filter((e) =>
      [e.numeroMatricula, e.nombre, e.nivel, e.turno, e.estado].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [estudiantes, busqueda]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(filtrados, 10);

  const defaultValues = useMemo(() => {
    if (editingEstudiante) {
      return {
        nombre: editingEstudiante.nombre,
        fechaNacimiento: editingEstudiante.fechaNacimiento?.slice(0, 10) ?? "",
        genero: editingEstudiante.genero,
        nivel: editingEstudiante.nivel,
        turno: editingEstudiante.turno,
        correoElectronico: editingEstudiante.correoElectronico ?? "",
        telefono: editingEstudiante.telefono ?? "",
        direccion: editingEstudiante.direccion,
        tutorNombre: editingEstudiante.tutorNombre,
        tutorParentesco: editingEstudiante.tutorParentesco,
        tutorTelefono: editingEstudiante.tutorTelefono,
        tutorCorreo: editingEstudiante.tutorCorreo ?? "",
        tutorDireccion: editingEstudiante.tutorDireccion ?? "",
      };
    }
    return {
      nombre: "",
      fechaNacimiento: "",
      genero: "",
      nivel: "",
      turno: "",
      correoElectronico: "",
      telefono: "",
      direccion: "",
      tutorNombre: "",
      tutorParentesco: "",
      tutorTelefono: "",
      tutorCorreo: "",
      tutorDireccion: "",
    };
  }, [editingEstudiante]);

  async function handleSubmit(data: Record<string, unknown>) {
    setSubmitting(true);
    try {
      await submit(data, editingId);
      toast.success(editingId ? "Estudiante actualizado" : "Estudiante creado");
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar estudiante");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("¿Eliminar este estudiante? Esta acción no se puede deshacer.", "Eliminar estudiante"))) return;
    try {
      await remove(id);
      toast.success("Estudiante eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar estudiante");
    }
  }

  const steps: Step[] = [
    { label: "Datos personales", schema: step1Schema, children: <EstudianteStep1 /> },
    { label: "Academico", schema: step2Schema, children: <EstudianteStep2 grupos={grupos} /> },
    { label: "Contacto", schema: step3Schema, children: <EstudianteStep3 /> },
    { label: "Tutor", schema: step4Schema, children: <EstudianteStep4 /> },
  ];

  return (
    <main>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Gestión de estudiantes</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            Expediente académico, contacto y tutor de cada estudiante
          </p>
        </div>
        <Button onClick={() => { setEditingId(null); setShowForm(true); }}>
          Nuevo estudiante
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
            label="Buscar estudiante"
            placeholder="Buscar por nombre, matrícula, nivel o turno..."
          />
        </div>
        <span className="text-xs font-medium text-ink-faint">
          {totalItems} estudiante{totalItems === 1 ? "" : "s"}
        </span>
      </div>

      {showForm && (
        <MultiStepForm
          steps={steps}
          onSubmit={handleSubmit}
          defaultValues={defaultValues}
          isEditing={!!editingId}
          title={editingId ? "Editar estudiante" : "Nuevo estudiante"}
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
                  <th scope="col" className="p-3">Matrícula</th>
                  <th scope="col" className="p-3">Nombre</th>
                  <th scope="col" className="p-3">Nivel</th>
                  <th scope="col" className="p-3">Turno</th>
                  <th scope="col" className="p-3">Estado</th>
                  <th scope="col" className="p-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="p-3 font-mono text-xs">{e.numeroMatricula}</td>
                    <td className="p-3 font-medium">{e.nombre}</td>
                    <td className="p-3">{e.nivel}</td>
                    <td className="p-3">{e.turno}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                          e.estado === "ACTIVO"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-surface-muted text-ink-muted"
                        }`}
                      >
                        {e.estado}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-3">
                        <button onClick={() => { setEditingId(e.id); setShowForm(true); }} className="text-sm font-medium text-[#1E3A5F] underline-offset-2 hover:underline">Editar</button>
                        <button onClick={() => handleDelete(e.id)} className="text-sm font-medium text-red-700 underline-offset-2 hover:underline">Eliminar</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtrados.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-ink-faint">
                      {estudiantes.length === 0 ? "No hay estudiantes registrados" : "Sin resultados para la búsqueda"}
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
