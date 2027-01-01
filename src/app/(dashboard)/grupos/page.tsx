"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { confirmAction } from "@/lib/confirm";
import { AssignTeacherModal } from "@/components/grupo/AssignTeacherModal";
import { GrupoFormModal } from "@/components/grupo/GrupoFormModal";
import { TeacherWarningModal } from "@/components/grupo/TeacherWarningModal";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Pagination } from "@/components/ui/Pagination";
import { usePagination } from "@/hooks/usePagination";
import {
  useGrupos,
  type Grupo,
  type GrupoInput,
  type ExistingGroup,
} from "@/hooks/useGrupos";

const turnoLabel: Record<string, string> = {
  MATUTINO: "Mañana",
  VESPERTINO: "Tarde",
  SABATINO: "Sabatino",
};

const nivelLabel: Record<string, string> = {
  BASICO: "Basico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

export default function GruposPage() {
  const { grupos, loading, loadGrupos, createGrupo, updateGrupo, deleteGrupo, reassignTeacher } = useGrupos();
  const { user } = useAuth();
  const [busqueda, setBusqueda] = useState("");

  // Modal states
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedGrupo, setSelectedGrupo] = useState<Grupo | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<Grupo | null>(null);
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [warningData, setWarningData] = useState<{
    docenteId: string;
    docenteNombre: string;
    existingGroups: ExistingGroup[];
    newGrupo: Grupo;
  } | null>(null);
  const [reassigningId, setReassigningId] = useState<string | null>(null);

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return grupos;
    return grupos.filter((g) =>
      [g.nombre, g.nivel, g.turno, g.docente?.nombre ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [grupos, busqueda]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(filtrados, 9);

  const handleAssignClick = (grupo: Grupo) => {
    setSelectedGrupo(grupo);
    setAssignModalOpen(true);
  };

  const handleAssignSuccess = async (_docenteId: string, _docenteNombre: string) => {
    void _docenteId;
    void _docenteNombre;
    await loadGrupos();
    setAssignModalOpen(false);
    setSelectedGrupo(null);
  };

  const handleAssignWarning = async (docenteId: string, docenteNombre: string, existingGroups: ExistingGroup[]) => {
    if (selectedGrupo) {
      setWarningData({
        docenteId,
        docenteNombre,
        existingGroups,
        newGrupo: selectedGrupo,
      });
      setAssignModalOpen(false);
      setWarningModalOpen(true);
    }
  };

  const handleWarningConfirm = async () => {
    if (!warningData) return;

    setReassigningId(warningData.docenteId);
    try {
      await reassignTeacher(warningData.newGrupo.id, warningData.docenteId);

      await loadGrupos();
      setWarningModalOpen(false);
      setWarningData(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al reasignar docente");
    } finally {
      setReassigningId(null);
    }
  };

  const handleFormSubmit = async (data: GrupoInput, id: string | null) => {
    if (id) {
      await updateGrupo(id, data);
      toast.success("Grupo actualizado");
    } else {
      await createGrupo(data);
      toast.success("Grupo creado");
    }
    setFormOpen(false);
    setEditingGrupo(null);
  };

  const handleDelete = async (grupo: Grupo) => {
    if (
      !(await confirmAction(
        `¿Eliminar el grupo "${grupo.nombre}"? Esta acción no se puede deshacer.`,
        "Eliminar grupo"
      ))
    ) {
      return;
    }
    try {
      await deleteGrupo(grupo.id);
      toast.success("Grupo eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar grupo");
    }
  };

  if (loading) {
    return (
      <main>
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Grupos</h1>
        <p className="mt-4 text-ink-faint">Cargando grupos...</p>
      </main>
    );
  }

  return (
    <main>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Grupos</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            {isAdmin
              ? "Crea grupos, asigna docentes y gestiona estudiantes"
              : "Grupos de estudiantes"}
          </p>
        </div>
        {isAdmin && (
          <Button
            onClick={() => {
              setEditingGrupo(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo grupo
          </Button>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm">
          <SearchInput
            value={busqueda}
            onChange={(v) => {
              setBusqueda(v);
              setPage(1);
            }}
            label="Buscar grupo"
            placeholder="Buscar por nombre, nivel, turno o docente..."
          />
        </div>
        <span className="text-xs font-medium text-ink-faint">
          {totalItems} grupo{totalItems === 1 ? "" : "s"}
        </span>
      </div>

      {grupos.length === 0 && (
        <div className="elc-card mt-6 p-6 text-center text-ink-faint">
          {isAdmin
            ? "Todavía no hay grupos. Crea el primero con el botón «Nuevo grupo»."
            : "No hay grupos disponibles"}
        </div>
      )}

      {grupos.length > 0 && filtrados.length === 0 && (
        <div className="elc-card mt-6 p-6 text-center text-ink-faint">
          Sin resultados para la búsqueda
        </div>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {pageItems.map((grupo) => (
          <div
            key={grupo.id}
            className="elc-card overflow-hidden transition-shadow hover:shadow-md"
          >
            {/* Header */}
            <div
              className={`px-4 py-3 text-white ${
                grupo.docente ? "bg-[#1E3A5F]" : "bg-amber-600"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    {grupo.docente ? (
                      <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <h2 className="truncate font-serif font-bold">{grupo.nombre}</h2>
                  </div>
                  <p className="truncate text-xs text-white/80">
                    {grupo.docente ? `Docente: ${grupo.docente.nombre}` : "Sin docente asignado"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold">
                      {nivelLabel[grupo.nivel] ?? grupo.nivel}
                    </span>
                    <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold">
                      {turnoLabel[grupo.turno] ?? grupo.turno}
                    </span>
                  </div>
                </div>

                {/* Assign button - visible only for admin */}
                {isAdmin && (
                  <button
                    onClick={() => handleAssignClick(grupo)}
                    className={`mt-1 whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                      grupo.docente
                        ? "bg-white/20 text-white hover:bg-white/30"
                        : "bg-surface-raised font-semibold text-amber-700 hover:bg-surface-muted"
                    }`}
                  >
                    {grupo.docente ? "Cambiar docente" : "Asignar docente"}
                  </button>
                )}
              </div>
            </div>

            {/* Body - Students list */}
            <div className="p-4">
              <p className="mb-2 text-xs font-semibold text-ink-subtle">
                {grupo.estudianteCount} estudiante
                {grupo.estudianteCount !== 1 ? "s" : ""}
              </p>

              {grupo.estudiantes.length > 0 ? (
                <ul className="space-y-1">
                  {grupo.estudiantes.map((e) => (
                    <li
                      key={e.id}
                      className="flex items-center justify-between rounded bg-surface-sunken px-3 py-1.5 text-sm"
                    >
                      <span>{e.nombre}</span>
                      <span className="font-mono text-xs text-ink-faint">
                        {e.numeroMatricula}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-faint">Sin estudiantes</p>
              )}

              {isAdmin && (
                <div className="mt-4 flex gap-2 border-t border-line-soft pt-3">
                  <button
                    onClick={() => {
                      setEditingGrupo(grupo);
                      setFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#1E3A5F] transition hover:bg-surface-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(grupo)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Eliminar
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {totalItems > pageSize && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface-raised">
          <Pagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} />
        </div>
      )}

      {/* Crear / editar grupo */}
      <GrupoFormModal
        open={formOpen}
        grupo={editingGrupo}
        onClose={() => {
          setFormOpen(false);
          setEditingGrupo(null);
        }}
        onSubmit={handleFormSubmit}
      />

      {/* Modals */}
      {selectedGrupo && (
        <AssignTeacherModal
          isOpen={assignModalOpen}
          grupoId={selectedGrupo.id}
          nombre={selectedGrupo.nombre}
          nivel={nivelLabel[selectedGrupo.nivel] ?? selectedGrupo.nivel}
          turno={turnoLabel[selectedGrupo.turno] ?? selectedGrupo.turno}
          onClose={() => {
            setAssignModalOpen(false);
            setSelectedGrupo(null);
          }}
          onSuccess={handleAssignSuccess}
          onWarning={handleAssignWarning}
        />
      )}

      {warningData && (
        <TeacherWarningModal
          isOpen={warningModalOpen}
          docenteNombre={warningData.docenteNombre}
          grupoActual={
            warningData.existingGroups[0]?.nombre ||
            `${warningData.existingGroups[0]?.nivel || ""} - ${
              turnoLabel[warningData.existingGroups[0]?.turno] || warningData.existingGroups[0]?.turno || ""
            }`
          }
          grupoNuevo={warningData.newGrupo.nombre}
          onCancel={() => {
            setWarningModalOpen(false);
            setWarningData(null);
            setSelectedGrupo(null);
            setAssignModalOpen(true);
          }}
          onConfirm={handleWarningConfirm}
          isLoading={reassigningId === warningData.docenteId}
        />
      )}
    </main>
  );
}
