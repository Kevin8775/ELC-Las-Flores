"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BookOpenText, CalendarCheck, ClipboardList, Loader2, Plus, Trash2, Users2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { confirmAction } from "@/lib/confirm";
import { Button } from "@/components/ui/Button";

type EstudianteGrupo = {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel?: string;
  turno?: string;
};

type GrupoDocente = {
  id: string;
  nombre: string;
  nivel: string;
  turno: string;
  estudiantes: EstudianteGrupo[];
  estudianteCount: number;
};

type EstudiantePanel = {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel: string;
  turno: string;
  grupo: string | null;
};

type NotaPanel = {
  id: string;
  estudianteId: string;
  estudiante: { id: string; nombre: string; numeroMatricula: string };
  periodo: string;
  tipoPeriodo: string;
  unidad: string;
  descripcion: string;
  calificacion: number;
  escalaLetras: string;
  observaciones: string | null;
  fechaRegistro: string;
};

type PanelDocente = {
  docente: {
    id: string;
    nombre: string;
    correoElectronico: string;
    especialidad: string | null;
  };
  grupos: GrupoDocente[];
  estudiantes: EstudiantePanel[];
  notas: NotaPanel[];
  resumen: { grupos: number; estudiantes: number; notas: number };
};

type RegistroAsistencia = {
  estudianteId: string;
  nombre: string;
  numeroMatricula: string;
  estado: string;
  observacion: string;
  asistenciaId: string | null;
  guardada: boolean;
};

type AsistenciaResp = {
  key: string;
  error: string | null;
  fecha: string;
  grupo: { id: string; nombre: string };
  registros: RegistroAsistencia[];
};

const TIPOS_PERIODO = ["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"];
const ESTADOS_ASISTENCIA = ["PRESENTE", "AUSENTE", "TARDANZA", "JUSTIFICADO"];

const ESTADO_LABEL: Record<string, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  TARDANZA: "Tardanza",
  JUSTIFICADO: "Justificado",
};

const ESTADO_BADGE: Record<string, string> = {
  PRESENTE: "bg-emerald-100 text-emerald-800",
  AUSENTE: "bg-red-100 text-red-800",
  TARDANZA: "bg-amber-100 text-amber-800",
  JUSTIFICADO: "bg-blue-100 text-blue-800",
};

const inputCls =
  "mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10";

function hoyLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dia}`;
}

export default function DocentePanelPage() {
  const [data, setData] = useState<PanelDocente | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"grupos" | "notas" | "asistencia">("grupos");

  // ---------- Captura de notas ----------
  const [estudianteId, setEstudianteId] = useState("");
  const [periodo, setPeriodo] = useState("");
  const [tipoPeriodo, setTipoPeriodo] = useState("MENSUAL");
  const [unidad, setUnidad] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [calificacion, setCalificacion] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [savingNota, setSavingNota] = useState(false);

  // ---------- Asistencia ----------
  const [grupoAsist, setGrupoAsist] = useState("");
  const [fechaAsist, setFechaAsist] = useState("");
  const [refreshAsist, setRefreshAsist] = useState(0);
  const [asistResp, setAsistResp] = useState<AsistenciaResp | null>(null);
  const [edits, setEdits] = useState<Record<string, { estado: string; observacion: string }>>({});
  const [prevAsistKey, setPrevAsistKey] = useState<string | null>(null);
  const [savingAsist, setSavingAsist] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<PanelDocente>("/panel/docente");
      setData(d);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al recargar el panel");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<PanelDocente>("/panel/docente")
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

  // Fecha de hoy por defecto (se calcula en el cliente para evitar
  // diferencias de zona horaria con el render del servidor).
  useEffect(() => {
    queueMicrotask(() => setFechaAsist((f) => f || hoyLocal()));
  }, []);

  // Si aún no hay grupo elegido, usar el primero del docente.
  const grupoAsistEfectivo = grupoAsist || data?.grupos[0]?.id || "";
  const asistKey =
    grupoAsistEfectivo && fechaAsist ? `${grupoAsistEfectivo}|${fechaAsist}|${refreshAsist}` : "";

  useEffect(() => {
    if (!grupoAsistEfectivo || !fechaAsist || !asistKey) return;
    let cancelled = false;
    api<{ fecha: string; grupo: { id: string; nombre: string }; registros: RegistroAsistencia[] }>(
      `/asistencia?grupoId=${encodeURIComponent(grupoAsistEfectivo)}&fecha=${encodeURIComponent(fechaAsist)}`
    )
      .then((res) => {
        if (cancelled) return;
        setAsistResp({
          key: asistKey,
          error: null,
          fecha: res.fecha,
          grupo: res.grupo,
          registros: res.registros,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAsistResp({
          key: asistKey,
          error: err instanceof Error ? err.message : "No se pudo cargar la asistencia",
          fecha: fechaAsist,
          grupo: { id: grupoAsistEfectivo, nombre: "" },
          registros: [],
        });
      });
    return () => {
      cancelled = true;
    };
  }, [grupoAsistEfectivo, fechaAsist, asistKey]);

  const asistActual = asistResp?.key === asistKey ? asistResp : null;
  const asistLoading = !!asistKey && asistActual === null;

  // Sincroniza los valores editables cuando llega una respuesta nueva.
  if (asistActual && asistActual.key !== prevAsistKey) {
    setPrevAsistKey(asistActual.key);
    const mapa: Record<string, { estado: string; observacion: string }> = {};
    for (const r of asistActual.registros) {
      mapa[r.estudianteId] = { estado: r.estado, observacion: r.observacion };
    }
    setEdits(mapa);
  }

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-ink-subtle">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando panel docente...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Panel docente</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error ?? "No se pudo cargar tu panel"}
        </div>
      </main>
    );
  }

  const handleCrearNota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!estudianteId) {
      toast.error("Selecciona un estudiante");
      return;
    }
    if (!periodo.trim() || !unidad.trim() || !descripcion.trim()) {
      toast.error("Completa periodo, unidad y descripción");
      return;
    }
    const cal = Number(calificacion);
    if (calificacion === "" || Number.isNaN(cal) || cal < 0 || cal > 100) {
      toast.error("La calificación debe estar entre 0 y 100");
      return;
    }
    setSavingNota(true);
    try {
      await api("/notas", {
        method: "POST",
        body: JSON.stringify({
          estudianteId,
          periodo: periodo.trim(),
          tipoPeriodo,
          unidad: unidad.trim(),
          descripcion: descripcion.trim(),
          calificacion: cal,
          observaciones: observaciones.trim(),
        }),
      });
      toast.success("Nota registrada");
      setUnidad("");
      setDescripcion("");
      setCalificacion("");
      setObservaciones("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al registrar la nota");
    } finally {
      setSavingNota(false);
    }
  };

  const handleEliminarNota = async (nota: NotaPanel) => {
    if (
      !(await confirmAction(
        `¿Eliminar la nota de ${nota.estudiante.nombre} ("${nota.descripcion}")? Esta acción no se puede deshacer.`,
        "Eliminar nota"
      ))
    ) {
      return;
    }
    try {
      await api(`/notas/${nota.id}`, { method: "DELETE" });
      toast.success("Nota eliminada");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar la nota");
    }
  };

  const handleGuardarAsistencia = async () => {
    if (!asistActual || !grupoAsistEfectivo || !fechaAsist) return;
    setSavingAsist(true);
    try {
      const registros = asistActual.registros.map((r) => ({
        estudianteId: r.estudianteId,
        estado: edits[r.estudianteId]?.estado ?? r.estado,
        observacion: edits[r.estudianteId]?.observacion ?? "",
      }));
      await api("/asistencia", {
        method: "POST",
        body: JSON.stringify({ grupoId: grupoAsistEfectivo, fecha: fechaAsist, registros }),
      });
      toast.success("Asistencia guardada");
      setRefreshAsist((v) => v + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar la asistencia");
    } finally {
      setSavingAsist(false);
    }
  };

  const tabs: Array<{ id: typeof tab; label: string; icon: typeof Users2 }> = [
    { id: "grupos", label: "Mis grupos", icon: Users2 },
    { id: "notas", label: "Captura de notas", icon: ClipboardList },
    { id: "asistencia", label: "Asistencia", icon: CalendarCheck },
  ];

  return (
    <main className="space-y-6">
      <section className="rounded-[28px] border border-line bg-surface-raised p-6 shadow-sm md:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#2E5587]">Panel docente</p>
        <h1 className="mt-2 font-serif text-3xl font-black text-ink md:text-4xl">
          Hola, {data.docente.nombre}
        </h1>
        <p className="mt-1 text-sm text-ink-subtle">
          {data.docente.especialidad ? `${data.docente.especialidad} · ` : ""}
          {data.docente.correoElectronico}
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface-sunken p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Grupos</p>
            <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{data.resumen.grupos}</p>
          </div>
          <div className="rounded-2xl bg-surface-sunken p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Estudiantes</p>
            <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{data.resumen.estudiantes}</p>
          </div>
          <div className="rounded-2xl bg-surface-sunken p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-ink-subtle">Notas registradas</p>
            <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{data.resumen.notas}</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-[#1E3A5F] text-white"
                  : "border border-line bg-surface-raised text-ink-muted hover:border-[#1E3A5F]/40"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "grupos" && (
        <section className="space-y-4">
          {data.grupos.length === 0 && (
            <div className="elc-card border-dashed p-8 text-center text-ink-faint">
              Todavía no tienes grupos asignados. Pide a administración que te asigne uno.
            </div>
          )}
          {data.grupos.map((g) => (
            <article key={g.id} className="elc-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1E3A5F] px-5 py-4 text-white">
                <div className="flex items-center gap-2">
                  <BookOpenText className="h-5 w-5 text-[#F4C430]" aria-hidden="true" />
                  <h2 className="font-serif text-lg font-bold">{g.nombre}</h2>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-semibold">{g.nivel}</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-semibold">{g.turno}</span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-semibold">
                    {g.estudianteCount} estudiante{g.estudianteCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
              <div className="p-5">
                {g.estudiantes.length === 0 ? (
                  <p className="text-sm text-ink-faint">Sin estudiantes activos en este grupo.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-surface-sunken text-left">
                        <tr>
                          <th scope="col" className="p-2">#</th>
                          <th scope="col" className="p-2">Estudiante</th>
                          <th scope="col" className="p-2">Matrícula</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.estudiantes.map((e, i) => (
                          <tr key={e.id} className="border-t border-line">
                            <td className="p-2 text-ink-faint">{i + 1}</td>
                            <td className="p-2 font-medium">{e.nombre}</td>
                            <td className="p-2 font-mono text-xs text-ink-subtle">{e.numeroMatricula}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === "notas" && (
        <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <article className="elc-card p-6">
            <h2 className="font-serif text-xl font-bold text-[#1E3A5F]">Registrar nota</h2>
            <p className="mt-1 text-sm text-ink-subtle">Solo puedes registrar notas para estudiantes de tus grupos.</p>
            {data.estudiantes.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line p-4 text-sm text-ink-faint">
                No tienes estudiantes asignados. Pide a administración que asigne estudiantes a tus grupos.
              </p>
            ) : (
              <form onSubmit={handleCrearNota} className="mt-4 space-y-3">
                <label className="block text-sm">
                  Estudiante <span className="text-red-500">*</span>
                  <select
                    value={estudianteId}
                    onChange={(e) => setEstudianteId(e.target.value)}
                    className={inputCls}
                    required
                  >
                    <option value="">Seleccionar estudiante</option>
                    {data.estudiantes.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre} — {e.numeroMatricula}
                        {e.grupo ? ` (${e.grupo})` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    Periodo <span className="text-red-500">*</span>
                    <input
                      value={periodo}
                      onChange={(e) => setPeriodo(e.target.value)}
                      placeholder="Ej. 2026 - I"
                      maxLength={60}
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="block text-sm">
                    Tipo de periodo <span className="text-red-500">*</span>
                    <select
                      value={tipoPeriodo}
                      onChange={(e) => setTipoPeriodo(e.target.value)}
                      className={inputCls}
                    >
                      {TIPOS_PERIODO.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    Unidad <span className="text-red-500">*</span>
                    <input
                      value={unidad}
                      onChange={(e) => setUnidad(e.target.value)}
                      placeholder="Ej. Unidad 1"
                      maxLength={80}
                      className={inputCls}
                      required
                    />
                  </label>
                  <label className="block text-sm">
                    Calificación (0-100) <span className="text-red-500">*</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={calificacion}
                      onChange={(e) => setCalificacion(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </label>
                </div>

                <label className="block text-sm">
                  Descripción <span className="text-red-500">*</span>
                  <input
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    placeholder="Ej. Examen parcial"
                    maxLength={200}
                    className={inputCls}
                    required
                  />
                </label>

                <label className="block text-sm">
                  Observaciones
                  <textarea
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    rows={2}
                    maxLength={300}
                    className={inputCls}
                  />
                </label>

                <Button type="submit" loading={savingNota} className="w-full">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Guardar nota
                </Button>
              </form>
            )}
          </article>

          <article className="elc-card p-6">
            <h2 className="font-serif text-xl font-bold text-[#1E3A5F]">Últimas notas</h2>
            {data.notas.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line p-4 text-sm text-ink-faint">
                Aún no has registrado notas.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-sunken text-left">
                    <tr>
                      <th scope="col" className="p-2">Fecha</th>
                      <th scope="col" className="p-2">Estudiante</th>
                      <th scope="col" className="p-2">Periodo</th>
                      <th scope="col" className="p-2">Unidad</th>
                      <th scope="col" className="p-2">Descripción</th>
                      <th scope="col" className="p-2 text-right">Nota</th>
                      <th scope="col" className="p-2">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.notas.map((n) => (
                      <tr key={n.id} className="border-t border-line">
                        <td className="whitespace-nowrap p-2">{formatDate(n.fechaRegistro)}</td>
                        <td className="p-2">{n.estudiante.nombre}</td>
                        <td className="whitespace-nowrap p-2">
                          {n.periodo}
                          <span className="block text-xs text-ink-faint">{n.tipoPeriodo}</span>
                        </td>
                        <td className="p-2">{n.unidad}</td>
                        <td className="p-2">{n.descripcion}</td>
                        <td className="p-2 text-right font-semibold">
                          {n.calificacion.toFixed(2)}{" "}
                          <span className="text-xs text-ink-faint">({n.escalaLetras})</span>
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            onClick={() => handleEliminarNota(n)}
                            aria-label={`Eliminar nota de ${n.estudiante.nombre}`}
                            className="inline-flex items-center gap-1 text-xs text-red-700 underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </section>
      )}

      {tab === "asistencia" && (
        <section className="space-y-4">
          <div className="elc-card grid gap-4 p-5 sm:grid-cols-2">
            <label className="block text-sm">
              Grupo
              <select
                value={grupoAsistEfectivo}
                onChange={(e) => setGrupoAsist(e.target.value)}
                className={inputCls}
              >
                {data.grupos.length === 0 && <option value="">Sin grupos asignados</option>}
                {data.grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nombre} ({g.nivel} - {g.turno})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Fecha
              <input
                type="date"
                value={fechaAsist}
                onChange={(e) => setFechaAsist(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          {!grupoAsistEfectivo || !fechaAsist ? (
            <div className="elc-card border-dashed p-8 text-center text-ink-faint">
              Selecciona un grupo y una fecha para registrar la asistencia.
            </div>
          ) : asistLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-ink-subtle">
              <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando lista...
            </div>
          ) : asistActual?.error ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
              {asistActual.error}
            </div>
          ) : asistActual && asistActual.registros.length === 0 ? (
            <div className="elc-card border-dashed p-8 text-center text-ink-faint">
              Este grupo no tiene estudiantes activos.
            </div>
          ) : asistActual ? (
            <div className="elc-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-sunken px-5 py-3">
                <div>
                  <p className="font-semibold text-ink">{asistActual.grupo.nombre}</p>
                  <p className="text-xs text-ink-subtle">{formatDate(asistActual.fecha)}</p>
                </div>
                <Button onClick={handleGuardarAsistencia} loading={savingAsist}>
                  Guardar asistencia
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-sunken text-left">
                    <tr>
                      <th scope="col" className="p-3">#</th>
                      <th scope="col" className="p-3">Estudiante</th>
                      <th scope="col" className="p-3">Matrícula</th>
                      <th scope="col" className="p-3">Estado</th>
                      <th scope="col" className="p-3">Observación</th>
                      <th scope="col" className="p-3">Guardada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asistActual.registros.map((r, i) => {
                      const edit = edits[r.estudianteId] ?? { estado: r.estado, observacion: r.observacion };
                      return (
                        <tr key={r.estudianteId} className="border-t border-line">
                          <td className="p-3 text-ink-faint">{i + 1}</td>
                          <td className="p-3 font-medium">{r.nombre}</td>
                          <td className="p-3 font-mono text-xs text-ink-subtle">{r.numeroMatricula}</td>
                          <td className="p-3">
                            <select
                              value={edit.estado}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [r.estudianteId]: { ...edit, estado: e.target.value },
                                }))
                              }
                              aria-label={`Estado de ${r.nombre}`}
                              className="rounded-lg border border-line px-2 py-1.5 text-sm"
                            >
                              {ESTADOS_ASISTENCIA.map((st) => (
                                <option key={st} value={st}>{ESTADO_LABEL[st]}</option>
                              ))}
                            </select>
                          </td>
                          <td className="p-3">
                            <input
                              value={edit.observacion}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [r.estudianteId]: { ...edit, observacion: e.target.value },
                                }))
                              }
                              placeholder="Opcional"
                              maxLength={200}
                              aria-label={`Observación de ${r.nombre}`}
                              className="w-full min-w-[10rem] rounded-lg border border-line px-2 py-1.5 text-sm"
                            />
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                                r.guardada ? ESTADO_BADGE[r.estado] : "bg-surface-muted text-ink-subtle"
                              }`}
                            >
                              {r.guardada ? "Sí" : "No"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}
