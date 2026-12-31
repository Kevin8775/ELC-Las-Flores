"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface PagoEstudiante {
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
  metodoPago: string;
  fechaPago: string | null;
  fechaVencimiento: string;
  libro: { id: string; titulo: string; formato: string } | null;
  vencido: boolean;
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
  pagos: PagoEstudiante[];
  resumen: {
    cantidad: number;
    estudiantes: number;
    total: number;
    totalPagado: number;
    saldo: number;
    vencido: number;
  };
}

const ESTADO_BADGE: Record<string, string> = {
  PENDIENTE: "bg-slate-100 text-slate-600",
  PARCIAL: "bg-amber-100 text-amber-800",
  VENCIDO: "bg-red-100 text-red-800",
  PAGADO: "bg-emerald-100 text-emerald-800",
};

const TIPO_LABEL: Record<string, string> = {
  MENSUAL: "Mensual",
  SEMANAL: "Semanal",
  LIBRO: "Libro",
};

const CSV_COLUMNS: CsvColumn<PagoEstudiante>[] = [
  { header: "Recibo", value: (p) => p.recibo },
  { header: "Estudiante", value: (p) => p.estudiante.nombre },
  { header: "Matrícula", value: (p) => p.estudiante.numeroMatricula },
  { header: "Nivel", value: (p) => p.estudiante.nivel },
  { header: "Turno", value: (p) => p.estudiante.turno },
  { header: "Grupo", value: (p) => p.estudiante.grupo?.nombre ?? "" },
  { header: "Tipo", value: (p) => TIPO_LABEL[p.tipoPago] ?? p.tipoPago },
  { header: "Concepto", value: (p) => p.concepto },
  { header: "Método", value: (p) => p.metodoPago },
  { header: "Fecha de pago", value: (p) => (p.fechaPago ? formatDate(p.fechaPago) : "") },
  { header: "Vencimiento", value: (p) => formatDate(p.fechaVencimiento) },
  { header: "Monto", value: (p) => p.monto },
  { header: "Pagado", value: (p) => p.montoPagado },
  { header: "Saldo", value: (p) => p.saldo },
  { header: "Estado", value: (p) => p.estadoPago },
  { header: "Vencido", value: (p) => (p.vencido ? "Sí" : "No") },
];

export default function ReportePagosDocentePage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [tipo, setTipo] = useState("");
  const [grupoId, setGrupoId] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [soloVencidos, setSoloVencidos] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/docente/pagos")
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
    for (const p of data?.pagos ?? []) {
      if (p.estudiante.grupo) mapa.set(p.estudiante.grupo.id, p.estudiante.grupo.nombre);
    }
    return [...mapa.entries()].map(([id, nombre]) => ({ id, nombre }));
  }, [data]);

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    const desdeMs = desde ? new Date(`${desde}T00:00:00`).getTime() : null;
    const hastaMs = hasta ? new Date(`${hasta}T23:59:59.999`).getTime() : null;
    return data.pagos.filter((p) => {
      if (estado && p.estadoPago !== estado) return false;
      if (tipo && p.tipoPago !== tipo) return false;
      if (grupoId && p.estudiante.grupo?.id !== grupoId) return false;
      if (soloVencidos && !p.vencido) return false;
      if (desdeMs !== null || hastaMs !== null) {
        if (!p.fechaPago) return false;
        const ms = new Date(p.fechaPago).getTime();
        if (desdeMs !== null && ms < desdeMs) return false;
        if (hastaMs !== null && ms > hastaMs) return false;
      }
      if (!q) return true;
      return [
        p.estudiante.nombre,
        p.estudiante.numeroMatricula,
        p.concepto,
        p.recibo,
        p.libro?.titulo ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [data, busqueda, estado, tipo, grupoId, desde, hasta, soloVencidos]);

  const totales = useMemo(
    () => ({
      cantidad: filtrados.length,
      estudiantes: new Set(filtrados.map((p) => p.estudiante.id)).size,
      total: filtrados.reduce((acc, p) => acc + p.monto, 0),
      totalPagado: filtrados.reduce((acc, p) => acc + p.montoPagado, 0),
      saldo: filtrados.reduce((acc, p) => acc + p.saldo, 0),
      vencido: filtrados.filter((p) => p.vencido).reduce((acc, p) => acc + p.saldo, 0),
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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Pagos de mis estudiantes</h1>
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
            <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Pagos de mis estudiantes</h1>
            <p className="mt-1 text-sm text-slate-500">
              Estado de cuenta y deudores de los estudiantes de tus grupos
            </p>
          </div>
          <ReportActions
            onExport={() =>
              downloadCsv(`pagos-mis-estudiantes-${fechaArchivo()}`, CSV_COLUMNS, filtrados)
            }
            exportDisabled={filtrados.length === 0}
          />
        </div>
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar pago"
            placeholder="Estudiante, matrícula, recibo o concepto..."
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
            <option value="PAGADO">Pagado</option>
            <option value="PENDIENTE">Pendiente</option>
            <option value="PARCIAL">Parcial</option>
            <option value="VENCIDO">Vencido</option>
          </select>
        </label>
        <label className="block text-sm">
          Tipo
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los tipos</option>
            <option value="MENSUAL">Mensual</option>
            <option value="SEMANAL">Semanal</option>
            <option value="LIBRO">Libro</option>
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
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={soloVencidos}
            onChange={(e) => setSoloVencidos(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Solo vencidos
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Pagos</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.cantidad}</p>
          <p className="mt-1 text-xs text-slate-400">{totales.estudiantes} estudiante(s)</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{formatMoney(totales.total)}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Cobrado</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{formatMoney(totales.totalPagado)}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Saldo pendiente</p>
          <p className="mt-1 text-2xl font-black text-red-700">{formatMoney(totales.saldo)}</p>
          {totales.vencido > 0 && (
            <p className="mt-1 text-xs text-red-700">Vencido: {formatMoney(totales.vencido)}</p>
          )}
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          {data.pagos.length === 0
            ? "Todavía no hay pagos registrados para tus estudiantes"
            : "Sin resultados para los filtros seleccionados"}
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2">Recibo</th>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2">Grupo</th>
                <th scope="col" className="p-2">Concepto</th>
                <th scope="col" className="p-2">Vencimiento</th>
                <th scope="col" className="p-2 text-right">Monto</th>
                <th scope="col" className="p-2 text-right">Pagado</th>
                <th scope="col" className="p-2 text-right">Saldo</th>
                <th scope="col" className="p-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((p) => (
                <tr key={p.id} className="border-t border-slate-200">
                  <td className="whitespace-nowrap p-2 font-mono text-xs">{p.recibo}</td>
                  <td className="p-2 font-medium">
                    {p.estudiante.nombre}
                    <span className="block text-xs text-slate-400">{p.estudiante.numeroMatricula}</span>
                  </td>
                  <td className="p-2">{p.estudiante.grupo?.nombre ?? "—"}</td>
                  <td className="p-2">
                    {p.concepto}
                    <span className="block text-xs text-slate-400">
                      {TIPO_LABEL[p.tipoPago] ?? p.tipoPago} · {p.metodoPago}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-2">{formatDate(p.fechaVencimiento)}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(p.monto)}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(p.montoPagado)}</td>
                  <td className="whitespace-nowrap p-2 text-right font-semibold">
                    {formatMoney(p.saldo)}
                    {p.vencido && <span className="block text-xs font-normal text-red-700">Vencido</span>}
                  </td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        ESTADO_BADGE[p.estadoPago] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {p.estadoPago}
                    </span>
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
