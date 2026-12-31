"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { confirmAction } from "@/lib/confirm";
import { formatDate, formatMoney } from "@/lib/format";
import { DEFAULT_TARIFA_SEMANAL, fetchTarifaSemanal } from "@/lib/tarifa";
import { getSaturdaysInRange, MESES } from "@/lib/saturdays";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Pagination } from "@/components/ui/Pagination";
import { usePagination } from "@/hooks/usePagination";
import { StepWizard } from "@/components/ui/StepWizard";
import { useAuth } from "@/lib/auth-context";

interface Estudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
}

interface LibroOpcion {
  id: string;
  titulo: string;
  autor: string | null;
  formato: string;
}

interface Pago {
  id: string;
  recibo: string;
  estudianteId: string;
  estudiante: { id: string; nombre: string; numeroMatricula: string };
  tipoPago: string;
  libroId?: string | null;
  libro?: { id: string; titulo: string; formato: string } | null;
  concepto: string;
  mes: number | null;
  anio: number | null;
  monto: string;
  montoPagado: string;
  saldo: string;
  estadoPago: string;
  metodoPago: string;
  fechaInicio?: string | null;
  fechaPago: string | null;
  fechaVencimiento: string;
  observaciones: string | null;
  registradoPor: { nombre: string } | null;
  createdAt: string;
}

interface VerificacionPago {
  pagosExistentes: Pago[];
  totalPagadoSemanal: number;
  tieneMensual: boolean;
  tieneSemanal: boolean;
  montoSugerido: number | null;
  advertencia: string | null;
}

const defaultForm = {
  estudianteId: "",
  tipoPago: "MENSUAL",
  libroId: "",
  concepto: "",
  mes: new Date().getMonth() + 1,
  anio: new Date().getFullYear(),
  monto: "",
  montoPagado: "",
  saldo: "0",
  estadoPago: "PENDIENTE",
  metodoPago: "EFECTIVO",
  fechaPago: new Date().toISOString().slice(0, 10),
  fechaVencimiento: "",
  observaciones: "",
};

type FormData = typeof defaultForm;

function getSaturdaysOfMonth(mes: number, anio: number): Date[] {
  const start = new Date(anio, mes - 1, 1);
  const end = new Date(anio, mes, 0, 23, 59, 59);
  return getSaturdaysInRange(start, end);
}

function formatDateShort(d: Date): string {
  const dias = ["Dom", "Lun", "Mar", "Mier", "Jue", "Vier", "Sab"];
  return `${dias[d.getDay()]} ${d.getDate()}`;
}

const STEPS = [
  { label: "Estudiante" },
  { label: "Tipo y periodo" },
  { label: "Montos" },
  { label: "Detalles" },
];

