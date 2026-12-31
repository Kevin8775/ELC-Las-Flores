import { Router, type Request } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getTarifaSemanal } from "../lib/tarifa";
import {
  docenteDelUsuario,
  estudianteEsDelDocente,
  estudiantesDelDocente,
} from "../lib/docente";

export const pagosRouter = Router();

pagosRouter.use(requireAuth);

// Administradores y docentes: el docente solo opera sobre estudiantes de sus
// grupos (se valida en cada handler con alcanceDocente). Eliminar pagos sigue
// siendo exclusivo del admin.
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");
const staffOnly = requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE");

type ScopeDocente = { docenteId: string | null } | { error: string };

/** Perfil docente del usuario autenticado cuando su rol es DOCENTE. */
async function alcanceDocente(req: Request): Promise<ScopeDocente> {
  if (req.user!.role !== "DOCENTE") return { docenteId: null };
  const propio = await docenteDelUsuario(req.user!.id);
  if (!propio) return { error: "Tu cuenta no está vinculada a un perfil docente" };
  return { docenteId: propio };
}

const ERROR_ESTUDIANTE_AJENO = "El estudiante no pertenece a tus grupos";

// Nunca devolver el User completo: incluiría passwordHash.
const userSelect = { id: true, nombre: true, email: true, role: true } as const;

const createPagoSchema = z.object({
  estudianteId: z.string().min(1),
  tipoPago: z.enum(["MENSUAL", "SEMANAL", "LIBRO"]),
  concepto: z.string().min(1),
  mes: z.number().int().min(1).max(12).optional().nullable(),
  anio: z.number().int().optional().nullable(),
  numeroSemana: z.number().int().optional().nullable(),
  fechaInicio: z.string().optional().nullable(),
  fechaFin: z.string().optional().nullable(),
  monto: z.number().positive(),
  montoPagado: z.number().min(0),
  saldo: z.number().min(0),
  estadoPago: z.enum(["PAGADO", "PENDIENTE", "PARCIAL", "VENCIDO"]),
  metodoPago: z.enum(["EFECTIVO", "TRANSFERENCIA", "OTRO"]),
  fechaPago: z.string().optional().nullable(),
  fechaVencimiento: z.string().min(1),
  observaciones: z.string().optional().nullable(),
  // Solo para ventas de libros (tipoPago = LIBRO).
  libroId: z.string().optional().nullable(),
});

type DbClient = Prisma.TransactionClient | typeof prisma;

/** Valida que un pago LIBRO apunte a un libro existente y activo. */
async function buscarLibroActivo(libroId: string | null | undefined, client: DbClient = prisma) {
  if (!libroId) return { error: "Selecciona un libro para el pago" as const };
  const libro = await client.libro.findFirst({
    where: { id: libroId, estado: "ACTIVO" },
    select: { id: true, titulo: true },
  });
  if (!libro) return { error: "Libro no encontrado o inactivo" as const };
  return { libro };
}

/** Normaliza los montos de una venta de libro (sin reglas de tarifa). */
function normalizarVentaLibro(data: {
  monto: number;
  montoPagado: number;
  estadoPago: "PAGADO" | "PENDIENTE" | "PARCIAL" | "VENCIDO";
}) {
  const pendiente = data.estadoPago === "PENDIENTE";
  const monto = data.monto;
  const montoPagado = pendiente
    ? 0
    : Math.min(Math.max(0, toNumber(data.montoPagado)), monto);
  const saldo = Math.max(0, monto - montoPagado);
  const estadoPago: "PAGADO" | "PENDIENTE" | "PARCIAL" | "VENCIDO" = pendiente
    ? "PENDIENTE"
    : saldo <= 0 && montoPagado > 0
      ? "PAGADO"
      : data.estadoPago === "PAGADO"
        ? "PARCIAL"
        : data.estadoPago;
  return { monto, montoPagado, saldo, estadoPago };
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function getSaturdaysInMonth(mes: number, anio: number): number {
  const start = new Date(anio, mes - 1, 1);
  const end = new Date(anio, mes, 0, 23, 59, 59);
  let count = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 6) count += 1;
  }
  return count;
}

