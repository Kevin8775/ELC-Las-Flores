"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface NotaHistorial {
  id: string;
  periodo: string;
  tipoPeriodo: string;
  unidad: string;
  descripcion: string;
  calificacion: number;
  escalaLetras: string;
  observaciones: string | null;
  fechaRegistro: string;
  docente: string;
}

interface EstudianteHistorial {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel: string;
  turno: string;
  estado: string;
  grupo: { id: string; nombre: string } | null;
  notas: NotaHistorial[];
  promedio: number | null;
  asistencia: { total: number; presentes: number; porcentaje: number | null };
}

interface Respuesta {
  estudiantes: EstudianteHistorial[];
  resumen: { estudiantes: number; conNotas: number; promedioGeneral: number | null };
}

type FilaCsv = {
  estudiante: string;
  matricula: string;
  nivel: string;
  turno: string;
  grupo: string;
  periodo: string;
  tipoPeriodo: string;
  unidad: string;
  descripcion: string;
  calificacion: string;
  escala: string;
  docente: string;
  fecha: string;
  observaciones: string;
};

const CSV_COLUMNS: CsvColumn<FilaCsv>[] = [
  { header: "Estudiante", value: (r) => r.estudiante },
  { header: "Matrícula", value: (r) => r.matricula },
  { header: "Nivel", value: (r) => r.nivel },
  { header: "Turno", value: (r) => r.turno },
  { header: "Grupo", value: (r) => r.grupo },
  { header: "Periodo", value: (r) => r.periodo },
  { header: "Tipo periodo", value: (r) => r.tipoPeriodo },
  { header: "Unidad", value: (r) => r.unidad },
  { header: "Descripción", value: (r) => r.descripcion },
  { header: "Calificación", value: (r) => r.calificacion },
  { header: "Escala", value: (r) => r.escala },
  { header: "Docente", value: (r) => r.docente },
  { header: "Fecha", value: (r) => r.fecha },
  { header: "Observaciones", value: (r) => r.observaciones },
];

