import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface Estudiante {
  id: string;
  numeroMatricula: string;
  nombre: string;
  fechaNacimiento: string;
  genero: string;
  correoElectronico?: string;
  telefono?: string;
  direccion: string;
  nivel: string;
  turno: string;
  estado: string;
  tutorNombre: string;
  tutorParentesco: string;
  tutorCorreo?: string;
  tutorTelefono: string;
  tutorDireccion?: string;
}

export interface GrupoDisponible {
  id: string;
  nombre: string;
  nivel: string;
  turno: string;
  docente?: { id: string; nombre: string; email: string } | null;
  estudianteCount: number;
}

export function useEstudiantes() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [grupos, setGrupos] = useState<GrupoDisponible[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<{ estudiantes: Estudiante[] }>("/estudiantes"),
      api<{ grupos: GrupoDisponible[] }>("/grupos"),
    ])
      .then(([estudiantesData, gruposData]) => {
        if (!cancelled) {
          setEstudiantes(estudiantesData.estudiantes);
          setGrupos(gruposData.grupos);
        }
      })
      .catch(() => console.error("Error al cargar estudiantes"))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = useCallback(async (data: unknown, editingId: string | null) => {
    if (editingId) {
      const result = await api<{ estudiante: Estudiante }>(`/estudiantes/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      setEstudiantes((prev) => prev.map((s) => (s.id === editingId ? result.estudiante : s)));
      return result.estudiante;
    }
    const result = await api<{ estudiante: Estudiante }>("/estudiantes", {
      method: "POST",
      body: JSON.stringify(data),
    });
    setEstudiantes((prev) => [...prev, result.estudiante]);
    return result.estudiante;
  }, []);

  const remove = useCallback(async (id: string) => {
    await api(`/estudiantes/${id}`, { method: "DELETE" });
    setEstudiantes((prev) => prev.filter((s) => s.id !== id));
  }, []);

  return { estudiantes, grupos, loading, submit, remove };
}
