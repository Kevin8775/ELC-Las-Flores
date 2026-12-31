"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface AsistenciaDocente {
  id: string;
  fecha: string;
  estado: string;
  observacion: string | null;
  grupoId: string | null;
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
  asistencias: AsistenciaDocente[];
  resumen: {
    total: number;
    presentes: number;
    ausentes: number;
    tardanzas: number;
    justificados: number;
    porcentaje: number | null;
  };
}

const ESTADO_BADGE: Record<string, string> = {
  PRESENTE: "bg-emerald-100 text-emerald-800",
  AUSENTE: "bg-red-100 text-red-800",
  TARDANZA: "bg-amber-100 text-amber-800",
  JUSTIFICADO: "bg-sky-100 text-sky-800",
};

const ESTADO_LABEL: Record<string, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  TARDANZA: "Tardanza",
  JUSTIFICADO: "Justificado",
};

const CSV_COLUMNS: CsvColumn<AsistenciaDocente>[] = [
  { header: "Fecha", value: (a) => formatDate(a.fecha) },
  { header: "Estudiante", value: (a) => a.estudiante.nombre },
  { header: "Matrícula", value: (a) => a.estudiante.numeroMatricula },
  { header: "Nivel", value: (a) => a.estudiante.nivel },
  { header: "Turno", value: (a) => a.estudiante.turno },
  { header: "Grupo", value: (a) => a.estudiante.grupo?.nombre ?? "" },
  { header: "Estado", value: (a) => ESTADO_LABEL[a.estado] ?? a.estado },
  { header: "Observación", value: (a) => a.observacion ?? "" },
];

export default function ReporteAsistenciaDocentePage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [grupoId, setGrupoId] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/docente/asistencia")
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
    for (const a of data?.asistencias ?? []) {
      if (a.estudiante.grupo) mapa.set(a.estudiante.grupo.id, a.estudiante.grupo.nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre }));
  }, [data]);

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    const desdeMs = desde ? new Date(`${desde}T00:00:00`).getTime() : null;
    const hastaMs = hasta ? new Date(`${hasta}T23:59:59.999`).getTime() : null;
    return data.asistencias.filter((a) => {
      if (estado && a.estado !== estado) return false;
      if (grupoId && a.estudiante.grupo?.id !== grupoId) return false;
      if (desdeMs !== null || hastaMs !== null) {
        const ms = new Date(a.fecha).getTime();
        if (desdeMs !== null && ms < desdeMs) return false;
        if (hastaMs !== null && ms > hastaMs) return false;
      }
      if (!q) return true;
      return [a.estudiante.nombre, a.estudiante.numeroMatricula, a.observacion ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [data, busqueda, estado, grupoId, desde, hasta]);

  const totales = useMemo(() => {
    const contar = (e: string) => filtrados.filter((a) => a.estado === e).length;
    const total = filtrados.length;
    const presentes = contar("PRESENTE") + contar("TARDANZA");
    return {
      total,
      presentes: contar("PRESENTE"),
      ausentes: contar("AUSENTE"),
      tardanzas: contar("TARDANZA"),
      justificados: contar("JUSTIFICADO"),
      porcentaje: total > 0 ? Math.round((presentes / total) * 100) : null,
    };
  }, [filtrados]);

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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Asistencia por grupo</h1>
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
            <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Asistencia por grupo</h1>
            <p className="mt-1 text-sm text-slate-500">
              Asistencia registrada para los estudiantes de tus grupos
            </p>
          </div>
          <ReportActions
            onExport={() => downloadCsv(`asistencia-docente-${fechaArchivo()}`, CSV_COLUMNS, filtrados)}
            exportDisabled={filtrados.length === 0}
          />
        </div>
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar asistencia"
            placeholder="Estudiante, matrícula u observación..."
          />
        </div>
        <label className="block text-sm">
          Estado
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="PRESENTE">Presente</option>
            <option value="AUSENTE">Ausente</option>
            <option value="TARDANZA">Tardanza</option>
            <option value="JUSTIFICADO">Justificado</option>
          </select>
        </label>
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
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm">
            Desde
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            Hasta
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
            />
          </label>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Registros</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.total}</p>
          <p className="mt-1 text-xs text-slate-400">Justificados: {totales.justificados}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Presentes</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{totales.presentes}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Ausentes</p>
          <p className="mt-1 text-2xl font-black text-red-700">{totales.ausentes}</p>
          <p className="mt-1 text-xs text-slate-400">Tardanzas: {totales.tardanzas}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Asistencia efectiva</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">
            {totales.porcentaje !== null ? `${totales.porcentaje}%` : "—"}
          </p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          {data.asistencias.length === 0
            ? "Todavía no hay asistencia registrada para tus grupos"
            : "Sin resultados para los filtros seleccionados"}
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2">Fecha</th>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2">Grupo</th>
                <th scope="col" className="p-2">Estado</th>
                <th scope="col" className="p-2">Observación</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((a) => (
                <tr key={a.id} className="border-t border-slate-200">
                  <td className="whitespace-nowrap p-2">{formatDate(a.fecha)}</td>
                  <td className="p-2 font-medium">
                    {a.estudiante.nombre}
                    <span className="block text-xs text-slate-400">{a.estudiante.numeroMatricula}</span>
                  </td>
                  <td className="p-2">{a.estudiante.grupo?.nombre ?? "—"}</td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        ESTADO_BADGE[a.estado] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {ESTADO_LABEL[a.estado] ?? a.estado}
                    </span>
                  </td>
                  <td className="p-2 text-xs text-slate-500">{a.observacion ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