function toNumber(value: number | string | undefined): number {
  const n = typeof value === "string" ? parseFloat(value) : value;
  return Number.isFinite(n) ? (n as number) : 0;
}

// Acepta el cliente transaccional para poder generar el recibo dentro
// de un $transaction (el recibo es único en la tabla).
async function generarRecibo(client: Prisma.TransactionClient | typeof prisma = prisma): Promise<string> {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `REC-${year}-${month}-`;
  const last = await client.pago.findFirst({
    where: { recibo: { startsWith: prefix } },
    orderBy: { recibo: "desc" },
    select: { recibo: true },
  });
  const seq = last ? String(Number(last.recibo.split("-").pop()) + 1).padStart(4, "0") : "0001";
  return `${prefix}${seq}`;
}

pagosRouter.get("/verificar", staffOnly, async (req, res) => {
  try {
    const { estudianteId, mes, anio, tipoPago } = req.query;

    if (!estudianteId || !mes || !anio) {
      return res.status(400).json({ error: "Faltan parametros: estudianteId, mes, anio" });
    }

    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });
    if (
      alcance.docenteId &&
      !(await estudianteEsDelDocente(String(estudianteId), alcance.docenteId))
    ) {
      return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
    }

    const mesNum = parseInt(mes as string);
    const anioNum = parseInt(anio as string);

    const pagosExistentes = await prisma.pago.findMany({
      where: {
        estudianteId: estudianteId as string,
        mes: mesNum,
        anio: anioNum,
      },
      orderBy: { createdAt: "asc" },
    });

    const pagosMensuales = pagosExistentes.filter((p) => p.tipoPago === "MENSUAL" && p.estadoPago !== "PENDIENTE");
    const pagosSemanales = pagosExistentes.filter((p) => p.tipoPago === "SEMANAL" && p.estadoPago !== "PENDIENTE");

    const totalPagadoSemanal = pagosSemanales.reduce((sum, p) => sum + Number(p.montoPagado), 0);
    const tieneMensual = pagosMensuales.length > 0;
    const tieneSemanal = pagosSemanales.length > 0;

    const result: Record<string, unknown> = {
      pagosExistentes,
      totalPagadoSemanal,
      tieneMensual,
      tieneSemanal,
      montoSugerido: null,
      advertencia: null,
    };

    if (tipoPago === "MENSUAL" && tieneSemanal) {
      result.montoSugerido = totalPagadoSemanal;
      result.advertencia = `El estudiante ya tiene C$${totalPagadoSemanal.toFixed(2)} pagado en ${pagosSemanales.length} pago(s) semanal(es) este mes. Al crear la mensualidad, ese monto se aplicará como abono.`;
    }

    if (tipoPago === "SEMANAL" && tieneMensual) {
      result.advertencia = "El estudiante ya tiene un pago mensual registrado este mes. No es necesario registrar pagos semanales adicionales.";
    }

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al verificar pagos" });
  }
});

pagosRouter.get("/", staffOnly, async (req, res) => {
  try {
    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });

    const where: Prisma.PagoWhereInput = alcance.docenteId
      ? { estudiante: estudiantesDelDocente(alcance.docenteId) }
      : {};

    const pagos = await prisma.pago.findMany({
      where,
      include: {
        estudiante: true,
        registradoPor: { select: userSelect },
        libro: { select: { id: true, titulo: true, formato: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ pagos });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener pagos" });
  }
});

pagosRouter.get("/:id", staffOnly, async (req, res) => {
  try {
    const pago = await prisma.pago.findUnique({
      where: { id: req.params.id },
      include: {
        estudiante: true,
        registradoPor: { select: userSelect },
        libro: { select: { id: true, titulo: true, formato: true } },
      },
    });
    if (!pago) return res.status(404).json({ error: "Pago no encontrado" });
    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });
    if (
      alcance.docenteId &&
      !(await estudianteEsDelDocente(pago.estudianteId, alcance.docenteId))
    ) {
      return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
    }
    res.json({ pago });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener pago" });
  }
});

