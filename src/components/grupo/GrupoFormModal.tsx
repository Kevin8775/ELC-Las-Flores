"use client";

import { useCallback, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { Grupo, GrupoInput } from "@/hooks/useGrupos";

const NIVELES = [
  { value: "BASICO", label: "Basico" },
  { value: "INTERMEDIO", label: "Intermedio" },
  { value: "AVANZADO", label: "Avanzado" },
];

const TURNOS = [
  { value: "MATUTINO", label: "Mañana" },
  { value: "VESPERTINO", label: "Tarde" },
  { value: "SABATINO", label: "Sabatino" },
];

interface GrupoFormModalProps {
  open: boolean;
  /** Si viene un grupo se edita; si es null se crea uno nuevo. */
  grupo: Grupo | null;
  onClose: () => void;
  onSubmit: (data: GrupoInput, id: string | null) => Promise<void>;
}

export function GrupoFormModal({ open, grupo, onClose, onSubmit }: GrupoFormModalProps) {
  const editing = !!grupo;
  const [nombre, setNombre] = useState("");
  const [nivel, setNivel] = useState("BASICO");
  const [turno, setTurno] = useState("MATUTINO");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Al abrir (o cambiar de grupo) se cargan los valores del formulario.
  // Se ajusta en el mismo ciclo con un estado derivado de la key: la regla
  // set-state-in-effect prohíbe setState síncrono dentro del effect.
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevGrupoId, setPrevGrupoId] = useState(grupo?.id ?? null);
  if (open !== prevOpen || (grupo?.id ?? null) !== prevGrupoId) {
    setPrevOpen(open);
    setPrevGrupoId(grupo?.id ?? null);
    if (open) {
      setNombre(grupo?.nombre ?? "");
      setNivel(grupo?.nivel ?? "BASICO");
      setTurno(grupo?.turno ?? "MATUTINO");
      setError("");
      setSaving(false);
    }
  }

  // onClose estable: si cambia en cada render, el efecto del Modal se
  // re-ejecuta al teclear y roba el foco del input.
  const handleClose = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ingresa un nombre para el grupo");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit({ nombre: limpio, nivel, turno }, grupo?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar el grupo");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <Modal open={open} onClose={handleClose} title={editing ? "Editar grupo" : "Nuevo grupo"} className="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm">
          <span className="flex items-center gap-1">
            Nombre del grupo <span className="text-red-500">*</span>
          </span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Basico A, Basico Tarde 2"
            maxLength={80}
            required
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="flex items-center gap-1">
              Nivel <span className="text-red-500">*</span>
            </span>
            <select
              value={nivel}
              onChange={(e) => setNivel(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
            >
              {NIVELES.map((n) => (
                <option key={n.value} value={n.value}>{n.label}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="flex items-center gap-1">
              Turno <span className="text-red-500">*</span>
            </span>
            <select
              value={turno}
              onChange={(e) => setTurno(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
            >
              {TURNOS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button type="button" variant="ghost" className="flex-1 border border-slate-200" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            {editing ? "Guardar cambios" : "Crear grupo"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