export default function PagosPage() {
  const { user } = useAuth();
  // Los docentes registran y editan pagos de sus estudiantes; eliminar
  // recibos sigue siendo exclusivo del administrador.
  const esAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [libros, setLibros] = useState<LibroOpcion[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormData>(defaultForm);
  const [submitting, setSubmitting] = useState(false);
  const [verificacion, setVerificacion] = useState<VerificacionPago | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [busquedaEstudiante, setBusquedaEstudiante] = useState("");
  const [busquedaPago, setBusquedaPago] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedSaturdays, setSelectedSaturdays] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);
  // Tarifa semanal vigente: la define Configuracion en el panel
  // (ConfiguracionGeneral.tarifaSemanal) con respaldo 125.
  const [tarifaSemanal, setTarifaSemanal] = useState(DEFAULT_TARIFA_SEMANAL);

  useEffect(() => {
    let cancelled = false;
    fetchTarifaSemanal().then((value) => {
      if (!cancelled) setTarifaSemanal(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const estudiantesFiltrados = useMemo(() => {
    const q = busquedaEstudiante.trim().toLowerCase();
    if (!q) return estudiantes;
    return estudiantes.filter(
      (e) =>
        e.nombre.toLowerCase().includes(q) ||
        e.numeroMatricula.toLowerCase().includes(q)
    );
  }, [estudiantes, busquedaEstudiante]);

  const pagosFiltrados = useMemo(() => {
    const q = busquedaPago.trim().toLowerCase();
    if (!q) return pagos;
    return pagos.filter((p) =>
      [
        p.recibo,
        p.estudiante?.nombre ?? "",
        p.estudiante?.numeroMatricula ?? "",
        p.concepto,
        p.estadoPago,
        p.metodoPago,
      ].some((v) => v.toLowerCase().includes(q))
    );
  }, [pagos, busquedaPago]);
  const { page, setPage, pageItems, totalItems, pageSize } = usePagination(pagosFiltrados, 10);

  const pagosSemanalesDelMes = verificacion?.pagosExistentes.filter((p) => p.tipoPago === "SEMANAL" && p.estadoPago !== "PENDIENTE") ?? [];

  function getPaidSaturdayKey(pago: Pago): string | null {
    if (pago.fechaInicio) return new Date(pago.fechaInicio).toISOString().slice(0, 10);
    const match = pago.concepto.match(/Sabado\s+(\d+)\s+de\s+.+\s+(\d{4})/i);
    if (!match || !form.mes) return null;
    const day = Number(match[1]);
    const monthIndex = form.mes - 1;
    return new Date(Number(match[2]), monthIndex, day).toISOString().slice(0, 10);
  }

  const paidSaturdayKeys = new Set(
    pagosSemanalesDelMes
      .map(getPaidSaturdayKey)
      .filter((value): value is string => Boolean(value))
  );

  const saturdays = form.mes && form.anio ? getSaturdaysOfMonth(form.mes, form.anio) : [];

  useEffect(() => {
    // Solo en alta: al editar se respetan los montos y el estado
    // originales del pago (antes el auto-relleno convertía cualquier
    // pago editado a PAGADO y pisaba su monto).
    if (editingId) return;
    const timer = setTimeout(() => {
      if (form.tipoPago === "MENSUAL" && form.mes && form.anio) {
        const total = saturdays.length * tarifaSemanal;
        setForm((prev) => ({
          ...prev,
          monto: String(total),
          montoPagado: String(total),
          saldo: "0",
          estadoPago: "PAGADO",
        }));
      }

      if (form.tipoPago === "SEMANAL") {
        setForm((prev) => ({
          ...prev,
          monto: String(tarifaSemanal),
          montoPagado: String(tarifaSemanal),
          saldo: "0",
          estadoPago: "PAGADO",
        }));
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [form.tipoPago, form.mes, form.anio, saturdays.length, editingId, tarifaSemanal]);

  useEffect(() => {
    Promise.all([
      api<{ pagos: Pago[] }>("/pagos"),
      api<{ estudiantes: Estudiante[] }>("/estudiantes"),
      api<{ libros: LibroOpcion[] }>("/libros"),
    ])
      .then(([pagosData, estudiantesData, librosData]) => {
        setPagos(pagosData.pagos);
        setEstudiantes(estudiantesData.estudiantes);
        setLibros(librosData.libros);
      })
      .catch(() => toast.error("Error al cargar datos"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!form.estudianteId || !form.mes || !form.anio || editingId || form.tipoPago === "LIBRO") {
        setVerificacion(null);
        return;
      }
      let cancelled = false;
      setVerificando(true);
      api<VerificacionPago>(
        `/pagos/verificar?estudianteId=${form.estudianteId}&mes=${form.mes}&anio=${form.anio}&tipoPago=${form.tipoPago}`
      ).then((data) => {
        if (!cancelled) {
          setVerificacion(data);
          if (form.tipoPago === "MENSUAL" && data.montoSugerido && data.montoSugerido > 0) {
            setForm((prev) => ({ ...prev, montoPagado: String(data.montoSugerido) }));
          }
        }
      }).catch(() => {
        if (!cancelled) setVerificacion(null);
      }).finally(() => {
        if (!cancelled) setVerificando(false);
      });
      return () => { cancelled = true; };
    }, 0);

    return () => clearTimeout(timer);
  }, [form.estudianteId, form.mes, form.anio, form.tipoPago, editingId]);

  const montoPorSabado = parseFloat(form.monto) || 0;
  const satsSeleccionados = selectedSaturdays.size;
  const totalCalculado = satsSeleccionados * montoPorSabado;

  function toggleSaturday(sabadoIndex: number) {
    setSelectedSaturdays((prev) => {
      const next = new Set(prev);
      if (next.has(sabadoIndex)) {
        next.delete(sabadoIndex);
      } else {
        next.add(sabadoIndex);
      }
      return next;
    });
  }

  function resetForm() {
    setForm(defaultForm);
    setEditingId(null);
    setShowForm(false);
    setVerificacion(null);
    setBusquedaEstudiante("");
    setSelectedSaturdays(new Set());
    setCurrentStep(0);
  }

  // Validación por paso: el StepWizard no avanza (ni envía) si esto
  // devuelve un mensaje.
  function validateStep(step: number): string | null {
    if (step === 0 && !form.estudianteId) return "Selecciona un estudiante";
    if (step === 1) {
      if (form.tipoPago === "LIBRO" && !form.libroId) return "Selecciona el libro vendido";
      if (!form.concepto) return "Ingresa el concepto del pago";
      if (form.tipoPago === "SEMANAL" && selectedSaturdays.size === 0) return "Selecciona al menos un sabado";
    }
    if (step === 2) {
      const monto = parseFloat(form.monto);
      const pagado = parseFloat(form.montoPagado || "0");
      if (!Number.isFinite(monto) || monto <= 0) return "El monto debe ser mayor a 0";
      if (Number.isFinite(pagado) && pagado < 0) return "El monto pagado no puede ser negativo";
      if (Number.isFinite(pagado) && pagado > monto) return "El monto pagado no puede superar el monto total";
    }
    if (step === 3 && !form.fechaVencimiento) return "Indica la fecha de vencimiento";
    return null;
  }

  function handleNext() {
    setCurrentStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function handlePrev() {
    setCurrentStep((s) => Math.max(s - 1, 0));
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      if (form.tipoPago === "SEMANAL" && saturdays.length > 0) {
        if (selectedSaturdays.size === 0) {
          toast.warning("Selecciona al menos un sabado para registrar el pago.");
          setSubmitting(false);
          return;
        }

        const montoIndividual = tarifaSemanal;

        const pagosData = Array.from(selectedSaturdays).map((sabadoIndex) => {
          const saturday = saturdays[sabadoIndex];
          const dayNum = saturday.getDate();
          return {
            estudianteId: form.estudianteId,
            tipoPago: "SEMANAL" as const,
            concepto: `Sabado ${dayNum} de ${MESES[form.mes - 1]} ${form.anio}`,
            mes: form.mes,
            anio: form.anio,
            monto: montoIndividual,
            montoPagado: montoIndividual,
            saldo: 0,
            estadoPago: form.estadoPago,
            metodoPago: form.metodoPago,
            fechaPago: form.fechaPago || null,
            fechaVencimiento: form.fechaVencimiento,
            observaciones: form.observaciones || null,
            numeroSemana: null,
            fechaInicio: saturday.toISOString().slice(0, 10),
            fechaFin: saturday.toISOString().slice(0, 10),
          };
        });

        if (editingId) {
          toast.warning("No se puede editar un pago semanal multiple. Use la opcion de pago unico.");
          setSubmitting(false);
          return;
        }

        const data = await api<{ pagos: Pago[] }>("/pagos/batch", {
          method: "POST",
          body: JSON.stringify({ pagos: pagosData }),
        });
        setPagos((prev) => [...data.pagos, ...prev]);
        resetForm();
        toast.success(editingId ? "Pago actualizado" : "Pagos registrados");
      } else {
        // Respetar lo que el usuario cargó/leyó en el formulario en vez
        // de recomputar siempre desde sábado×125 (en edición pisaba el
        // monto original; un "Monto pagado" parcial se ignoraba).
        const parsedMonto = parseFloat(form.monto);
        const parsedPagado = parseFloat(form.montoPagado);
        const monto = Number.isFinite(parsedMonto)
          ? parsedMonto
          : form.tipoPago === "MENSUAL"
            ? saturdays.length * tarifaSemanal
            : tarifaSemanal;
        const montoPagado = Number.isFinite(parsedPagado)
          ? Math.max(0, parsedPagado)
          : form.tipoPago === "MENSUAL"
            ? saturdays.length * tarifaSemanal
            : tarifaSemanal;
        const saldo = Math.max(0, monto - montoPagado);

        const body = {
          estudianteId: form.estudianteId,
          tipoPago: form.tipoPago,
          ...(form.tipoPago === "LIBRO" && { libroId: form.libroId }),
          concepto: form.concepto,
          mes: form.tipoPago === "LIBRO" ? null : form.mes,
          anio: form.tipoPago === "LIBRO" ? null : form.anio,
          monto,
          montoPagado,
          saldo: saldo >= 0 ? saldo : 0,
          estadoPago: form.estadoPago,
          metodoPago: form.metodoPago,
          fechaPago: form.fechaPago || null,
          fechaVencimiento: form.fechaVencimiento,
          observaciones: form.observaciones || null,
        };

        if (editingId) {
          const data = await api<{ pago: Pago }>(`/pagos/${editingId}`, {
            method: "PUT",
            body: JSON.stringify(body),
          });
          setPagos((prev) => prev.map((p) => (p.id === editingId ? data.pago : p)));
        } else {
          const data = await api<{ pago: Pago }>("/pagos", {
            method: "POST",
            body: JSON.stringify(body),
          });
          setPagos((prev) => [data.pago, ...prev]);
        }
        resetForm();
        toast.success(editingId ? "Pago actualizado" : "Pago registrado");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar pago");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEdit(p: Pago) {
    setForm({
      estudianteId: p.estudianteId,
      tipoPago: p.tipoPago,
      libroId: p.libroId ?? p.libro?.id ?? "",
      concepto: p.concepto,
      mes: p.mes ?? new Date().getMonth() + 1,
      anio: p.anio ?? new Date().getFullYear(),
      monto: p.monto,
      montoPagado: p.montoPagado,
      saldo: p.saldo,
      estadoPago: p.estadoPago as FormData["estadoPago"],
      metodoPago: p.metodoPago as FormData["metodoPago"],
      fechaPago: p.fechaPago ? p.fechaPago.slice(0, 10) : "",
      fechaVencimiento: p.fechaVencimiento.slice(0, 10),
      observaciones: p.observaciones ?? "",
    });
    setEditingId(p.id);
    setShowForm(true);
    setCurrentStep(0);
  }

  async function handleDelete(id: string) {
    if (!(await confirmAction("¿Eliminar este pago? Esta acción no se puede deshacer.", "Eliminar pago"))) return;
    try {
      await api(`/pagos/${id}`, { method: "DELETE" });
      setPagos((prev) => prev.filter((p) => p.id !== id));
      toast.success("Pago eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al eliminar pago");
    }
  }

  const estadoColors: Record<string, string> = {
    PAGADO: "bg-green-100 text-green-800",
    PENDIENTE: "bg-yellow-100 text-yellow-800",
    PARCIAL: "bg-blue-100 text-blue-800",
    VENCIDO: "bg-red-100 text-red-800",
  };

  const selectedStudent = estudiantes.find((e) => e.id === form.estudianteId);

  return (
    <main>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Gestión de pagos</h1>
          <p className="mt-1 text-sm text-slate-500">Registro de pagos mensuales y semanales por estudiante</p>
        </div>
        <Button variant="accent" onClick={() => { setShowForm(true); setEditingId(null); setForm(defaultForm); setVerificacion(null); setBusquedaEstudiante(""); setSelectedSaturdays(new Set()); setCurrentStep(0); }}>
          Registrar pago
        </Button>
      </div>

      {showForm && (
        <StepWizard
          currentStep={currentStep}
          steps={STEPS}
          onPrev={handlePrev}
          onNext={handleNext}
          onFinalSubmit={handleSubmit}
          isFirst={currentStep === 0}
          isLast={currentStep === STEPS.length - 1}
          submitting={submitting}
          submitLabel={editingId ? "Actualizar pago" : "Guardar pago"}
          title={editingId ? "Editar pago" : "Registrar pago"}
          onClose={resetForm}
          validateStep={validateStep}
        >
          {/* Step 1: Estudiante */}
          {currentStep === 0 && (
            <div className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Buscar estudiante <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={busquedaEstudiante}
                  onChange={(e) => {
                    setBusquedaEstudiante(e.target.value);
                    setShowDropdown(true);
                    if (form.estudianteId) setForm({ ...form, estudianteId: "" });
                  }}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                  placeholder="Buscar por nombre o matricula..."
                />
                {selectedStudent && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-green-700 font-semibold">
                    {selectedStudent.nombre} ({selectedStudent.numeroMatricula})
                  </span>
                )}
                {showDropdown && busquedaEstudiante && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
                    {estudiantesFiltrados.length === 0 ? (
                      <div className="p-2 text-sm text-slate-400">Sin resultados</div>
                    ) : (
                      estudiantesFiltrados.map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onMouseDown={() => {
                            setForm({ ...form, estudianteId: e.id });
                            setBusquedaEstudiante(`${e.nombre} (${e.numeroMatricula})`);
                            setShowDropdown(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-sm hover:bg-slate-100 ${form.estudianteId === e.id ? "bg-slate-100 font-semibold" : ""}`}
                        >
                          {e.nombre} <span className="font-mono text-xs text-slate-400">{e.numeroMatricula}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {verificando && (
                <p className="text-sm text-slate-500">Verificando pagos existentes...</p>
              )}

              {verificacion?.advertencia && !editingId && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                  {verificacion.advertencia}
                  {verificacion.pagosExistentes.length > 0 && (
                    <ul className="mt-2 list-disc pl-4">
                      {verificacion.pagosExistentes.filter((p) => p.estadoPago !== "PENDIENTE").map((p) => (
                        <li key={p.id}>{p.concepto} - {formatMoney(p.montoPagado)} ({p.tipoPago === "MENSUAL" ? "Mensual" : "Semanal"})</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Tipo y periodo */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="flex items-center gap-1">Tipo de pago <span className="text-red-500">*</span></span>
                  <select
                    value={form.tipoPago}
                    onChange={(e) => {
                      const tipo = e.target.value;
                      setForm({
                        ...form,
                        tipoPago: tipo,
                        libroId: tipo === "LIBRO" ? form.libroId : "",
                        concepto: tipo === "LIBRO" ? "" : form.concepto,
                      });
                      setSelectedSaturdays(new Set());
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                  >
                    <option value="MENSUAL">Mensual</option>
                    <option value="SEMANAL">Semanal</option>
                    <option value="LIBRO">Libro</option>
                  </select>
                </label>

                <label className="block text-sm">
                  <span className="flex items-center gap-1">Concepto <span className="text-red-500">*</span></span>
                  <input
                    value={form.concepto}
                    onChange={(e) => setForm({ ...form, concepto: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                    placeholder={form.tipoPago === "LIBRO" ? "Ej: Venta de libro American English File 1" : "Ej: Mensualidad Mayo 2026"}
                    required
                  />
                </label>

                {form.tipoPago === "LIBRO" ? (
                  <label className="block text-sm sm:col-span-2">
                    <span className="flex items-center gap-1">Libro <span className="text-red-500">*</span></span>
                    <select
                      value={form.libroId}
                      onChange={(e) => {
                        const libroId = e.target.value;
                        const libro = libros.find((l) => l.id === libroId);
                        setForm({
                          ...form,
                          libroId,
                          concepto: libro ? `Venta de libro: ${libro.titulo}` : form.concepto,
                        });
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                      required
                    >
                      <option value="">Seleccionar libro</option>
                      {libros.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.titulo} ({l.formato})
                        </option>
                      ))}
                    </select>
                    {libros.length === 0 && (
                      <p className="mt-1 text-xs text-amber-700">
                        No hay libros activos. Agrega uno en la seccion Libros.
                      </p>
                    )}
                  </label>
                ) : (
                  <>
                    <label className="block text-sm">
                      <span className="flex items-center gap-1">Mes <span className="text-red-500">*</span></span>
                      <select
                        value={form.mes}
                        onChange={(e) => {
                          setForm({ ...form, mes: parseInt(e.target.value) });
                          setSelectedSaturdays(new Set());
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                      >
                        {["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                          "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
                        ].map((m, i) => (
                          <option key={i + 1} value={i + 1}>{m}</option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-sm">
                      <span className="flex items-center gap-1">Ano <span className="text-red-500">*</span></span>
                      <input
                        type="number"
                        value={form.anio}
                        onChange={(e) => {
                          setForm({ ...form, anio: parseInt(e.target.value) });
                          setSelectedSaturdays(new Set());
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                        min={2020}
                        max={2030}
                        required
                      />
                    </label>
                  </>
                )}
              </div>

              {form.tipoPago === "SEMANAL" && saturdays.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Selecciona los sabados a pagar ({MESES[form.mes - 1]} {form.anio})
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {saturdays.map((sat, i) => {
                      const saturdayKey = sat.toISOString().slice(0, 10);
                      const yaPagado = paidSaturdayKeys.has(saturdayKey);
                      return (
                        <label
                          key={i}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                            selectedSaturdays.has(i)
                              ? "border-green-500 bg-green-50"
                              : yaPagado
                                ? "border-slate-200 bg-slate-100 text-slate-400"
                                : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSaturdays.has(i)}
                            disabled={!!yaPagado}
                            onChange={() => toggleSaturday(i)}
                            className="accent-green-700"
                          />
                          {formatDateShort(sat)}
                          {yaPagado && <span className="ml-auto text-xs text-green-600">Pagado</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Montos */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="flex items-center gap-1">{form.tipoPago === "SEMANAL" ? "Monto por sabado (C$)" : "Monto total (C$)"} <span className="text-red-500">*</span></span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.monto}
                    onChange={(e) => setForm({ ...form, monto: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                    placeholder="0.00"
                    required
                    readOnly={form.tipoPago === "MENSUAL"}
                  />
                </label>

                <label className="block text-sm">
                  <span className="flex items-center gap-1">{form.tipoPago === "SEMANAL" ? "Total a pagar (C$)" : "Monto pagado (C$)"} <span className="text-red-500">*</span></span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.tipoPago === "SEMANAL" ? (totalCalculado || "").toString() : form.montoPagado}
                    onChange={(e) => {
                      if (form.tipoPago !== "SEMANAL") setForm({ ...form, montoPagado: e.target.value });
                    }}
                    className={`mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10 ${form.tipoPago === "SEMANAL" ? "bg-slate-50 text-slate-500" : ""}`}
                    placeholder="0.00"
                    readOnly={form.tipoPago === "SEMANAL"}
                    required
                  />
                </label>

                <label className="block text-sm sm:col-span-2">
                  <span className="flex items-center gap-1">Saldo (C$)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.tipoPago === "SEMANAL" ? "0.00" : (form.montoPagado && form.monto ? Math.max(0, parseFloat(form.monto) - parseFloat(form.montoPagado)).toFixed(2) : "0.00")}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500"
                    readOnly
                  />
                </label>
              </div>

              {form.tipoPago === "SEMANAL" && (
                <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                  <p className="font-semibold">Resumen semanal:</p>
                  <p>{selectedSaturdays.size} sabados seleccionados × {formatMoney(tarifaSemanal)} = <span className="font-bold">{formatMoney(totalCalculado)}</span></p>
                </div>
              )}
            </div>
          )}

          {/* Step 4: Detalles */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="flex items-center gap-1">Estado <span className="text-red-500">*</span></span>
                  <select
                    value={form.estadoPago}
                    onChange={(e) => setForm({ ...form, estadoPago: e.target.value as FormData["estadoPago"] })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                  >
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="PAGADO">Pagado</option>
                    <option value="PARCIAL">Parcial</option>
                    <option value="VENCIDO">Vencido</option>
                  </select>
                </label>

                <label className="block text-sm">
                  <span className="flex items-center gap-1">Metodo de pago <span className="text-red-500">*</span></span>
                  <select
                    value={form.metodoPago}
                    onChange={(e) => setForm({ ...form, metodoPago: e.target.value as FormData["metodoPago"] })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </label>

                <label className="block text-sm">
                  <span className="flex items-center gap-1">Fecha de pago</span>
                  <input
                    type="date"
                    value={form.fechaPago}
                    onChange={(e) => setForm({ ...form, fechaPago: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                  />
                </label>

                <label className="block text-sm">
                  <span className="flex items-center gap-1">Fecha de vencimiento <span className="text-red-500">*</span></span>
                  <input
                    type="date"
                    value={form.fechaVencimiento}
                    onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                    required
                  />
                </label>

                <label className="block text-sm sm:col-span-2">
                  <span className="flex items-center gap-1">Observaciones</span>
                  <textarea
                    value={form.observaciones}
                    onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                    className="mt-1 w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/10"
                    rows={3}
                    placeholder="Notas adicionales (opcional)"
                  />
                </label>
              </div>
            </div>
          )}
        </StepWizard>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm">
          <SearchInput
            value={busquedaPago}
            onChange={(v) => {
              setBusquedaPago(v);
              setPage(1);
            }}
            label="Buscar pago"
            placeholder="Buscar por recibo, estudiante, concepto o estado..."
          />
        </div>
        <span className="text-xs font-medium text-slate-400">
          {totalItems} pago{totalItems === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="mt-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A5F]" />
        </div>
      ) : (
      <div className="elc-card mt-6 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-3">Recibo</th>
                <th scope="col" className="p-3">Estudiante</th>
                <th scope="col" className="p-3">Concepto</th>
                <th scope="col" className="p-3">Monto</th>
                <th scope="col" className="p-3">Pagado</th>
                <th scope="col" className="p-3">Saldo</th>
                <th scope="col" className="p-3">Estado</th>
                <th scope="col" className="p-3">Método</th>
                <th scope="col" className="p-3">Fecha</th>
                <th scope="col" className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.id} className="border-t border-slate-200">
                  <td className="p-3 font-mono text-xs">{p.recibo}</td>
                  <td className="p-3">{p.estudiante?.nombre ?? "-"}</td>
                  <td className="p-3">
                    {p.concepto}
                    {p.tipoPago === "LIBRO" && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Libro
                      </span>
                    )}
                  </td>
                  <td className="p-3">{formatMoney(p.monto)}</td>
                  <td className="p-3">{formatMoney(p.montoPagado)}</td>
                  <td className="p-3">{formatMoney(p.saldo)}</td>
                  <td className="p-3">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${estadoColors[p.estadoPago] ?? "bg-slate-100 text-slate-800"}`}>
                      {p.estadoPago}
                    </span>
                  </td>
                  <td className="p-3 text-xs">{p.metodoPago}</td>
                  <td className="p-3 text-xs">{formatDate(p.fechaPago)}</td>
                  <td className="p-3">
                    <div className="flex gap-3">
                      <button onClick={() => handleEdit(p)} className="text-sm font-medium text-[#1E3A5F] underline-offset-2 hover:underline">Editar</button>
                      {esAdmin && (
                        <button onClick={() => handleDelete(p.id)} className="text-sm font-medium text-red-700 underline-offset-2 hover:underline">Eliminar</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pagosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-6 text-center text-slate-400">
                    {pagos.length === 0 ? "No hay pagos registrados" : "Sin resultados para la búsqueda"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} />
      </div>
      )}
    </main>
  );
}