pagosRouter.post("/", staffOnly, async (req, res) => {
  try {
    const parsed = createPagoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });
    if (
      alcance.docenteId &&
      !(await estudianteEsDelDocente(data.estudianteId, alcance.docenteId))
    ) {
      return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
    }
    // La tarifa semanal vive en ConfiguracionGeneral (respaldo 125).
    const tarifaSemanal = await getTarifaSemanal();

    // Venta de libro: apunta a un libro activo y no participa de las
    // reglas de mensualidad/semanalidad.
    if (data.tipoPago === "LIBRO") {
      const resultado = await buscarLibroActivo(data.libroId);
      if ("error" in resultado) {
        return res.status(400).json({ error: resultado.error });
      }
      data.mes = null;
      data.anio = null;
      data.numeroSemana = null;
      data.concepto = data.concepto.trim() || `Venta de libro: ${resultado.libro.titulo}`;
      Object.assign(data, normalizarVentaLibro(data));
    }

    if (data.tipoPago !== "LIBRO" && data.mes && data.anio) {
      const pagosExistentes = await prisma.pago.findMany({
        where: {
          estudianteId: data.estudianteId,
          mes: data.mes,
          anio: data.anio,
          estadoPago: { not: "PENDIENTE" },
        },
      });

      if (data.tipoPago === "MENSUAL") {
        const saturdayCount = getSaturdaysInMonth(data.mes, data.anio);
        const montoMensual = saturdayCount * tarifaSemanal;
        const abonoSemanal = pagosExistentes
          .filter((p) => p.tipoPago === "SEMANAL")
          .reduce((sum, p) => sum + Number(p.montoPagado), 0);

        // El total del mes ya cubre lo cobrado en semanas: este registro
        // solo puede llevar la parte restante. Antes se grababa el monto
        // mensual completo junto con los semanales (doble conteo en los
        // reportes).
        const disponible = Math.max(0, montoMensual - abonoSemanal);
        const declarado = Math.max(0, toNumber(data.montoPagado));

        data.monto = montoMensual;
        data.montoPagado = Math.min(declarado, disponible);
        data.saldo = Math.max(0, disponible - data.montoPagado);
        data.concepto = `Mensualidad ${MESES[data.mes - 1]} ${data.anio}`;

        // El estado se deriva de los montos, salvo VENCIDO que es un
        // juicio del usuario. Un PENDIENTE sin dinero no se convierte
        // en PAGADO.
        const pagadoTotal = data.montoPagado + abonoSemanal;
        if (data.saldo <= 0 && pagadoTotal > 0) data.estadoPago = "PAGADO";
        else if (pagadoTotal > 0 && data.estadoPago === "PENDIENTE") data.estadoPago = "PARCIAL";
        else if (data.saldo > 0 && data.estadoPago === "PAGADO") data.estadoPago = "PARCIAL";
      }

      if (data.tipoPago === "SEMANAL") {
        const tieneMensual = pagosExistentes.some((p) => p.tipoPago === "MENSUAL");
        if (tieneMensual) {
          return res.status(400).json({
            error: "El estudiante ya tiene un pago mensual registrado este mes. No puede registrar pagos semanales adicionales.",
          });
        }
        data.monto = tarifaSemanal;
        if (data.estadoPago === "PENDIENTE") {
          // Sin dinero cobrado: montoPagado debe ser 0 (antes se grababa
          // 125 aunque el estado dijera PENDIENTE).
          data.montoPagado = 0;
          data.saldo = tarifaSemanal;
        } else {
          data.montoPagado = Math.min(Math.max(0, toNumber(data.montoPagado)), tarifaSemanal);
          data.saldo = tarifaSemanal - data.montoPagado;
          if (data.saldo <= 0 && data.montoPagado > 0) data.estadoPago = "PAGADO";
          else if (data.saldo > 0 && data.estadoPago === "PAGADO") data.estadoPago = "PARCIAL";
        }
      }
    }

    const recibo = await generarRecibo();

    const pago = await prisma.pago.create({
      data: {
        estudianteId: data.estudianteId,
        tipoPago: data.tipoPago,
        concepto: data.concepto,
        mes: data.mes ?? null,
        anio: data.anio ?? null,
        numeroSemana: data.numeroSemana ?? null,
        fechaInicio: data.fechaInicio ? new Date(data.fechaInicio) : null,
        fechaFin: data.fechaFin ? new Date(data.fechaFin) : null,
        monto: data.monto,
        montoPagado: data.montoPagado,
        saldo: data.saldo,
        estadoPago: data.estadoPago,
        metodoPago: data.metodoPago,
        fechaPago: data.fechaPago ? new Date(data.fechaPago) : null,
        fechaVencimiento: new Date(data.fechaVencimiento),
        observaciones: data.observaciones ?? null,
        libroId: data.tipoPago === "LIBRO" ? data.libroId ?? null : null,
        recibo,
        registradoPorId: req.user!.id,
      },
      include: { libro: { select: { id: true, titulo: true, formato: true } } },
    });

    res.status(201).json({ pago });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al crear pago" });
  }
});

