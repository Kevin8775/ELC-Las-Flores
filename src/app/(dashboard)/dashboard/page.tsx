"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Loader2,
  MessageSquareWarning,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users2,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import {
  DonutChart,
  EstadosPagoBars,
  IngresosBarChart,
  type IngresoMes,
} from "@/components/dashboard/DashboardCharts";

type SummaryResponse = {
  stats: {
    estudiantesActivos: number;
    docentesActivos: number;
    gruposActivos: number;
    pagosPendientes: number;
    ingresosMes: number;
    ingresosMesAnterior: number;
    estudiantesNuevosMes: number;
  };
  graficas: {
    ingresosPorMes: IngresoMes[];
    estudiantesPorNivel: Record<string, number>;
    pagosPorEstado: Record<string, number>;
  };
  alertas: {
    pagosVencidos: number;
    montoVencido: number;
    pagosPorVencer: number;
    estudiantesSinGrupo: number;
    docentesSinGrupos: number;
  };
  ultimosPagos: Array<{
    id: string;
    concepto: string;
    montoPagado: number;
    estadoPago: string;
    estudiante: { nombre: string; numeroMatricula: string };
    createdAt: string;
  }>;
  ultimasNoticias: Array<{
    id: string;
    titulo: string;
    categoria: string;
    autor: string;
    createdAt: string;
  }>;
};

const shortcuts = [
  { label: "Registrar estudiante", href: "/estudiantes" },
  { label: "Crear pago", href: "/pagos" },
  { label: "Publicar noticia", href: "/noticias" },
  { label: "Generar reporte", href: "/reportes" },
];

