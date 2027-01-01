"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface EstudianteLista {
  id: string;
  nombre: string;
  numeroMatricula: string;
  genero: string;
  fechaNacimiento: string;
  edad: number;
  telefono: string | null;
  correoElectronico: string | null;
  tutorNombre: string;
  tutorParentesco: string;
  tutorTelefono: string;
  tutorCorreo: string | null;
}

interface GrupoLista {
  id: string;
  nombre: string;
  nivel: string;
  turno: string;
  docente: string | null;
  estudiantes: EstudianteLista[];
}

interface Respuesta {
  grupos: GrupoLista[];
  resumen: { grupos: number; estudiantes: number };
}

interface FilaLista extends EstudianteLista {
  grupoId: string;
  grupoNombre: string;
  nivel: string;
  turno: string;
}

const NIVEL_LABEL: Record<string, string> = {
  BASICO: "Básico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

const TURNO_LABEL: Record<string, string> = {
  MATUTINO: "Matutino",
  VESPERTINO: "Vespertino",
  SABATINO: "Sabatino",
};

const GENERO_LABEL: Record<string, string> = {
  M: "Masculino",
  F: "Femenino",
};

const CSV_COLUMNS: CsvColumn<FilaLista>[] = [
  { header: "Grupo", value: (e) => e.grupoNombre },
  { header: "Nivel", value: (e) => NIVEL_LABEL[e.nivel] ?? e.nivel },
  { header: "Turno", value: (e) => TURNO_LABEL[e.turno] ?? e.turno },
  { header: "Estudiante", value: (e) => e.nombre },
  { header: "Matrícula", value: (e) => e.numeroMatricula },
  { header: "Género", value: (e) => GENERO_LABEL[e.genero] ?? e.genero },
  { header: "Edad", value: (e) => e.edad },
  { header: "Fecha de nacimiento", value: (e) => formatDate(e.fechaNacimiento) },
  { header: "Teléfono", value: (e) => e.telefono ?? "" },
  { header: "Correo", value: (e) => e.correoElectronico ?? "" },
  { header: "Tutor", value: (e) => e.tutorNombre },
  { header: "Parentesco", value: (e) => e.tutorParentesco },
  { header: "Teléfono tutor", value: (e) => e.tutorTelefono },
  { header: "Correo tutor", value: (e) => e.tutorCorreo ?? "" },
];

export default function ReporteListasDocentePage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [grupoId, setGrupoId] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/docente/listas")
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "No se pudo cargar el reporte");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const gruposFiltrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.grupos
      .filter((g) => !grupoId || g.id === grupoId)
      .map((g) => ({
        ...g,
        estudiantes: q
          ? g.estudiantes.filter((e) =>
              [e.nombre, e.numeroMatricula, e.tutorNombre, e.tutorTelefono].some((v) =>
                v.toLowerCase().includes(q)
              )
            )
          : g.estudiantes,
      }))
      .filter((g) => !q || g.estudiantes.length > 0);
  }, [data, busqueda, grupoId]);

  const filasCsv = useMemo<FilaLista[]>(
    () =>
      gruposFiltrados.flatMap((g) =>
        g.estudiantes.map((e) => ({
          ...e,
          grupoId: g.id,
          grupoNombre: g.nombre,
          nivel: g.nivel,
          turno: g.turno,
        }))
      ),
    [gruposFiltrados]
  );

  const totales = useMemo(
    () => ({
      grupos: gruposFiltrados.length,
      estudiantes: filasCsv.length,
    }),
    [gruposFiltrados, filasCsv]
  );

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-ink-subtle">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Listas de estudiantes</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error ?? "No se pudo cargar el reporte"}
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <div>
        <Link
          href="/docente/reportes"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-subtle transition hover:text-[#1E3A5F] print:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Reportes del docente
        </Link>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Listas de estudiantes</h1>
            <p className="mt-1 text-sm text-ink-subtle">
              Rol imprimible por grupo con matrícula, edad y contacto del tutor
            </p>
          </div>
          <ReportActions
            onExport={() =>
              downloadCsv(`listas-estudiantes-${fechaArchivo()}`, CSV_COLUMNS, filasCsv)
            }
            exportDisabled={filasCsv.length === 0}
          />
        </div>
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar estudiante"
            placeholder="Estudiante, matrícula o tutor..."
          />
        </div>
        <label className="block text-sm">
          Grupo
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line p-2 text-sm"
          >
            <option value="">Todos mis grupos</option>
            {data.grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Grupos</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.grupos}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Estudiantes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.estudiantes}</p>
        </div>
      </div>

      {gruposFiltrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-ink-faint">
          {data.grupos.length === 0
            ? "No tienes grupos activos asignados"
            : "Sin resultados para los filtros seleccionados"}
        </div>
      ) : (
        <div className="space-y-6">
          {gruposFiltrados.map((g) => (
            <section key={g.id} className="elc-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-sunken px-4 py-3">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#1E3A5F]">{g.nombre}</h2>
                  <p className="text-xs text-ink-subtle">
                    {NIVEL_LABEL[g.nivel] ?? g.nivel} · {TURNO_LABEL[g.turno] ?? g.turno}
                    {g.docente ? ` · Docente: ${g.docente}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-surface-raised px-2.5 py-1 text-xs font-semibold text-ink-muted">
                  {g.estudiantes.length} estudiante{g.estudiantes.length === 1 ? "" : "s"}
                </span>
              </div>
              {g.estudiantes.length === 0 ? (
                <p className="p-6 text-center text-sm text-ink-faint">
                  Sin estudiantes activos en este grupo
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-sunken text-left">
                      <tr>
                        <th scope="col" className="p-2">#</th>
                        <th scope="col" className="p-2">Estudiante</th>
                        <th scope="col" className="p-2">Matrícula</th>
                        <th scope="col" className="p-2">Edad</th>
                        <th scope="col" className="p-2">Teléfono</th>
                        <th scope="col" className="p-2">Tutor</th>
                        <th scope="col" className="p-2">Teléfono tutor</th>
                        <th scope="col" className="p-2">Correo tutor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.estudiantes.map((e, i) => (
                        <tr key={e.id} className="border-t border-line">
                          <td className="p-2 text-xs text-ink-faint">{i + 1}</td>
                          <td className="p-2 font-medium">
                            {e.nombre}
                            <span className="block text-xs text-ink-faint">
                              {GENERO_LABEL[e.genero] ?? e.genero} · {formatDate(e.fechaNacimiento)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap p-2 font-mono text-xs">
                            {e.numeroMatricula}
                          </td>
                          <td className="p-2">{e.edad}</td>
                          <td className="p-2 text-xs">{e.telefono ?? "—"}</td>
                          <td className="p-2">
                            {e.tutorNombre}
                            <span className="block text-xs text-ink-faint">{e.tutorParentesco}</span>
                          </td>
                          <td className="p-2 text-xs">{e.tutorTelefono}</td>
                          <td className="p-2 text-xs">{e.tutorCorreo ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
