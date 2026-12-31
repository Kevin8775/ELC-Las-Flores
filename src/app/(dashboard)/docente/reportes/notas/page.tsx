"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface NotaDocente {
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
  estudiante: {
    id: string;
    nombre: string;
    numeroMatricula: string;
    nivel: string;
    turno: string;
    grupo: { id: string; nombre: string } | null;
  };
}

interface Respuesta {
  notas: NotaDocente[];
  resumen: {
    cantidad: number;
    estudiantes: number;
    promedio: number | null;
    porEscala: Record<string, number>;
  };
}

const TIPO_PERIODO_LABEL: Record<string, string> = {
  MENSUAL: "Mensual",
  TRIMESTRAL: "Trimestral",
  SEMESTRAL: "Semestral",
  ANUAL: "Anual",
};

const ESCALA_BADGE: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800",
  B: "bg-sky-100 text-sky-800",
  C: "bg-amber-100 text-amber-800",
  D: "bg-orange-100 text-orange-800",
  F: "bg-red-100 text-red-800",
};

const CSV_COLUMNS: CsvColumn<NotaDocente>[] = [
  { header: "Estudiante", value: (n) => n.estudiante.nombre },
  { header: "Matrícula", value: (n) => n.estudiante.numeroMatricula },
  { header: "Nivel", value: (n) => n.estudiante.nivel },
  { header: "Turno", value: (n) => n.estudiante.turno },
  { header: "Grupo", value: (n) => n.estudiante.grupo?.nombre ?? "" },
  { header: "Periodo", value: (n) => n.periodo },
  { header: "Tipo de periodo", value: (n) => TIPO_PERIODO_LABEL[n.tipoPeriodo] ?? n.tipoPeriodo },
  { header: "Unidad", value: (n) => n.unidad },
  { header: "Descripción", value: (n) => n.descripcion },
  { header: "Calificación", value: (n) => n.calificacion },
  { header: "Escala", value: (n) => n.escalaLetras },
  { header: "Observaciones", value: (n) => n.observaciones ?? "" },
  { header: "Fecha de registro", value: (n) => formatDate(n.fechaRegistro) },
];

export default function ReporteNotasDocentePage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [grupoId, setGrupoId] = useState("");
  const [tipoPeriodo, setTipoPeriodo] = useState("");
  const [escala, setEscala] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/docente/notas")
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

  const grupos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const n of data?.notas ?? []) {
      if (n.estudiante.grupo) mapa.set(n.estudiante.grupo.id, n.estudiante.grupo.nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre }));
  }, [data]);

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.notas.filter((n) => {
      if (grupoId && n.estudiante.grupo?.id !== grupoId) return false;
      if (tipoPeriodo && n.tipoPeriodo !== tipoPeriodo) return false;
      if (escala && n.escalaLetras !== escala) return false;
      if (!q) return true;
      return [
        n.estudiante.nombre,
        n.estudiante.numeroMatricula,
        n.periodo,
        n.unidad,
        n.descripcion,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [data, busqueda, grupoId, tipoPeriodo, escala]);

  const totales = useMemo(
    () => ({
      cantidad: filtrados.length,
      estudiantes: new Set(filtrados.map((n) => n.estudiante.id)).size,
      promedio:
        filtrados.length > 0
          ? Math.round((filtrados.reduce((acc, n) => acc + n.calificacion, 0) / filtrados.length) * 100) / 100
          : null,
      aprobadas: filtrados.filter((n) => n.calificacion >= 60).length,
    }),
    [filtrados]
  );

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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Notas por grupo</h1>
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
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-[#1E3A5F] print:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Reportes del docente
        </Link>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Notas por grupo</h1>
            <p className="mt-1 text-sm text-slate-500">
              Calificaciones que has capturado para tus estudiantes
            </p>
          </div>
          <ReportActions
            onExport={() => downloadCsv(`notas-docente-${fechaArchivo()}`, CSV_COLUMNS, filtrados)}
            exportDisabled={filtrados.length === 0}
          />
        </div>
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar nota"
            placeholder="Estudiante, matrícula, periodo o unidad..."
          />
        </div>
        <label className="block text-sm">
          Grupo
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos mis grupos</option>
            {grupos.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Tipo de periodo
          <select
            value={tipoPeriodo}
            onChange={(e) => setTipoPeriodo(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos</option>
            <option value="MENSUAL">Mensual</option>
            <option value="TRIMESTRAL">Trimestral</option>
            <option value="SEMESTRAL">Semestral</option>
            <option value="ANUAL">Anual</option>
          </select>
        </label>
        <label className="block text-sm">
          Escala
          <select
            value={escala}
            onChange={(e) => setEscala(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todas</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
            <option value="F">F</option>
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Notas</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.cantidad}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Estudiantes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.estudiantes}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Promedio</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">
            {totales.promedio !== null ? totales.promedio.toFixed(2) : "—"}
          </p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Aprobadas (≥ 60)</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{totales.aprobadas}</p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          {data.notas.length === 0
            ? "Todavía no has capturado notas"
            : "Sin resultados para los filtros seleccionados"}
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2">Grupo</th>
                <th scope="col" className="p-2">Periodo</th>
                <th scope="col" className="p-2">Unidad / Descripción</th>
                <th scope="col" className="p-2 text-right">Nota</th>
                <th scope="col" className="p-2">Escala</th>
                <th scope="col" className="p-2">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((n) => (
                <tr key={n.id} className="border-t border-slate-200">
                  <td className="p-2 font-medium">
                    {n.estudiante.nombre}
                    <span className="block text-xs text-slate-400">{n.estudiante.numeroMatricula}</span>
                  </td>
                  <td className="p-2">{n.estudiante.grupo?.nombre ?? "—"}</td>
                  <td className="p-2">
                    {n.periodo}
                    <span className="block text-xs text-slate-400">
                      {TIPO_PERIODO_LABEL[n.tipoPeriodo] ?? n.tipoPeriodo}
                    </span>
                  </td>
                  <td className="p-2">
                    {n.unidad}
                    <span className="block text-xs text-slate-400">{n.descripcion}</span>
                  </td>
                  <td className="whitespace-nowrap p-2 text-right font-semibold">
                    {n.calificacion.toFixed(2)}
                  </td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        ESCALA_BADGE[n.escalaLetras] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {n.escalaLetras}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-2 text-xs">{formatDate(n.fechaRegistro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