const NIVEL_LABEL: Record<string, string> = {
  BASICO: "Básico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

const NIVEL_COLOR: Record<string, string> = {
  BASICO: "#1E3A5F",
  INTERMEDIO: "#2E5587",
  AVANZADO: "#F4C430",
};

const ESTADO_COLOR: Record<string, string> = {
  PAGADO: "#059669",
  PARCIAL: "#F4C430",
  PENDIENTE: "#64748b",
  VENCIDO: "#dc2626",
};

const ESTADO_LABEL: Record<string, string> = {
  PAGADO: "Pagado",
  PARCIAL: "Parcial",
  PENDIENTE: "Pendiente",
  VENCIDO: "Vencido",
};

export default function DashboardPage() {
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<SummaryResponse>("/dashboard/summary");
      setData(res);
    } catch {
      setError("No se pudo cargar el resumen. Reintenta en unos segundos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<SummaryResponse>("/dashboard/summary")
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar el resumen. Reintenta en unos segundos.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const s = data?.stats;
    const variacion =
      s && s.ingresosMesAnterior > 0
        ? Math.round(((s.ingresosMes - s.ingresosMesAnterior) / s.ingresosMesAnterior) * 100)
        : null;
    return [
      {
        label: "Estudiantes activos",
        value: String(s?.estudiantesActivos ?? 0),
        detalle: s && s.estudiantesNuevosMes > 0 ? `+${s.estudiantesNuevosMes} este mes` : "Matrícula vigente",
        icon: Users2,
      },
      {
        label: "Docentes activos",
        value: String(s?.docentesActivos ?? 0),
        detalle: `${s?.gruposActivos ?? 0} grupo${s?.gruposActivos === 1 ? "" : "s"} activo${s?.gruposActivos === 1 ? "" : "s"}`,
        icon: GraduationCap,
      },
      {
        label: "Ingresos del mes",
        value: formatMoney(s?.ingresosMes ?? 0),
        detalle:
          variacion === null
            ? "Sin base del mes anterior"
            : `${variacion >= 0 ? "+" : ""}${variacion}% vs mes anterior`,
        icon: CreditCard,
      },
      {
        label: "Pagos por cobrar",
        value: String(s?.pagosPendientes ?? 0),
        detalle:
          data && data.alertas.montoVencido > 0
            ? `${formatMoney(data.alertas.montoVencido)} vencido`
            : "Sin montos vencidos",
        icon: MessageSquareWarning,
      },
    ];
  }, [data]);

  const alertas = useMemo(() => {
    if (!data) return [];
    const a = data.alertas;
    const items: Array<{
      key: string;
      titulo: string;
      descripcion: string;
      href: string;
      severidad: "alta" | "media" | "baja";
    }> = [];
    if (a.pagosVencidos > 0) {
      items.push({
        key: "vencidos",
        titulo: `${a.pagosVencidos} pago${a.pagosVencidos === 1 ? "" : "s"} vencido${a.pagosVencidos === 1 ? "" : "s"}`,
        descripcion: `${formatMoney(a.montoVencido)} pendiente de cobro`,
        href: "/reportes/deudores",
        severidad: "alta",
      });
    }
    if (a.pagosPorVencer > 0) {
      items.push({
        key: "por-vencer",
        titulo: `${a.pagosPorVencer} pago${a.pagosPorVencer === 1 ? "" : "s"} por vencer`,
        descripcion: "Vencen en los próximos 7 días",
        href: "/reportes/deudores",
        severidad: "media",
      });
    }
    if (a.estudiantesSinGrupo > 0) {
      items.push({
        key: "sin-grupo",
        titulo: `${a.estudiantesSinGrupo} estudiante${a.estudiantesSinGrupo === 1 ? "" : "s"} sin grupo`,
        descripcion: "Activos pero sin grupo asignado",
        href: "/reportes/inventario",
        severidad: "media",
      });
    }
    if (a.docentesSinGrupos > 0) {
      items.push({
        key: "docentes-sin-grupo",
        titulo: `${a.docentesSinGrupos} docente${a.docentesSinGrupos === 1 ? "" : "s"} sin grupos`,
        descripcion: "Activos pero sin grupo asignado",
        href: "/reportes/docentes-grupos",
        severidad: "baja",
      });
    }
    return items;
  }, [data]);

  const nivelData = useMemo(() => {
    const n = data?.graficas.estudiantesPorNivel ?? {};
    return ["BASICO", "INTERMEDIO", "AVANZADO"].map((k) => ({
      label: NIVEL_LABEL[k] ?? k,
      value: n[k] ?? 0,
      color: NIVEL_COLOR[k] ?? "#1E3A5F",
    }));
  }, [data]);

  const estadoData = useMemo(() => {
    const e = data?.graficas.pagosPorEstado ?? {};
    return ["PAGADO", "PARCIAL", "PENDIENTE", "VENCIDO"].map((k) => ({
      label: ESTADO_LABEL[k] ?? k,
      value: e[k] ?? 0,
      color: ESTADO_COLOR[k] ?? "#64748b",
    }));
  }, [data]);

  return (
    <main className="space-y-6">
      <section className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">
              Dashboard administrativo
            </p>
            <h1 className="mt-3 font-serif text-3xl font-black text-slate-900 md:text-5xl">
              Dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Resumen operativo, financiero y alertas del centro.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Estado</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {loading && !data ? "Cargando..." : "Operativo"}
              </p>
            </div>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#1E3A5F] transition hover:border-[#1E3A5F]/40 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Actualizar
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error}
        </div>
      )}
      {loading && !data && !error && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#1E3A5F]" /> Cargando resumen...
        </div>
      )}

      {/* Alertas */}
      {data && (
        <section aria-labelledby="alertas-titulo">
          <div className="mb-3 flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" />
            <h2 id="alertas-titulo" className="text-sm font-semibold uppercase tracking-[0.2em] text-[#2E5587]">
              Alertas
            </h2>
          </div>
          {alertas.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              Todo al día: sin pagos vencidos ni asignaciones pendientes.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {alertas.map((a) => {
                const styles =
                  a.severidad === "alta"
                    ? "border-red-200 bg-red-50 text-red-900"
                    : a.severidad === "media"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-slate-200 bg-slate-50 text-slate-800";
                return (
                  <Link
                    key={a.key}
                    href={a.href}
                    className={`group flex items-start gap-3 rounded-2xl border p-4 transition hover:shadow-sm ${styles}`}
                  >
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{a.titulo}</p>
                      <p className="mt-0.5 text-xs opacity-80">{a.descripcion}</p>
                    </div>
                    <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 opacity-50 transition group-hover:opacity-100" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Métricas principales */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          const esIngreso = item.label === "Ingresos del mes";
          const variacionNegativa = esIngreso && item.detalle.startsWith("-");
          return (
            <article key={item.label} className="elc-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-slate-500">{item.label}</p>
                  <p className="mt-2 truncate text-2xl font-black text-slate-900">{item.value}</p>
                  <p
                    className={`mt-2 flex items-center gap-1 text-xs font-medium ${
                      esIngreso && data?.stats.ingresosMesAnterior
                        ? variacionNegativa
                          ? "text-red-600"
                          : "text-emerald-700"
                        : "text-slate-400"
                    }`}
                  >
                    {esIngreso && data?.stats.ingresosMesAnterior ? (
                      variacionNegativa ? (
                        <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    ) : null}
                    {item.detalle}
                  </p>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Gráficas */}
      {data && (
        <section className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          <article className="elc-card p-6 shadow-sm md:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Finanzas</p>
                <h2 className="mt-2 text-xl font-bold text-slate-900">Ingresos últimos 6 meses</h2>
              </div>
              <span className="rounded-full bg-[#F4C430]/20 px-3 py-1 text-xs font-semibold text-[#1E3A5F]">
                {formatMoney(data.stats.ingresosMes)} este mes
              </span>
            </div>
            <div className="mt-4">
              <IngresosBarChart data={data.graficas.ingresosPorMes} />
            </div>
          </article>

          <article className="elc-card p-6 shadow-sm md:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Matrícula</p>
            <h2 className="mt-2 text-xl font-bold text-slate-900">Estudiantes por nivel</h2>
            <div className="mt-6">
              <DonutChart data={nivelData} titulo="Estudiantes activos por nivel" centroLabel="Activos" />
            </div>
          </article>
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        {data && (
          <article className="elc-card p-6 shadow-sm md:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Cartera</p>
            <h2 className="mt-2 text-xl font-bold text-slate-900">Pagos por estado</h2>
            <div className="mt-6">
              <EstadosPagoBars data={estadoData} />
            </div>
            <Link
              href="/reportes/deudores"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F] underline-offset-4 hover:underline"
            >
              Ver deudores y vencidos
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </article>
        )}

        <article className="elc-card p-6 shadow-sm md:p-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Últimos pagos</p>
              <h2 className="mt-2 text-xl font-bold text-slate-900">Actividad reciente</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {data?.ultimosPagos.length ?? 0} registros
            </span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(data?.ultimosPagos ?? []).map((pago) => (
              <div key={pago.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{pago.estudiante.nombre}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{pago.concepto}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-slate-900">{formatMoney(pago.montoPagado)}</p>
                  <p className="text-xs text-slate-500">{pago.estadoPago}</p>
                </div>
              </div>
            ))}
            {!loading && (data?.ultimosPagos.length ?? 0) === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500 sm:col-span-2">
                Sin pagos recientes
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <article className="elc-card p-6 shadow-sm md:p-7">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Accesos rápidos</p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {shortcuts.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#2E5587] hover:shadow-sm"
              >
                <span className="text-xs uppercase tracking-[0.2em] text-slate-400">Acción</span>
                <span className="text-sm font-semibold text-slate-800">{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="mt-6 flex items-center gap-3 rounded-3xl bg-slate-50 p-5">
            <ShieldCheck className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
            <p className="font-semibold text-slate-900">Sistema protegido</p>
          </div>
        </article>

        <article className="elc-card p-6 shadow-sm md:p-7">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Noticias recientes</p>
            <ArrowUpRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-4 space-y-3">
            {(data?.ultimasNoticias ?? []).map((noticia) => (
              <div key={noticia.id} className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {noticia.categoria}
                </p>
                <p className="mt-1.5 font-semibold text-slate-900">{noticia.titulo}</p>
              </div>
            ))}
            {!loading && (data?.ultimasNoticias.length ?? 0) === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                Sin noticias recientes
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="elc-card grid gap-6 p-6 shadow-sm md:p-7 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Próximo calendario</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">Resumen operativo</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 p-4">
            <CalendarClock className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-900">Clases sabatinas</p>
            <p className="text-sm text-slate-500">Programación activa</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <CreditCard className="h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-900">Pagos del mes</p>
            <p className="text-sm text-slate-500">Seguimiento y control</p>
          </div>
        </div>
      </section>
    </main>
  );
}
