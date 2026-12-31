"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface VentaLibro {
  id: string;
  recibo: string;
  concepto: string;
  monto: number;
  montoPagado: number;
  saldo: number;
  estadoPago: string;
  metodoPago: string;
  fechaPago: string | null;
  fechaVencimiento: string;
  observaciones: string | null;
  libro: { id: string; titulo: string; formato: string } | null;
  estudiante: {
    id: string;
    nombre: string;
    numeroMatricula: string;
    nivel: string;
    turno: string;
  };
}

interface LibroFiltro {
  id: string;
  titulo: string;
  formato: string;
  estado: string;
}

interface Respuesta {
  ventas: VentaLibro[];
  libros: LibroFiltro[];
  resumen: {
    cantidad: number;
    total: number;
    totalPagado: number;
    saldo: number;
  };
}

const ESTADO_BADGE: Record<string, string> = {
  PENDIENTE: "bg-slate-100 text-slate-600",
  PARCIAL: "bg-amber-100 text-amber-800",
  VENCIDO: "bg-red-100 text-red-800",
  PAGADO: "bg-emerald-100 text-emerald-800",
};

const FORMATO_LABEL: Record<string, string> = {
  PDF: "PDF",
  WORD: "Word",
  POWERPOINT: "PowerPoint",
};

const CSV_COLUMNS: CsvColumn<VentaLibro>[] = [
  { header: "Recibo", value: (v) => v.recibo },
  { header: "Fecha de pago", value: (v) => (v.fechaPago ? formatDate(v.fechaPago) : "") },
  { header: "Estudiante", value: (v) => v.estudiante.nombre },
  { header: "Matrícula", value: (v) => v.estudiante.numeroMatricula },
  { header: "Nivel", value: (v) => v.estudiante.nivel },
  { header: "Turno", value: (v) => v.estudiante.turno },
  { header: "Libro", value: (v) => v.libro?.titulo ?? "" },
  { header: "Formato", value: (v) => (v.libro ? FORMATO_LABEL[v.libro.formato] ?? v.libro.formato : "") },
  { header: "Concepto", value: (v) => v.concepto },
  { header: "Método", value: (v) => v.metodoPago },
  { header: "Monto", value: (v) => v.monto },
  { header: "Pagado", value: (v) => v.montoPagado },
  { header: "Saldo", value: (v) => v.saldo },
  { header: "Estado", value: (v) => v.estadoPago },
];

export default function ReporteVentasLibrosPage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [libroId, setLibroId] = useState("");
  const [formato, setFormato] = useState("");
  const [estado, setEstado] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/ventas-libros")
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
    const desdeMs = desde ? new Date(`${desde}T00:00:00`).getTime() : null;
    const hastaMs = hasta ? new Date(`${hasta}T23:59:59.999`).getTime() : null;
    return data.ventas.filter((v) => {
      if (libroId && v.libro?.id !== libroId) return false;
      if (formato && v.libro?.formato !== formato) return false;
      if (estado && v.estadoPago !== estado) return false;
      if (v.fechaPago) {
        const ms = new Date(v.fechaPago).getTime();
        if (desdeMs !== null && ms < desdeMs) return false;
        if (hastaMs !== null && ms > hastaMs) return false;
      } else if (desdeMs !== null || hastaMs !== null) {
        return false;
      }
      if (!q) return true;
      return [
        v.recibo,
        v.concepto,
        v.estudiante.nombre,
        v.estudiante.numeroMatricula,
        v.libro?.titulo ?? "",
      ].some((valor) => valor.toLowerCase().includes(q));
    });
  }, [data, busqueda, libroId, formato, estado, desde, hasta]);

  const totales = useMemo(
    () => ({
      cantidad: filtrados.length,
      total: filtrados.reduce((acc, v) => acc + v.monto, 0),
      totalPagado: filtrados.reduce((acc, v) => acc + v.montoPagado, 0),
      saldo: filtrados.reduce((acc, v) => acc + v.saldo, 0),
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
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Ventas de libros</h1>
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
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Ventas de libros</h1>
          <p className="mt-1 text-sm text-slate-500">
            Pagos de tipo libro con filtros por libro, formato, estado y fecha
          </p>
        </div>
        <ReportActions
          onExport={() => downloadCsv(`ventas-libros-${fechaArchivo()}`, CSV_COLUMNS, filtrados)}
          exportDisabled={filtrados.length === 0}
        />
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar venta"
            placeholder="Buscar por estudiante, libro o recibo..."
          />
        </div>
        <label className="block text-sm">
          Libro
          <select
            value={libroId}
            onChange={(e) => setLibroId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los libros</option>
            {data.libros.map((l) => (
              <option key={l.id} value={l.id}>{l.titulo}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Formato
          <select
            value={formato}
            onChange={(e) => setFormato(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los formatos</option>
            <option value="PDF">PDF</option>
            <option value="WORD">Word</option>
            <option value="POWERPOINT">PowerPoint</option>
          </select>
        </label>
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Ventas</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.cantidad}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total vendido</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{formatMoney(totales.total)}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total cobrado</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{formatMoney(totales.totalPagado)}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Saldo pendiente</p>
          <p className="mt-1 text-2xl font-black text-red-700">{formatMoney(totales.saldo)}</p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          {data.ventas.length === 0
            ? "No hay ventas de libros registradas"
            : "Sin resultados para los filtros seleccionados"}
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2">Recibo</th>
                <th scope="col" className="p-2">Fecha</th>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2">Libro</th>
                <th scope="col" className="p-2">Concepto</th>
                <th scope="col" className="p-2">Método</th>
                <th scope="col" className="p-2 text-right">Monto</th>
                <th scope="col" className="p-2 text-right">Pagado</th>
                <th scope="col" className="p-2 text-right">Saldo</th>
                <th scope="col" className="p-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((v) => (
                <tr key={v.id} className="border-t border-slate-200">
                  <td className="whitespace-nowrap p-2 font-mono text-xs">{v.recibo}</td>
                  <td className="whitespace-nowrap p-2 text-xs">
                    {v.fechaPago ? formatDate(v.fechaPago) : "—"}
                  </td>
                  <td className="p-2">
                    <span className="font-medium">{v.estudiante.nombre}</span>
                    <span className="block text-xs text-slate-400">
                      {v.estudiante.numeroMatricula} · {v.estudiante.nivel}
                    </span>
                  </td>
                  <td className="p-2">
                    {v.libro?.titulo ?? "—"}
                    {v.libro && (
                      <span className="block text-xs text-slate-400">
                        {FORMATO_LABEL[v.libro.formato] ?? v.libro.formato}
                      </span>
                    )}
                  </td>
                  <td className="p-2">{v.concepto}</td>
                  <td className="p-2 text-xs">{v.metodoPago}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(v.monto)}</td>
                  <td className="whitespace-nowrap p-2 text-right">{formatMoney(v.montoPagado)}</td>
                  <td className="whitespace-nowrap p-2 text-right font-semibold">{formatMoney(v.saldo)}</td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        ESTADO_BADGE[v.estadoPago] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {v.estadoPago}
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
