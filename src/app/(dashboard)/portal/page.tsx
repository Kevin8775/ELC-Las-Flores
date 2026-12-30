"use client";

import { useEffect, useState } from "react";
import {
  BookOpenText,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  GraduationCap,
  Loader2,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";

type NotaPortal = {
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
};

type PagoPortal = {
  id: string;
  tipoPago: string;
  concepto: string;
  mes: number | null;
  anio: number | null;
  monto: number;
  montoPagado: number;
  saldo: number;
  estadoPago: string;
  fechaPago: string | null;
  createdAt: string;
};

type AsistenciaPortal = {
  id: string;
  fecha: string;
  estado: string;
  observacion: string | null;
  grupo: string | null;
};

type PanelEstudiante = {
  estudiante: {
    id: string;
    nombre: string;
    numeroMatricula: string;
    nivel: string;
    turno: string;
    estado: string;
    correoElectronico: string | null;
    grupo: { id: string; nombre: string } | null;
    docente: { id: string; nombre: string } | null;
  };
  resumen: {
    promedio: number | null;
    totalNotas: number;
    asistenciaPorcentaje: number | null;
    totalAsistencias: number;
    saldoPendiente: number;
    totalPagos: number;
  };
  notas: NotaPortal[];
  pagos: PagoPortal[];
  asistencias: AsistenciaPortal[];
};

const ESTADO_PAGO_BADGE: Record<string, string> = {
  PAGADO: "bg-emerald-100 text-emerald-800",
  PARCIAL: "bg-amber-100 text-amber-800",
  PENDIENTE: "bg-red-100 text-red-800",
  ANULADO: "bg-slate-100 text-slate-500",
};

const ESTADO_ASIST_BADGE: Record<string, string> = {
  PRESENTE: "bg-emerald-100 text-emerald-800",
  AUSENTE: "bg-red-100 text-red-800",
  TARDANZA: "bg-amber-100 text-amber-800",
  JUSTIFICADO: "bg-blue-100 text-blue-800",
};

const ESTADO_ASIST_LABEL: Record<string, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  TARDANZA: "Tardanza",
  JUSTIFICADO: "Justificado",
};

