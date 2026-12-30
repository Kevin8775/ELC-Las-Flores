"use client";

import { Modal } from "@/components/ui/Modal";

interface TeacherWarningModalProps {
  isOpen: boolean;
  docenteNombre: string;
  /** Nombre del grupo que el docente tiene asignado en este turno. */
  grupoActual: string;
  /** Nombre del grupo nuevo que se le quiere asignar. */
  grupoNuevo: string;
  onCancel: () => void;
  onConfirm: () => void;
  isLoading?: boolean;
}

export function TeacherWarningModal({
  isOpen,
  docenteNombre,
  grupoActual,
  grupoNuevo,
  onCancel,
  onConfirm,
  isLoading,
}: TeacherWarningModalProps) {
  if (!isOpen) return null;

  return (
    <Modal open={isOpen} onClose={onCancel} title="Advertencia" className="max-w-md">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-100">
          <span className="text-xl" aria-hidden="true">!</span>
        </div>
      </div>

      <div className="mb-6 space-y-3">
          <p className="text-sm text-gray-700">
            El docente <span className="font-semibold">{docenteNombre}</span> ya tiene asignado el grupo:
          </p>
          <div className="rounded-lg bg-blue-50 p-3">
            <p className="font-semibold text-blue-900">
              {grupoActual}
            </p>
          </div>
          <p className="text-sm text-gray-700">
            Si continúas, el docente será desasignado de ese grupo y asignado al grupo:
          </p>
          <div className="rounded-lg bg-purple-50 p-3">
            <p className="font-semibold text-purple-900">
              {grupoNuevo}
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className="flex-1 rounded bg-yellow-600 px-4 py-2 text-sm font-medium text-white hover:bg-yellow-700 disabled:opacity-50"
          >
            {isLoading ? "Reasignando..." : "Continuar Reasignar"}
          </button>
        </div>
    </Modal>
  );
}
