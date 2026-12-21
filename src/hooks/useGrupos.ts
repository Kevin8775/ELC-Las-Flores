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
  nivel: string;
  turno: string;
  docente: Docente | null;
  estudiantes: GrupoEstudiante[];
  estudianteCount: number;
}

export interface ExistingGroup {
  id: string;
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

  const reassignTeacher = useCallback(async (grupoId: string, docenteId: string) => {
    await api(`/grupos/${grupoId}/reassign-teacher`, {
      method: "POST",
      body: JSON.stringify({ docenteId }),
    });
    await loadGrupos();
  }, [loadGrupos]);

  return { grupos, loading, loadGrupos, reassignTeacher };
}