const batchPagoSchema = z.object({
  pagos: z.array(createPagoSchema).min(1).max(20),
});

pagosRouter.post("/batch", staffOnly, async (req, res) => {
  try {
    const parsed = batchPagoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });
    if (alcance.docenteId) {
      for (const data of parsed.data.pagos) {
        if (!(await estudianteEsDelDocente(data.estudianteId, alcance.docenteId))) {
          return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
        }
      }
    }

    // La tarifa semanal vive en ConfiguracionGeneral (respaldo 125); se
    // resuelve una vez para todo el lote.
    const tarifaSemanal = await getTarifaSemanal();

    // Todo o nada: si un pago falla a mitad de lote no queda un recibo
    // suelto sin su fila (y el recibo se genera dentro de la misma
    // transacción para no pisar numeraciones concurrentes).
    const results = await prisma.$transaction(async (tx) => {
      const out = [];
      const mensualCache = new Map<string, boolean>();

      for (const data of parsed.data.pagos) {
        if (data.tipoPago === "LIBRO") {
          const resultado = await buscarLibroActivo(data.libroId, tx);
          if ("error" in resultado) throw new Error(resultado.error);
          const recibo = await generarRecibo(tx);
          const montos = normalizarVentaLibro(data);
          const pago = await tx.pago.create({
            data: {
              estudianteId: data.estudianteId,
              tipoPago: "LIBRO",
              concepto: data.concepto.trim() || `Venta de libro: ${resultado.libro.titulo}`,
              mes: null,
              anio: null,
              numeroSemana: null,
              fechaInicio: null,
              fechaFin: null,
              ...montos,
              metodoPago: data.metodoPago,
              fechaPago: data.fechaPago ? new Date(data.fechaPago) : null,
              fechaVencimiento: new Date(data.fechaVencimiento),
              observaciones: data.observaciones ?? null,
              libroId: resultado.libro.id,
              recibo,
              registradoPorId: req.user!.id,
            },
          });
          out.push(pago);
          continue;
        }

        // Igual que en el alta simple: no permitir semanales cuando ya
        // existe la mensual del mes (antes el batch lo permitía y
        // generaba doble cobro).
        const key = `${data.estudianteId}-${data.mes ?? 0}-${data.anio ?? 0}`;
        let tieneMensual = mensualCache.get(key);
        if (tieneMensual === undefined) {
          tieneMensual = !!(data.mes && data.anio) && !!(await tx.pago.findFirst({
            where: {
              estudianteId: data.estudianteId,
              mes: data.mes,
              anio: data.anio,
              tipoPago: "MENSUAL",
              estadoPago: { not: "PENDIENTE" },
            },
            select: { id: true },
          }));
          mensualCache.set(key, tieneMensual);
        }
        if (tieneMensual) {
          throw new Error(
            "El estudiante ya tiene un pago mensual registrado este mes. No puede registrar pagos semanales adicionales."
          );
        }

        const recibo = await generarRecibo(tx);
        const monto = tarifaSemanal;
        const pendiente = data.estadoPago === "PENDIENTE";
        // Un pago PENDIENTE no tiene dinero cobrado: montoPagado 0.
        const montoPagado = pendiente ? 0 : Math.min(Math.max(0, toNumber(data.montoPagado)), monto);
        const saldo = monto - montoPagado;
        const estadoPago = pendiente
          ? "PENDIENTE"
          : saldo <= 0 && montoPagado > 0
            ? "PAGADO"
            : data.estadoPago === "PAGADO"
              ? "PARCIAL"
              : data.estadoPago;

        const pago = await tx.pago.create({
          data: {
            estudianteId: data.estudianteId,
            tipoPago: data.tipoPago,
            concepto: data.concepto,
            mes: data.mes ?? null,
            anio: data.anio ?? null,
            numeroSemana: data.numeroSemana ?? null,
            fechaInicio: data.fechaInicio ? new Date(data.fechaInicio) : null,
            fechaFin: data.fechaFin ? new Date(data.fechaFin) : null,
            monto,
            montoPagado,
            saldo,
            estadoPago,
            metodoPago: data.metodoPago,
            fechaPago: data.fechaPago ? new Date(data.fechaPago) : null,
            fechaVencimiento: new Date(data.fechaVencimiento),
            observaciones: data.observaciones ?? null,
            recibo,
            registradoPorId: req.user!.id,
          },
        });
        out.push(pago);
      }
      return out;
    });

    res.status(201).json({ pagos: results });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("pago mensual registrado") ||
        error.message === "Selecciona un libro para el pago" ||
        error.message === "Libro no encontrado o inactivo")
    ) {
      return res.status(400).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Error al crear pagos en lote" });
  }
});

