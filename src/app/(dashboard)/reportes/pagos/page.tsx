"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { api } from "@/lib/api";

interface Estudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel: string;
  turno: string;
}

interface Pago {
  id: string;
  recibo: string;
  concepto: string;
  tipoPago: string;
  mes: number | null;
  anio: number | null;
  monto: string;
  montoPagado: string;
  saldo: string;
  estadoPago: string;
  metodoPago: string;
  fechaPago: string | null;
  fechaVencimiento: string;
  createdAt: string;
  estudiante: { id: string; nombre: string; numeroMatricula: string };
}

function money(value: number): string {
  return `C$ ${value.toLocaleString("es-NI")}`;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es-NI");
}

const estadoStyles: Record<string, string> = {
  PAGADO: "bg-emerald-100 text-emerald-700",
  PENDIENTE: "bg-slate-100 text-slate-600",
  PARCIAL: "bg-amber-100 text-amber-700",
  VENCIDO: "bg-red-100 text-red-700",
};

export default function ReportePagosPage() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [estudianteId, setEstudianteId] = useState("");
  const [anio, setAnio] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api<{ estudiantes: Estudiante[] }>("/estudiantes"),
      api<{ pagos: Pago[] }>("/pagos"),
    ])
      .then(([e, p]) => {
        setEstudiantes(e.estudiantes);
        setPagos(p.pagos);
      })
      .catch(() => setError("No se pudieron cargar los datos. Reintenta en unos segundos."))
      .finally(() => setLoading(false));
  }, []);

  const anios = useMemo(() => {
    const set = new Set<number>();
    pagos.forEach((p) => {
      if (p.anio) set.add(p.anio);
      set.add(new Date(p.createdAt).getFullYear());
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [pagos]);

  const filtrados = useMemo(
    () =>
      pagos.filter((p) => {
        const cumpleEstudiante = !estudianteId || p.estudiante.id === estudianteId;
        const cumpleAnio = !anio || String(p.anio ?? new Date(p.createdAt).getFullYear()) === anio;
        return cumpleEstudiante && cumpleAnio;
      }),
    [pagos, estudianteId, anio]
  );

  const totales = useMemo(
    () =>
      filtrados.reduce(
        (acc, p) => ({
          monto: acc.monto + Number(p.monto),
          pagado: acc.pagado + Number(p.montoPagado),
          saldo: acc.saldo + Number(p.saldo),
        }),
        { monto: 0, pagado: 0, saldo: 0 }
      ),
    [filtrados]
  );

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  if (error) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Estado de cuenta y pagos</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error}
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Estado de cuenta y pagos</h1>

      <div className="elc-card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        <label className="block text-sm">
          Estudiante
          <select
            value={estudianteId}
            onChange={(e) => setEstudianteId(e.target.value)}
            className="mt-1 w-full rounded border p-2 text-sm"
          >
            <option value="">Todos los estudiantes</option>
            {estudiantes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre} ({e.numeroMatricula})
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          Año
          <select
            value={anio}
            onChange={(e) => setAnio(e.target.value)}
            className="mt-1 w-full rounded border p-2 text-sm"
          >
            <option value="">Todos los años</option>
            {anios.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2E5587]"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Sin resultados para los filtros seleccionados
        </div>
      ) : (
        <div className="elc-card overflow-x-auto p-4">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2 text-[#1E3A5F]">Fecha</th>
                <th className="p-2 text-[#1E3A5F]">Recibo</th>
                <th className="p-2 text-[#1E3A5F]">Estudiante</th>
                <th className="p-2 text-[#1E3A5F]">Concepto</th>
                <th className="p-2 text-[#1E3A5F]">Tipo</th>
                <th className="p-2 text-right text-[#1E3A5F]">Monto</th>
                <th className="p-2 text-right text-[#1E3A5F]">Pagado</th>
                <th className="p-2 text-right text-[#1E3A5F]">Saldo</th>
                <th className="p-2 text-[#1E3A5F]">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((p) => (
                <tr key={p.id} className="border-t border-slate-200">
                  <td className="p-2 whitespace-nowrap">{formatDate(p.fechaPago ?? p.createdAt)}</td>
                  <td className="p-2 whitespace-nowrap">{p.recibo}</td>
                  <td className="p-2">
                    {p.estudiante.nombre}
                    <span className="block text-xs text-slate-400">{p.estudiante.numeroMatricula}</span>
                  </td>
                  <td className="p-2">{p.concepto}</td>
                  <td className="p-2 whitespace-nowrap">{p.tipoPago === "MENSUAL" ? "Mensual" : "Semanal"}</td>
                  <td className="p-2 text-right whitespace-nowrap">{money(Number(p.monto))}</td>
                  <td className="p-2 text-right whitespace-nowrap">{money(Number(p.montoPagado))}</td>
                  <td className="p-2 text-right whitespace-nowrap">{money(Number(p.saldo))}</td>
                  <td className="p-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        estadoStyles[p.estadoPago] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {p.estadoPago}
                    </span>
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                <td className="p-2" colSpan={5}>
                  Totales ({filtrados.length} registro{filtrados.length === 1 ? "" : "s"})
                </td>
                <td className="p-2 text-right whitespace-nowrap">{money(totales.monto)}</td>
                <td className="p-2 text-right whitespace-nowrap">{money(totales.pagado)}</td>
                <td className="p-2 text-right whitespace-nowrap">{money(totales.saldo)}</td>
                <td className="p-2" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
