"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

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

const estadoStyles: Record<string, string> = {
  PAGADO: "bg-emerald-100 text-emerald-700",
  PENDIENTE: "bg-slate-100 text-slate-600",
  PARCIAL: "bg-amber-100 text-amber-700",
  VENCIDO: "bg-red-100 text-red-700",
};

type FilaPagoCsv = Pago & { nivel: string; turno: string };

const CSV_COLUMNS: CsvColumn<FilaPagoCsv>[] = [
  { header: "Fecha", value: (p) => formatDate(p.fechaPago ?? p.createdAt) },
  { header: "Recibo", value: (p) => p.recibo },
  { header: "Estudiante", value: (p) => p.estudiante.nombre },
  { header: "Matrícula", value: (p) => p.estudiante.numeroMatricula },
  { header: "Nivel", value: (p) => p.nivel },
  { header: "Turno", value: (p) => p.turno },
  { header: "Concepto", value: (p) => p.concepto },
  { header: "Tipo", value: (p) => p.tipoPago },
  { header: "Monto", value: (p) => Number(p.monto).toFixed(2) },
  { header: "Pagado", value: (p) => Number(p.montoPagado).toFixed(2) },
  { header: "Saldo", value: (p) => Number(p.saldo).toFixed(2) },
  { header: "Estado", value: (p) => p.estadoPago },
  { header: "Método", value: (p) => p.metodoPago },
  { header: "Vencimiento", value: (p) => formatDate(p.fechaVencimiento) },
];

export default function ReportePagosPage() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [estudianteId, setEstudianteId] = useState("");
  const [anio, setAnio] = useState("");
  const [nivel, setNivel] = useState("");
  const [turno, setTurno] = useState("");
  const [estado, setEstado] = useState("");
  const [busqueda, setBusqueda] = useState("");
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

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return pagos.filter((p) => {
      const est = estudiantes.find((e) => e.id === p.estudiante.id);
      if (estudianteId && p.estudiante.id !== estudianteId) return false;
      if (anio && String(p.anio ?? new Date(p.createdAt).getFullYear()) !== anio) return false;
      if (nivel && est?.nivel !== nivel) return false;
      if (turno && est?.turno !== turno) return false;
      if (estado && p.estadoPago !== estado) return false;
      if (!q) return true;
      return [p.estudiante.nombre, p.estudiante.numeroMatricula, p.recibo, p.concepto].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [pagos, estudiantes, estudianteId, anio, nivel, turno, estado, busqueda]);

  const handleExport = () => {
    const rows: FilaPagoCsv[] = filtrados.map((p) => {
      const est = estudiantes.find((e) => e.id === p.estudiante.id);
      return { ...p, nivel: est?.nivel ?? "", turno: est?.turno ?? "" };
    });
    downloadCsv(`reporte-pagos-${fechaArchivo()}`, CSV_COLUMNS, rows);
  };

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

      <div className="elc-card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        <div className="sm:col-span-2">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar pago"
            placeholder="Buscar por estudiante, matrícula, recibo o concepto..."
          />
        </div>
        <label className="block text-sm">
          Estudiante
          <select
            value={estudianteId}
            onChange={(e) => setEstudianteId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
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
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los años</option>
            {anios.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </label>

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
          Estado
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="PAGADO">Pagado</option>
            <option value="PARCIAL">Parcial</option>
            <option value="PENDIENTE">Pendiente</option>
            <option value="VENCIDO">Vencido</option>
          </select>
        </label>

        <div className="flex items-end">
          <ReportActions onExport={handleExport} exportDisabled={filtrados.length === 0} />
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
                <th scope="col" className="p-2 text-[#1E3A5F]">Fecha</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Recibo</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Estudiante</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Concepto</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Tipo</th>
                <th scope="col" className="p-2 text-right text-[#1E3A5F]">Monto</th>
                <th scope="col" className="p-2 text-right text-[#1E3A5F]">Pagado</th>
                <th scope="col" className="p-2 text-right text-[#1E3A5F]">Saldo</th>
                <th scope="col" className="p-2 text-[#1E3A5F]">Estado</th>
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
                  <td className="p-2 text-right whitespace-nowrap">{formatMoney(Number(p.monto))}</td>
                  <td className="p-2 text-right whitespace-nowrap">{formatMoney(Number(p.montoPagado))}</td>
                  <td className="p-2 text-right whitespace-nowrap">{formatMoney(Number(p.saldo))}</td>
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
                <td className="p-2 text-right whitespace-nowrap">{formatMoney(totales.monto)}</td>
                <td className="p-2 text-right whitespace-nowrap">{formatMoney(totales.pagado)}</td>
                <td className="p-2 text-right whitespace-nowrap">{formatMoney(totales.saldo)}</td>
                <td className="p-2" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