export default function ReporteHistorialAcademicoPage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [nivel, setNivel] = useState("");
  const [turno, setTurno] = useState("");
  const [periodo, setPeriodo] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/historial-academico")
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

  const periodos = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const e of data.estudiantes) {
      for (const n of e.notas) set.add(n.periodo);
    }
    return Array.from(set).sort();
  }, [data]);

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.estudiantes
      .filter((e) => (!nivel || e.nivel === nivel) && (!turno || e.turno === turno))
      .map((e) => {
        const notas = periodo ? e.notas.filter((n) => n.periodo === periodo) : e.notas;
        const promedio =
          notas.length > 0
            ? Math.round((notas.reduce((a, n) => a + n.calificacion, 0) / notas.length) * 100) / 100
            : null;
        return { ...e, notas, promedio };
      })
      .filter((e) => {
        if (periodo && e.notas.length === 0) return false;
        if (!q) return true;
        return [e.nombre, e.numeroMatricula, e.grupo?.nombre ?? ""].some((v) =>
          v.toLowerCase().includes(q)
        );
      });
  }, [data, busqueda, nivel, turno, periodo]);

  const totales = useMemo(() => {
    const conNotas = filtrados.filter((e) => e.notas.length > 0);
    return {
      estudiantes: filtrados.length,
      conNotas: conNotas.length,
      promedioGeneral:
        conNotas.length > 0
          ? Math.round(
              (conNotas.reduce((a, e) => a + (e.promedio ?? 0), 0) / conNotas.length) * 100
            ) / 100
          : null,
    };
  }, [filtrados]);

  const handleExport = () => {
    const rows: FilaCsv[] = filtrados.flatMap((e) =>
      e.notas.length > 0
        ? e.notas.map((n) => ({
            estudiante: e.nombre,
            matricula: e.numeroMatricula,
            nivel: e.nivel,
            turno: e.turno,
            grupo: e.grupo?.nombre ?? "",
            periodo: n.periodo,
            tipoPeriodo: n.tipoPeriodo,
            unidad: n.unidad,
            descripcion: n.descripcion,
            calificacion: String(n.calificacion),
            escala: n.escalaLetras,
            docente: n.docente,
            fecha: formatDate(n.fechaRegistro),
            observaciones: n.observaciones ?? "",
          }))
        : [
            {
              estudiante: e.nombre,
              matricula: e.numeroMatricula,
              nivel: e.nivel,
              turno: e.turno,
              grupo: e.grupo?.nombre ?? "",
              periodo: "",
              tipoPeriodo: "",
              unidad: "",
              descripcion: "Sin calificaciones",
              calificacion: "",
              escala: "",
              docente: "",
              fecha: "",
              observaciones: "",
            },
          ]
    );
    downloadCsv(`historial-academico-${fechaArchivo()}`, CSV_COLUMNS, rows);
  };

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Historial académico</h1>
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
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Historial académico</h1>
          <p className="mt-1 text-sm text-slate-500">Calificaciones y asistencia por estudiante con promedio</p>
        </div>
        <ReportActions onExport={handleExport} exportDisabled={filtrados.length === 0} />
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar estudiante"
            placeholder="Buscar por nombre, matrícula o grupo..."
          />
        </div>
        <label className="block text-sm">
          Nivel
          <select
            value={nivel}
            onChange={(e) => setNivel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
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
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los turnos</option>
            <option value="MATUTINO">Mañana</option>
            <option value="VESPERTINO">Tarde</option>
            <option value="SABATINO">Sabatino</option>
          </select>
        </label>
        <label className="block text-sm">
          Periodo
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los periodos</option>
            {periodos.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Estudiantes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.estudiantes}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Con calificaciones</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.conNotas}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Promedio general</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">
            {totales.promedioGeneral !== null ? totales.promedioGeneral.toFixed(2) : "—"}
          </p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Sin resultados para los filtros seleccionados
        </div>
      ) : (
        <div className="space-y-4">
          {filtrados.map((e) => (
            <article key={e.id} className="elc-card overflow-hidden print:break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-[#1E3A5F]">{e.nombre}</h2>
                  <p className="text-xs text-slate-500">
                    {e.numeroMatricula} · {e.nivel} · {e.turno}
                    {e.grupo ? ` · ${e.grupo.nombre}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-[#1E3A5F]/10 px-2 py-0.5 font-semibold text-[#1E3A5F]">
                    Promedio: {e.promedio !== null ? e.promedio.toFixed(2) : "—"}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                    Asistencia: {e.asistencia.porcentaje !== null ? `${e.asistencia.porcentaje}%` : "—"}
                  </span>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-600">
                    {e.notas.length} nota{e.notas.length !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
              <div className="p-5">
                {e.notas.length === 0 ? (
                  <p className="text-sm text-slate-400">Sin calificaciones registradas para los filtros seleccionados.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left">
                        <tr>
                          <th scope="col" className="p-2">Fecha</th>
                          <th scope="col" className="p-2">Periodo</th>
                          <th scope="col" className="p-2">Unidad</th>
                          <th scope="col" className="p-2">Descripción</th>
                          <th scope="col" className="p-2">Docente</th>
                          <th scope="col" className="p-2 text-right">Nota</th>
                          <th scope="col" className="p-2">Escala</th>
                          <th scope="col" className="p-2">Observaciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {e.notas.map((n) => (
                          <tr key={n.id} className="border-t border-slate-200">
                            <td className="whitespace-nowrap p-2">{formatDate(n.fechaRegistro)}</td>
                            <td className="whitespace-nowrap p-2">
                              {n.periodo}
                              <span className="block text-xs text-slate-400">{n.tipoPeriodo}</span>
                            </td>
                            <td className="p-2">{n.unidad}</td>
                            <td className="p-2">{n.descripcion}</td>
                            <td className="whitespace-nowrap p-2">{n.docente}</td>
                            <td className="p-2 text-right font-semibold">{n.calificacion.toFixed(2)}</td>
                            <td className="p-2">{n.escalaLetras}</td>
                            <td className="p-2 text-slate-500">{n.observaciones ?? "—"}</td>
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
