"use client";

import { useEffect, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { api } from "@/lib/api";

interface Estudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
}

interface Nota {
  id: string;
  periodo: string;
  tipoPeriodo: string;
  unidad: string;
  descripcion: string;
  calificacion: string;
  escalaLetras: string;
  observaciones: string | null;
  fechaRegistro: string;
  estudiante: { nombre: string; numeroMatricula: string };
  docente: { nombre: string };
}

// Resultado cargado para un estudiante puntual; se deriva en render para
// no limpiar estado dentro del effect.
type NotasResult = {
  estudianteId: string;
  notas: Nota[];
  error: string | null;
};

function formatDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es-NI");
}

export default function ReporteNotasPage() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [resultado, setResultado] = useState<NotasResult | null>(null);
  const [estudianteId, setEstudianteId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorEstudiantes, setErrorEstudiantes] = useState<string | null>(null);

  useEffect(() => {
    api<{ estudiantes: Estudiante[] }>("/estudiantes")
      .then((data) => setEstudiantes(data.estudiantes))
      .catch(() => setErrorEstudiantes("No se pudieron cargar los estudiantes. Reintenta en unos segundos."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!estudianteId) return;
    let cancelled = false;
    api<{ notas: Nota[] }>(`/notas?estudianteId=${estudianteId}`)
      .then((data) => {
        if (!cancelled) setResultado({ estudianteId, notas: data.notas, error: null });
      })
      .catch(() => {
        if (!cancelled) {
          setResultado({
            estudianteId,
            notas: [],
            error: "No se pudieron cargar las notas. Reintenta en unos segundos.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [estudianteId]);

  const resultadoActual = resultado?.estudianteId === estudianteId ? resultado : null;
  const loadingNotas = Boolean(estudianteId) && resultadoActual === null;
  const notas = resultadoActual?.notas ?? [];
  const error = errorEstudiantes ?? resultadoActual?.error ?? null;

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Informe de calificaciones</h1>

      <div className="elc-card grid gap-4 p-6 sm:grid-cols-2 print:hidden">
        <label className="block text-sm">
          Estudiante <span className="text-red-500">*</span>
          <select
            value={estudianteId}
            onChange={(e) => setEstudianteId(e.target.value)}
            className="mt-1 w-full rounded border p-2 text-sm"
          >
            <option value="">Seleccionar estudiante</option>
            {estudiantes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre} ({e.numeroMatricula})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            onClick={() => window.print()}
            disabled={!estudianteId || notas.length === 0}
            className="flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2E5587] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error}
        </div>
      )}

      {!estudianteId ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Selecciona un estudiante para ver su informe de calificaciones
        </div>
      ) : loadingNotas ? (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando calificaciones...
        </div>
      ) : notas.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Este estudiante aún no tiene calificaciones registradas
        </div>
      ) : (
        <div className="elc-card overflow-x-auto p-4">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2 text-[#1E3A5F]">Fecha</th>
                <th className="p-2 text-[#1E3A5F]">Periodo</th>
                <th className="p-2 text-[#1E3A5F]">Unidad</th>
                <th className="p-2 text-[#1E3A5F]">Descripción</th>
                <th className="p-2 text-[#1E3A5F]">Docente</th>
                <th className="p-2 text-right text-[#1E3A5F]">Calificación</th>
                <th className="p-2 text-[#1E3A5F]">Escala</th>
                <th className="p-2 text-[#1E3A5F]">Observaciones</th>
              </tr>
            </thead>
            <tbody>
              {notas.map((n) => (
                <tr key={n.id} className="border-t border-slate-200">
                  <td className="p-2 whitespace-nowrap">{formatDate(n.fechaRegistro)}</td>
                  <td className="p-2 whitespace-nowrap">
                    {n.periodo}
                    <span className="block text-xs text-slate-400">{n.tipoPeriodo}</span>
                  </td>
                  <td className="p-2">{n.unidad}</td>
                  <td className="p-2">{n.descripcion}</td>
                  <td className="p-2 whitespace-nowrap">{n.docente.nombre}</td>
                  <td className="p-2 text-right font-semibold">{Number(n.calificacion).toFixed(2)}</td>
                  <td className="p-2">{n.escalaLetras}</td>
                  <td className="p-2 text-slate-500">{n.observaciones ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
