"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface PagoDeuda {
  id: string;
  recibo: string;
  tipoPago: string;
  concepto: string;
  mes: number | null;
  anio: number | null;
  monto: number;
  montoPagado: number;
  saldo: number;
  estadoPago: string;
  fechaVencimiento: string;
  vencido: boolean;
  diasVencidos: number;
  estudiante: {
    id: string;
    nombre: string;
    numeroMatricula: string;
    nivel: string;
    turno: string;
    telefono: string | null;
    tutorNombre: string;
    tutorTelefono: string;
    grupo: { id: string; nombre: string } | null;
  };
}

interface Respuesta {
  deudores: PagoDeuda[];
  resumen: {
    estudiantes: number;
    pagos: number;
    totalDeuda: number;
    totalVencido: number;
  };
}

const ESTADO_BADGE: Record<string, string> = {
  PENDIENTE: "bg-surface-muted text-ink-muted",
  PARCIAL: "bg-amber-100 text-amber-800",
  VENCIDO: "bg-red-100 text-red-800",
  PAGADO: "bg-emerald-100 text-emerald-800",
};

const CSV_COLUMNS: CsvColumn<PagoDeuda>[] = [
  { header: "Estudiante", value: (p) => p.estudiante.nombre },
  { header: "Matrícula", value: (p) => p.estudiante.numeroMatricula },
  { header: "Nivel", value: (p) => p.estudiante.nivel },
  { header: "Turno", value: (p) => p.estudiante.turno },
  { header: "Grupo", value: (p) => p.estudiante.grupo?.nombre ?? "" },
  { header: "Recibo", value: (p) => p.recibo },
  { header: "Concepto", value: (p) => p.concepto },
  { header: "Tipo", value: (p) => p.tipoPago },
  { header: "Vencimiento", value: (p) => formatDate(p.fechaVencimiento) },
  { header: "Monto", value: (p) => p.monto },
  { header: "Pagado", value: (p) => p.montoPagado },
  { header: "Saldo", value: (p) => p.saldo },
  { header: "Estado", value: (p) => p.estadoPago },
  { header: "Vencido", value: (p) => (p.vencido ? "Sí" : "No") },
  { header: "Días vencidos", value: (p) => p.diasVencidos },
  { header: "Teléfono", value: (p) => p.estudiante.telefono ?? "" },
  { header: "Tutor", value: (p) => p.estudiante.tutorNombre },
  { header: "Teléfono tutor", value: (p) => p.estudiante.tutorTelefono },
];

export default function ReporteDeudoresPage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [nivel, setNivel] = useState("");
  const [turno, setTurno] = useState("");
  const [soloVencidos, setSoloVencidos] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/deudores")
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
    return data.deudores.filter((p) => {
      if (nivel && p.estudiante.nivel !== nivel) return false;
      if (turno && p.estudiante.turno !== turno) return false;
      if (soloVencidos && !p.vencido) return false;
      if (!q) return true;
      return [
        p.estudiante.nombre,
        p.estudiante.numeroMatricula,
        p.concepto,
        p.recibo,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [data, busqueda, nivel, turno, soloVencidos]);

  const totales = useMemo(() => {
    const estudiantes = new Set(filtrados.map((p) => p.estudiante.id));
    return {
      estudiantes: estudiantes.size,
      pagos: filtrados.length,
      totalDeuda: filtrados.reduce((a, p) => a + p.saldo, 0),
      totalVencido: filtrados.filter((p) => p.vencido).reduce((a, p) => a + p.saldo, 0),
    };
  }, [filtrados]);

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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Deudores y pagos vencidos</h1>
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
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Deudores y pagos vencidos</h1>
          <p className="mt-1 text-sm text-ink-subtle">Pagos pendientes o parciales con saldo y días de atraso</p>
        </div>
        <ReportActions
          onExport={() => downloadCsv(`deudores-pagos-vencidos-${fechaArchivo()}`, CSV_COLUMNS, filtrados)}
          exportDisabled={filtrados.length === 0}
        />
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar deudor"
            placeholder="Buscar por estudiante, matrícula o recibo..."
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
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={soloVencidos}
            onChange={(e) => setSoloVencidos(e.target.checked)}
            className="h-4 w-4 rounded border-line-strong"
          />
          Solo vencidos
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Estudiantes con deuda</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.estudiantes}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Pagos pendientes</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.pagos}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Total adeudado</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{formatMoney(totales.totalDeuda)}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Total vencido</p>
          <p className="mt-1 text-2xl font-black text-red-700">{formatMoney(totales.totalVencido)}</p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-ink-faint">
          Sin resultados para los filtros seleccionados
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-sunken text-left">
              <tr>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2">Matrícula</th>
                <th scope="col" className="p-2">Nivel / Turno</th>
                <th scope="col" className="p-2">Grupo</th>
                <th scope="col" className="p-2">Concepto</th>
                <th scope="col" className="p-2">Vencimiento</th>
                <th scope="col" className="p-2 text-right">Monto</th>
                <th scope="col" className="p-2 text-right">Pagado</th>
                <th scope="col" className="p-2 text-right">Saldo</th>
                <th scope="col" className="p-2">Estado</th>
                <th scope="col" className="p-2">Atraso</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="p-2 font-medium">
                    {p.estudiante.nombre}
                    <span className="block text-xs text-ink-faint">
                      Tutor: {p.estudiante.tutorNombre} · {p.estudiante.tutorTelefono}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-2 font-mono text-xs">{p.estudiante.numeroMatricula}</td>
                  <td className="whitespace-nowrap p-2">
                    {p.estudiante.nivel}
                    <span className="block text-xs text-ink-faint">{p.estudiante.turno}</span>
                  </td>
                  <td className="p-2">{p.estudiante.grupo?.nombre ?? "—"}</td>
                  <td className="p-2">
                    {p.concepto}
                    <span className="block text-xs text-ink-faint">{p.tipoPago} · {p.recibo}</span>
                  </td>
                  <td className="whitespace-nowrap p-2">{formatDate(p.fechaVencimiento)}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(p.monto)}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(p.montoPagado)}</td>
                  <td className="whitespace-nowrap p-2 text-right font-semibold">{formatMoney(p.saldo)}</td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        ESTADO_BADGE[p.estadoPago] ?? "bg-surface-muted text-ink-muted"
                      }`}
                    >
                      {p.estadoPago}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-2 text-xs">
                    {p.vencido ? (
                      <span className="font-semibold text-red-700">
                        {p.diasVencidos > 0 ? `${p.diasVencidos} día${p.diasVencidos !== 1 ? "s" : ""}` : "Vencido"}
                      </span>
                    ) : (
                      <span className="text-ink-faint">Al día</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
