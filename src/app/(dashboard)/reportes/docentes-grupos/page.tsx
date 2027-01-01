"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Users2 } from "lucide-react";
import { api } from "@/lib/api";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface GrupoDocente {
  id: string;
  nombre: string;
  nivel: string;
  turno: string;
  estudianteCount: number;
  estudiantes: Array<{ id: string; nombre: string; numeroMatricula: string }>;
}

interface DocenteReporte {
  id: string;
  nombre: string;
  correoElectronico: string;
  telefono: string | null;
  especialidad: string | null;
  estado: string;
  grupos: GrupoDocente[];
  totalGrupos: number;
  totalEstudiantes: number;
}

interface Respuesta {
  docentes: DocenteReporte[];
  resumen: { docentes: number; grupos: number; estudiantes: number };
}

const NIVEL_LABEL: Record<string, string> = {
  BASICO: "Básico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

const TURNO_LABEL: Record<string, string> = {
  MATUTINO: "Mañana",
  VESPERTINO: "Tarde",
  SABATINO: "Sabatino",
};

type FilaCsv = {
  docente: string;
  correo: string;
  especialidad: string;
  estado: string;
  grupo: string;
  nivel: string;
  turno: string;
  estudiantes: number;
};

const CSV_COLUMNS: CsvColumn<FilaCsv>[] = [
  { header: "Docente", value: (r) => r.docente },
  { header: "Correo", value: (r) => r.correo },
  { header: "Especialidad", value: (r) => r.especialidad },
  { header: "Estado", value: (r) => r.estado },
  { header: "Grupo", value: (r) => r.grupo },
  { header: "Nivel", value: (r) => r.nivel },
  { header: "Turno", value: (r) => r.turno },
  { header: "Estudiantes", value: (r) => r.estudiantes },
];

export default function ReporteDocentesGruposPage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [nivel, setNivel] = useState("");
  const [turno, setTurno] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/docentes-grupos")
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

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.docentes
      .map((d) => {
        const grupos = d.grupos.filter(
          (g) => (!nivel || g.nivel === nivel) && (!turno || g.turno === turno)
        );
        return { ...d, grupos, totalGrupos: grupos.length, totalEstudiantes: grupos.reduce((a, g) => a + g.estudianteCount, 0) };
      })
      .filter((d) => {
        if ((nivel || turno) && d.grupos.length === 0) return false;
        if (!q) return true;
        return [d.nombre, d.correoElectronico, d.especialidad ?? "", ...d.grupos.map((g) => g.nombre)].some((v) =>
          v.toLowerCase().includes(q)
        );
      });
  }, [data, busqueda, nivel, turno]);

  const totales = useMemo(
    () => ({
      docentes: filtrados.length,
      grupos: filtrados.reduce((a, d) => a + d.totalGrupos, 0),
      estudiantes: filtrados.reduce((a, d) => a + d.totalEstudiantes, 0),
    }),
    [filtrados]
  );

  const handleExport = () => {
    const rows: FilaCsv[] = filtrados.flatMap((d) =>
      d.grupos.length > 0
        ? d.grupos.map((g) => ({
            docente: d.nombre,
            correo: d.correoElectronico,
            especialidad: d.especialidad ?? "",
            estado: d.estado,
            grupo: g.nombre,
            nivel: NIVEL_LABEL[g.nivel] ?? g.nivel,
            turno: TURNO_LABEL[g.turno] ?? g.turno,
            estudiantes: g.estudianteCount,
          }))
        : [
            {
              docente: d.nombre,
              correo: d.correoElectronico,
              especialidad: d.especialidad ?? "",
              estado: d.estado,
              grupo: "Sin grupos",
              nivel: "",
              turno: "",
              estudiantes: 0,
            },
          ]
    );
    downloadCsv(`docentes-grupos-${fechaArchivo()}`, CSV_COLUMNS, rows);
  };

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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Docentes y sus grupos</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error ?? "No se pudo cargar el reporte"}
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Docentes y sus grupos</h1>
          <p className="mt-1 text-sm text-ink-subtle">Grupos activos asignados a cada docente y cantidad de estudiantes</p>
        </div>
        <ReportActions onExport={handleExport} exportDisabled={filtrados.length === 0} />
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-2">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar docente o grupo"
            placeholder="Buscar por docente, correo o grupo..."
          />
        </div>
        <label className="block text-sm">
          Nivel
          <select
            value={nivel}
            onChange={(e) => setNivel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line p-2 text-sm"
          >
            <option value="">Todos los niveles</option>
            <option value="BASICO">Básico</option>
            <option value="INTERMEDIO">Intermedio</option>
            <option value="AVANZADO">Avanzado</option>
          </select>
        </label>
        <label className="block text-sm">
          Turno
          <select
            value={turno}
            onChange={(e) => setTurno(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line p-2 text-sm"
          >
            <option value="">Todos los turnos</option>
            <option value="MATUTINO">Mañana</option>
            <option value="VESPERTINO">Tarde</option>
            <option value="SABATINO">Sabatino</option>
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Docentes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.docentes}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Grupos</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.grupos}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Estudiantes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.estudiantes}</p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-ink-faint">
          Sin resultados para los filtros seleccionados
        </div>
      ) : (
        <div className="space-y-4">
          {filtrados.map((d) => (
            <article key={d.id} className="elc-card overflow-hidden print:break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-sunken px-5 py-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1E3A5F]">{d.nombre}</h2>
                  <p className="text-xs text-ink-subtle">
                    {d.correoElectronico}
                    {d.especialidad ? ` · ${d.especialidad}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      d.estado === "ACTIVO" ? "bg-emerald-100 text-emerald-800" : "bg-surface-strong text-ink-muted"
                    }`}
                  >
                    {d.estado}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F]/10 px-2 py-0.5 font-semibold text-[#1E3A5F]">
                    <Users2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {d.totalEstudiantes} estudiante{d.totalEstudiantes !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
              <div className="p-5">
                {d.grupos.length === 0 ? (
                  <p className="text-sm text-ink-faint">Sin grupos asignados</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-surface-sunken text-left">
                        <tr>
                          <th scope="col" className="p-2">Grupo</th>
                          <th scope="col" className="p-2">Nivel</th>
                          <th scope="col" className="p-2">Turno</th>
                          <th scope="col" className="p-2 text-right">Estudiantes</th>
                          <th scope="col" className="p-2">Listado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.grupos.map((g) => (
                          <tr key={g.id} className="border-t border-line">
                            <td className="p-2 font-medium">{g.nombre}</td>
                            <td className="p-2">{NIVEL_LABEL[g.nivel] ?? g.nivel}</td>
                            <td className="p-2">{TURNO_LABEL[g.turno] ?? g.turno}</td>
                            <td className="p-2 text-right">{g.estudianteCount}</td>
                            <td className="p-2 text-xs text-ink-subtle">
                              {g.estudiantes.length > 0
                                ? g.estudiantes.map((e) => e.nombre).join(", ")
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