pagosRouter.put("/:id", staffOnly, async (req, res) => {
  try {
    const existing = await prisma.pago.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: "Pago no encontrado" });

    const alcance = await alcanceDocente(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });
    if (
      alcance.docenteId &&
      !(await estudianteEsDelDocente(existing.estudianteId, alcance.docenteId))
    ) {
      return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
    }

    const parsed = createPagoSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Datos invalidos", details: parsed.error.flatten() });
    }

    const data = parsed.data;
    if (
      alcance.docenteId &&
      data.estudianteId &&
      data.estudianteId !== existing.estudianteId &&
      !(await estudianteEsDelDocente(data.estudianteId, alcance.docenteId))
    ) {
      return res.status(403).json({ error: ERROR_ESTUDIANTE_AJENO });
    }
    const tipoPagoFinal = data.tipoPago ?? existing.tipoPago;
    const libroIdFinal = data.libroId !== undefined ? data.libroId : existing.libroId;
    if (tipoPagoFinal === "LIBRO") {
      const resultado = await buscarLibroActivo(libroIdFinal);
      if ("error" in resultado) {
        return res.status(400).json({ error: resultado.error });
      }
    }
    const pago = await prisma.pago.update({
      where: { id: req.params.id },
      data: {
        ...(data.estudianteId !== undefined && { estudianteId: data.estudianteId }),
        ...(data.tipoPago !== undefined && { tipoPago: data.tipoPago }),
        ...(data.concepto !== undefined && { concepto: data.concepto }),
        ...(data.libroId !== undefined && { libroId: data.libroId }),
        ...(data.tipoPago === "LIBRO" && data.libroId === undefined && { libroId: libroIdFinal }),
        ...(data.mes !== undefined && { mes: data.mes }),
        ...(data.anio !== undefined && { anio: data.anio }),
        ...(data.numeroSemana !== undefined && { numeroSemana: data.numeroSemana }),
        ...(data.fechaInicio !== undefined && { fechaInicio: data.fechaInicio ? new Date(data.fechaInicio) : null }),
        ...(data.fechaFin !== undefined && { fechaFin: data.fechaFin ? new Date(data.fechaFin) : null }),
        ...(data.monto !== undefined && { monto: data.monto }),
        ...(data.montoPagado !== undefined && { montoPagado: data.montoPagado }),
        ...(data.saldo !== undefined && { saldo: data.saldo }),
        ...(data.estadoPago !== undefined && { estadoPago: data.estadoPago }),
        ...(data.metodoPago !== undefined && { metodoPago: data.metodoPago }),
        ...(data.fechaPago !== undefined && { fechaPago: data.fechaPago ? new Date(data.fechaPago) : null }),
        ...(data.fechaVencimiento !== undefined && { fechaVencimiento: new Date(data.fechaVencimiento) }),
        ...(data.observaciones !== undefined && { observaciones: data.observaciones ?? null }),
      },
    });

    res.json({ pago });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al actualizar pago" });
  }
});

pagosRouter.delete("/:id", adminOnly, async (req, res) => {
  try {
    const existing = await prisma.pago.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: "Pago no encontrado" });

    await prisma.pago.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al eliminar pago" });
  }
});
