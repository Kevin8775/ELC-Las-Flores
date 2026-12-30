"use client";

import { useCallback, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

export type Usuario = {
  id: string;
  nombre: string;
  email: string;
  role: string;
  activo: boolean;
  createdAt: string;
  docente: { id: string; nombre: string } | null;
  estudiante: { id: string; nombre: string; numeroMatricula: string } | null;
  admin: { id: string } | null;
};

export type EstudianteSinCuenta = {
  id: string;
  nombre: string;
  numeroMatricula: string;
  userId?: string | null;
};

export type UsuarioFormData = {
  nombre: string;
  email: string;
  password: string;
  role: string;
  activo?: boolean;
  estudianteId?: string;
};

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super administrador",
  ADMIN: "Administrador",
  DOCENTE: "Docente",
  ESTUDIANTE: "Estudiante",
};

interface UsuarioFormModalProps {
  open: boolean;
  /** Si viene un usuario se edita; si es null se crea uno nuevo. */
  usuario: Usuario | null;
  estudiantes: EstudianteSinCuenta[];
  isSuperAdmin: boolean;
  esPropiaCuenta: boolean;
  onClose: () => void;
  onSubmit: (data: UsuarioFormData, id: string | null) => Promise<void>;
}

export function UsuarioFormModal({
  open,
  usuario,
  estudiantes,
  isSuperAdmin,
  esPropiaCuenta,
  onClose,
  onSubmit,
}: UsuarioFormModalProps) {
  const editing = !!usuario;
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("ESTUDIANTE");
  const [activo, setActivo] = useState(true);
  const [estudianteId, setEstudianteId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevId, setPrevId] = useState(usuario?.id ?? null);
  if (open !== prevOpen || (usuario?.id ?? null) !== prevId) {
    setPrevOpen(open);
    setPrevId(usuario?.id ?? null);
    if (open) {
      setNombre(usuario?.nombre ?? "");
      setEmail(usuario?.email ?? "");
      setPassword("");
      setRole(usuario?.role ?? "ESTUDIANTE");
      setActivo(usuario?.activo ?? true);
      setEstudianteId("");
      setError("");
      setSaving(false);
    }
  }

  // onClose estable: el Modal re-ejecuta su efecto si onClose cambia de
  // identidad en cada render (robaría el foco del input al teclear).
  const handleClose = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  const rolesDisponibles = ["DOCENTE", "ESTUDIANTE", ...(isSuperAdmin ? ["ADMIN"] : [])];
  if (isSuperAdmin && !rolesDisponibles.includes("SUPER_ADMIN")) {
    rolesDisponibles.unshift("SUPER_ADMIN");
  }
  if (usuario && !rolesDisponibles.includes(usuario.role)) {
    rolesDisponibles.unshift(usuario.role);
  }

  const requiereEstudiante = role === "ESTUDIANTE" && !usuario?.estudiante;
  const estudiantesDisponibles = estudiantes.filter(
    (e) => !e.userId || e.id === usuario?.estudiante?.id
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      setError("Ingresa el nombre");
      return;
    }
    if (!editing) {
      if (!email.trim()) {
        setError("Ingresa el correo");
        return;
      }
      if (password.length < 8) {
        setError("La contraseña debe tener al menos 8 caracteres");
        return;
      }
    } else if (password && password.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres");
      return;
    }
    if (requiereEstudiante && !estudianteId) {
      setError("Selecciona el estudiante al que pertenece la cuenta");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSubmit(
        {
          nombre: nombre.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          ...(editing ? { activo } : {}),
          ...(requiereEstudiante ? { estudianteId } : {}),
        },
        usuario?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar usuario");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editing ? "Editar usuario" : "Nuevo usuario"}
      className="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm">
          <span className="flex items-center gap-1">
            Nombre <span className="text-red-500">*</span>
          </span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={120}
            required
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
          />
        </label>

        <label className="block text-sm">
          <span className="flex items-center gap-1">
            Correo <span className="text-red-500">*</span>
          </span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={editing}
            required={!editing}
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </label>

        <label className="block text-sm">
          <span className="flex items-center gap-1">
            {editing ? "Nueva contraseña (opcional)" : "Contraseña"}
            {!editing && <span className="text-red-500">*</span>}
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required={!editing}
            autoComplete="new-password"
            placeholder={editing ? "Dejar vacío para no cambiarla" : "Mínimo 8 caracteres"}
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="flex items-center gap-1">
              Rol <span className="text-red-500">*</span>
            </span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={editing && esPropiaCuenta}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10 disabled:bg-slate-50 disabled:text-slate-500"
            >
              {rolesDisponibles.map((r) => (
                <option key={r} value={r}>{ROLE_LABEL[r] ?? r}</option>
              ))}
            </select>
            {editing && esPropiaCuenta && (
              <span className="mt-1 block text-xs text-slate-500">
                No puedes cambiar tu propio rol.
              </span>
            )}
          </label>

          {editing && (
            <label className="flex items-end gap-2 pb-3 text-sm">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                disabled={esPropiaCuenta}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span className={esPropiaCuenta ? "text-slate-400" : ""}>
                Cuenta activa
              </span>
            </label>
          )}
        </div>

        {requiereEstudiante && (
          <label className="block text-sm">
            <span className="flex items-center gap-1">
              Estudiante vinculado <span className="text-red-500">*</span>
            </span>
            <select
              value={estudianteId}
              onChange={(e) => setEstudianteId(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
            >
              <option value="">Seleccionar estudiante</option>
              {estudiantesDisponibles.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre} — {e.numeroMatricula}
                </option>
              ))}
            </select>
            {estudiantesDisponibles.length === 0 && (
              <span className="mt-1 block text-xs text-slate-500">
                Todos los estudiantes ya tienen cuenta. Crea primero el estudiante en /estudiantes.
              </span>
            )}
          </label>
        )}

        {editing && usuario?.role === "ESTUDIANTE" && usuario.estudiante && (
          <p className="text-xs text-slate-500">
            Vinculado a: <span className="font-medium text-slate-700">{usuario.estudiante.nombre}</span>{" "}
            ({usuario.estudiante.numeroMatricula})
          </p>
        )}
        {editing && usuario?.role === "DOCENTE" && usuario.docente && (
          <p className="text-xs text-slate-500">
            Perfil docente: <span className="font-medium text-slate-700">{usuario.docente.nombre}</span>
          </p>
        )}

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
            {editing ? "Guardar cambios" : "Crear usuario"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
