"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { confirmAction } from "@/lib/confirm";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Pagination } from "@/components/ui/Pagination";
import { usePagination } from "@/hooks/usePagination";
import {
  UsuarioFormModal,
  type EstudianteSinCuenta,
  type Usuario,
  type UsuarioFormData,
} from "@/components/usuarios/UsuarioFormModal";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super administrador",
  ADMIN: "Administrador",
  DOCENTE: "Docente",
  ESTUDIANTE: "Estudiante",
};

const ROLE_BADGE: Record<string, string> = {
  SUPER_ADMIN: "bg-purple-100 text-purple-800",
  ADMIN: "bg-[#1E3A5F]/10 text-[#1E3A5F]",
  DOCENTE: "bg-emerald-100 text-emerald-800",
  ESTUDIANTE: "bg-amber-100 text-amber-800",
};

export default function UsuariosPage() {
  const { user } = useAuth();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [estudiantes, setEstudiantes] = useState<EstudianteSinCuenta[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingUsuario, setEditingUsuario] = useState<Usuario | null>(null);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  const load = useCallback(async () => {
    try {
      const data = await api<{ usuarios: Usuario[] }>("/usuarios");
      setUsuarios(data.usuarios);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al cargar usuarios");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<{ usuarios: Usuario[] }>("/usuarios"),
      api<{ estudiantes: EstudianteSinCuenta[] }>("/estudiantes"),
    ])
      .then(([usuariosData, estudiantesData]) => {
        if (cancelled) return;
        setUsuarios(usuariosData.usuarios);
        setEstudiantes(estudiantesData.estudiantes);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof Error ? err.message : "Error al cargar usuarios");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return usuarios;
    return usuarios.filter((u) =>
      [u.nombre, u.email, ROLE_LABEL[u.role] ?? u.role].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [usuarios, busqueda]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(filtrados, 10);

  const handleSubmit = async (data: UsuarioFormData, id: string | null) => {
    if (id) {
      const payload: Record<string, unknown> = {
        nombre: data.nombre,
        role: data.role,
        activo: data.activo,
      };
      if (data.password) payload.password = data.password;
      if (data.estudianteId) payload.estudianteId = data.estudianteId;
      await api(`/usuarios/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast.success("Usuario actualizado");
    } else {
      await api("/usuarios", { method: "POST", body: JSON.stringify(data) });
      toast.success("Usuario creado");
    }
    await load();
    // Refresca la lista de estudiantes: una cuenta nueva ocupa un estudiante.
    api<{ estudiantes: EstudianteSinCuenta[] }>("/estudiantes")
      .then((d) => setEstudiantes(d.estudiantes))
      .catch(() => {});
    setFormOpen(false);
    setEditingUsuario(null);
  };

  const handleDelete = async (u: Usuario) => {
    if (
      !(await confirmAction(
        `¿Eliminar la cuenta de ${u.nombre} (${u.email})? Esta acción no se puede deshacer.`,
        "Eliminar usuario"
      ))
    ) {
      return;
    }
    try {
      await api(`/usuarios/${u.id}`, { method: "DELETE" });
      toast.success("Usuario eliminado");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar usuario");
    }
  };

  return (
    <main>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Usuarios</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            Cuentas de acceso para administradores, docentes y estudiantes
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingUsuario(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nuevo usuario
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
            label="Buscar usuario"
            placeholder="Buscar por nombre, correo o rol..."
          />
        </div>
        <span className="text-xs font-medium text-ink-faint">
          {totalItems} usuario{totalItems === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <p className="mt-6 text-sm text-ink-faint">Cargando usuarios...</p>
      ) : (
        <div className="elc-card mt-6 overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-sunken text-left">
              <tr>
                <th scope="col" className="p-3">Nombre</th>
                <th scope="col" className="p-3">Correo</th>
                <th scope="col" className="p-3">Rol</th>
                <th scope="col" className="p-3">Estado</th>
                <th scope="col" className="p-3">Vínculo</th>
                <th scope="col" className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((u) => {
                const esPropia = u.id === user?.id;
                const vinculo = u.estudiante
                  ? `${u.estudiante.nombre} (${u.estudiante.numeroMatricula})`
                  : u.docente
                    ? u.docente.nombre
                    : "—";
                return (
                  <tr key={u.id} className="border-t border-line">
                    <td className="p-3">
                      {u.nombre}
                      {esPropia && <span className="ml-1 text-xs text-ink-faint">(tú)</span>}
                    </td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${ROLE_BADGE[u.role] ?? "bg-surface-muted text-ink-mid"}`}>
                        {ROLE_LABEL[u.role] ?? u.role}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${u.activo ? "text-emerald-700" : "text-ink-subtle"}`}>
                        <span className={`h-2 w-2 rounded-full ${u.activo ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
                        {u.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="p-3 text-ink-muted">{vinculo}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setEditingUsuario(u);
                            setFormOpen(true);
                          }}
                          className="text-sm text-blue-700 underline"
                        >
                          Editar
                        </button>
                        {!esPropia && (
                          <button
                            onClick={() => handleDelete(u)}
                            className="inline-flex items-center gap-1 text-sm text-red-700 underline"
                            aria-label={`Eliminar usuario ${u.nombre}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-ink-faint">
                    {usuarios.length === 0 ? "No hay usuarios registrados" : "Sin resultados para la búsqueda"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
          <Pagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} />
        </div>
      )}

      <UsuarioFormModal
        open={formOpen}
        usuario={editingUsuario}
        estudiantes={estudiantes}
        isSuperAdmin={isSuperAdmin}
        esPropiaCuenta={!!editingUsuario && editingUsuario.id === user?.id}
        onClose={() => {
          setFormOpen(false);
          setEditingUsuario(null);
        }}
        onSubmit={handleSubmit}
      />
    </main>
  );
}
