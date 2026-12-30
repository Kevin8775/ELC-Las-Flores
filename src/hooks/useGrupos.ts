import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface Docente {
  id: string;
  nombre: string;
  email: string;
}

export interface GrupoEstudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
}

export interface Grupo {
  id: string;
  nombre: string;
  nivel: string;
  turno: string;
  docente: Docente | null;
  estudiantes: GrupoEstudiante[];
  estudianteCount: number;
}

export interface ExistingGroup {
  id: string;
  nombre?: string;
  nivel: string;
  turno: string;
}

export interface GrupoInput {
  nombre: string;
  nivel: string;
  turno: string;
}

export function useGrupos() {
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api<{ grupos: Grupo[] }>("/grupos")
      .then((data) => {
        if (!cancelled) setGrupos(data.grupos);
      })
      .catch((err) => console.error("Error loading grupos:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadGrupos = useCallback(async () => {
    try {
      const data = await api<{ grupos: Grupo[] }>("/grupos");
      setGrupos(data.grupos);
    } catch (err) {
      console.error("Error loading grupos:", err);
    }
  }, []);

  const createGrupo = useCallback(async (data: GrupoInput) => {
    await api("/grupos", {
      method: "POST",
      body: JSON.stringify(data),
    });
    await loadGrupos();
  }, [loadGrupos]);

  const updateGrupo = useCallback(async (id: string, data: Partial<GrupoInput>) => {
    await api(`/grupos/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    await loadGrupos();
  }, [loadGrupos]);

  const deleteGrupo = useCallback(async (id: string) => {
    await api(`/grupos/${id}`, { method: "DELETE" });
    await loadGrupos();
  }, [loadGrupos]);

  const reassignTeacher = useCallback(async (grupoId: string, docenteId: string) => {
    await api(`/grupos/${grupoId}/reassign-teacher`, {
      method: "POST",
      body: JSON.stringify({ docenteId }),
    });
    await loadGrupos();
  }, [loadGrupos]);

  return { grupos, loading, loadGrupos, createGrupo, updateGrupo, deleteGrupo, reassignTeacher };
}