export default function PortalEstudiantePage() {
  const [data, setData] = useState<PanelEstudiante | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<PanelEstudiante>("/panel/estudiante")
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "No se pudo cargar tu panel");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando tu panel...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Mi panel</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error ?? "No se pudo cargar tu panel"}
        </div>
      </main>
    );
  }

  const { estudiante, resumen, notas, pagos, asistencias } = data;

  const stats = [
    {
      label: "Promedio general",
      value: resumen.promedio !== null ? resumen.promedio.toFixed(2) : "—",
      icon: TrendingUp,
    },
    {
      label: "Asistencia",
      value: resumen.asistenciaPorcentaje !== null ? `${resumen.asistenciaPorcentaje}%` : "—",
      icon: CalendarCheck,
    },
    {
      label: "Saldo pendiente",
      value: formatMoney(resumen.saldoPendiente),
      icon: CreditCard,
    },
    {
      label: "Notas registradas",
      value: String(resumen.totalNotas),
      icon: ClipboardList,
    },
  ];

  return (
    <main className="space-y-6">
      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Portal del estudiante</p>
        <h1 className="mt-2 font-serif text-3xl font-black text-slate-900 md:text-4xl">
          Hola, {estudiante.nombre}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Matrícula <span className="font-mono font-semibold text-slate-700">{estudiante.numeroMatricula}</span>
          {" · "}
          {estudiante.nivel} · {estudiante.turno}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
            <BookOpenText className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
            <span className="text-slate-500">Grupo:</span>
            <span className="font-semibold text-slate-900">{estudiante.grupo?.nombre ?? "Sin grupo asignado"}</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
            <GraduationCap className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
            <span className="text-slate-500">Docente:</span>
            <span className="font-semibold text-slate-900">{estudiante.docente?.nombre ?? "Sin docente"}</span>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.label} className="elc-card p-5 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-black text-slate-900">{item.value}</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#1E3A5F]">Mis notas</h2>
        {notas.length === 0 ? (
          <div className="elc-card border-dashed p-8 text-center text-slate-400">
            Todavía no tienes calificaciones registradas.
          </div>
        ) : (
          <div className="elc-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th scope="col" className="p-3">Fecha</th>
                  <th scope="col" className="p-3">Periodo</th>
                  <th scope="col" className="p-3">Unidad</th>
                  <th scope="col" className="p-3">Descripción</th>
                  <th scope="col" className="p-3">Docente</th>
                  <th scope="col" className="p-3 text-right">Calificación</th>
                  <th scope="col" className="p-3">Escala</th>
                  <th scope="col" className="p-3">Observaciones</th>
                </tr>
              </thead>
              <tbody>
                {notas.map((n) => (
                  <tr key={n.id} className="border-t border-slate-200">
                    <td className="whitespace-nowrap p-3">{formatDate(n.fechaRegistro)}</td>
                    <td className="whitespace-nowrap p-3">
                      {n.periodo}
                      <span className="block text-xs text-slate-400">{n.tipoPeriodo}</span>
                    </td>
                    <td className="p-3">{n.unidad}</td>
                    <td className="p-3">{n.descripcion}</td>
                    <td className="whitespace-nowrap p-3">{n.docente}</td>
                    <td className="p-3 text-right font-semibold">{n.calificacion.toFixed(2)}</td>
                    <td className="p-3">{n.escalaLetras}</td>
                    <td className="p-3 text-slate-500">{n.observaciones ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#1E3A5F]">Mis pagos</h2>
        {pagos.length === 0 ? (
          <div className="elc-card border-dashed p-8 text-center text-slate-400">
            No tienes pagos registrados.
          </div>
        ) : (
          <div className="elc-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th scope="col" className="p-3">Concepto</th>
                  <th scope="col" className="p-3">Tipo</th>
                  <th scope="col" className="p-3 text-right">Monto</th>
                  <th scope="col" className="p-3 text-right">Pagado</th>
                  <th scope="col" className="p-3 text-right">Saldo</th>
                  <th scope="col" className="p-3">Estado</th>
                  <th scope="col" className="p-3">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-t border-slate-200">
                    <td className="p-3 font-medium">
                      {p.concepto}
                      {p.mes && p.anio ? (
                        <span className="block text-xs text-slate-400">
                          {String(p.mes).padStart(2, "0")}/{p.anio}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3 text-slate-500">{p.tipoPago}</td>
                    <td className="p-3 text-right">{formatMoney(p.monto)}</td>
                    <td className="p-3 text-right">{formatMoney(p.montoPagado)}</td>
                    <td className="p-3 text-right font-semibold">{formatMoney(p.saldo)}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                          ESTADO_PAGO_BADGE[p.estadoPago] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {p.estadoPago}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3 text-slate-500">
                      {formatDate(p.fechaPago ?? p.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#1E3A5F]">Mi asistencia</h2>
        {asistencias.length === 0 ? (
          <div className="elc-card border-dashed p-8 text-center text-slate-400">
            Todavía no hay registros de asistencia.
          </div>
        ) : (
          <div className="elc-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th scope="col" className="p-3">Fecha</th>
                  <th scope="col" className="p-3">Grupo</th>
                  <th scope="col" className="p-3">Estado</th>
                  <th scope="col" className="p-3">Observación</th>
                </tr>
              </thead>
              <tbody>
                {asistencias.map((a) => (
                  <tr key={a.id} className="border-t border-slate-200">
                    <td className="whitespace-nowrap p-3">{formatDate(a.fecha)}</td>
                    <td className="p-3">{a.grupo ?? "—"}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                          ESTADO_ASIST_BADGE[a.estado] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {ESTADO_ASIST_LABEL[a.estado] ?? a.estado}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500">{a.observacion || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
