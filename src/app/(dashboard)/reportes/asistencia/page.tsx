"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface Estudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel: string;
  turno: string;
  estado: string;
  grupo: { nivel: string; turno: string } | null;
}

interface Docente {
  id: string;
  nombre: string;
  especialidad: string | null;
  estudiantes: Estudiante[];
}

type FilaDocenteCsv = Estudiante & { docente: string };

const CSV_COLUMNS: CsvColumn<FilaDocenteCsv>[] = [
  { header: "Docente", value: (e) => e.docente },
  { header: "Estudiante", value: (e) => e.nombre },
  { header: "Matrícula", value: (e) => e.numeroMatricula },
  { header: "Nivel", value: (e) => e.nivel },
  { header: "Turno", value: (e) => e.turno },
  { header: "Grupo", value: (e) => (e.grupo ? `${e.grupo.nivel} - ${e.grupo.turno}` : "") },
  { header: "Estado", value: (e) => e.estado },
];

export default function ReporteAsistenciaPage() {
  const [docentes, setDocentes] = useState<Docente[]>([]);
  const [docenteId, setDocenteId] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ docentes: Docente[] }>("/docentes")
      .then((data) => setDocentes(data.docentes))
      .catch(() => setError("No se pudieron cargar los docentes. Reintenta en unos segundos."))
      .finally(() => setLoading(false));
  }, []);

  const docente = docentes.find((d) => d.id === docenteId) ?? null;
  const estudiantesBase = useMemo(() => docente?.estudiantes ?? [], [docente]);
  const estudiantes = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return estudiantesBase;
    return estudiantesBase.filter((e) =>
      [e.nombre, e.numeroMatricula, e.nivel, e.turno, e.estado].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [estudiantesBase, busqueda]);

  const handleExport = () => {
    if (!docente) return;
    const rows: FilaDocenteCsv[] = estudiantes.map((e) => ({ ...e, docente: docente.nombre }));
    downloadCsv(`estudiantes-por-docente-${fechaArchivo()}`, CSV_COLUMNS, rows);
  };

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Lista de estudiantes por docente</h1>

      <div className="elc-card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        <label className="block text-sm">
          Docente <span className="text-red-500">*</span>
          <select
            value={docenteId}
            onChange={(e) => {
              setDocenteId(e.target.value);
              setBusqueda("");
            }}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Seleccionar docente</option>
            {docentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar estudiante"
            placeholder="Buscar por nombre o matrícula..."
            className="w-full"
          />
        </div>

        <div className="flex items-end">
          <ReportActions
            onExport={handleExport}
            exportDisabled={!docente || estudiantes.length === 0}
            printDisabled={!docente || estudiantes.length === 0}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error}
        </div>
      )}

      {!docente ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Selecciona un docente para ver la lista de sus estudiantes
        </div>
      ) : estudiantes.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Este docente aún no tiene estudiantes asignados
        </div>
      ) : (
        <div className="elc-card p-6">
          <header className="mb-4 border-b border-slate-200 pb-3">
            <h2 className="font-serif text-xl font-bold text-[#1E3A5F]">{docente.nombre}</h2>
            {docente.especialidad && <p className="text-sm text-slate-500">{docente.especialidad}</p>}
            <p className="text-sm text-slate-500">
              {estudiantes.length} estudiante{estudiantes.length === 1 ? "" : "s"} asignado
              {estudiantes.length === 1 ? "" : "s"}
            </p>
          </header>

          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2 text-[#1E3A5F]">#</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Nombre</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Matrícula</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Nivel</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Turno</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Grupo</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Estado</th>
              </tr>
            </thead>
            <tbody>
              {estudiantes.map((e, i) => (
                <tr key={e.id} className="border-t border-slate-200">
                  <td className="p-2 text-slate-400">{i + 1}</td>
                  <td className="p-2 font-medium">{e.nombre}</td>
                  <td className="p-2 whitespace-nowrap">{e.numeroMatricula}</td>
                  <td className="p-2">{e.nivel}</td>
                  <td className="p-2">{e.turno}</td>
                  <td className="p-2">
                    {e.grupo ? `${e.grupo.nivel} - ${e.grupo.turno}` : "—"}
                  </td>
                  <td className="p-2">{e.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
