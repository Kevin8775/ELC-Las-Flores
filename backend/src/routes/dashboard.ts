import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

// El resumen incluye ingresos: no para ESTUDIANTE.
dashboardRouter.use(requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE"));

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function inicioDeMes(anio: number, mes: number): Date {
  return new Date(anio, mes, 1, 0, 0, 0, 0);
}

function claveMes(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`;
}

dashboardRouter.get("/summary", async (_req, res) => {
  try {
    const ahora = new Date();
    const inicioMesActual = inicioDeMes(ahora.getFullYear(), ahora.getMonth());
    const inicioMesSiguiente = inicioDeMes(ahora.getFullYear(), ahora.getMonth() + 1);
    const inicioMesAnterior = inicioDeMes(ahora.getFullYear(), ahora.getMonth() - 1);
    // Ventana de 6 meses (incluye el actual) para la gráfica de ingresos.
    const inicioVentana = inicioDeMes(ahora.getFullYear(), ahora.getMonth() - 5);
    const enSieteDias = new Date(ahora.getTime() + 7 * 24 * 60 * 60 * 1000);

    const pagadoOParcial = {
      estadoPago: { in: ["PAGADO", "PARCIAL"] as Array<"PAGADO" | "PARCIAL"> },
    };
    const porCobrar = {
      estadoPago: {
        in: ["PENDIENTE", "PARCIAL", "VENCIDO"] as Array<
          "PENDIENTE" | "PARCIAL" | "VENCIDO"
        >,
      },
      saldo: { gt: 0 },
    };
    const vencido = {
      ...porCobrar,
      OR: [
        { estadoPago: "VENCIDO" as const },
        { fechaVencimiento: { lt: ahora } },
      ],
    };

    const [
      estudiantesActivos,
      docentesActivos,
      gruposActivos,
      pagosPendientes,
      ingresosMesAgg,
      ingresosMesAnteriorAgg,
      pagosVentana,
      estudiantesPorNivelRaw,
      pagosPorEstadoRaw,
      pagosVencidos,
      montoVencidoAgg,
      pagosPorVencer,
      estudiantesSinGrupo,
      docentesSinGrupos,
      estudiantesNuevosMes,
      ultimosPagos,
      ultimasNoticias,
    ] = await Promise.all([
      prisma.estudiante.count({ where: { estado: "ACTIVO" } }),
      prisma.docente.count({ where: { estado: "ACTIVO" } }),
      prisma.grupo.count({ where: { estado: "ACTIVO" } }),
      prisma.pago.count({ where: porCobrar }),
      prisma.pago.aggregate({
        _sum: { montoPagado: true },
        where: {
          ...pagadoOParcial,
          OR: [
            { fechaPago: { gte: inicioMesActual, lt: inicioMesSiguiente } },
            { fechaPago: null, createdAt: { gte: inicioMesActual, lt: inicioMesSiguiente } },
          ],
        },
      }),
      prisma.pago.aggregate({
        _sum: { montoPagado: true },
        where: {
          ...pagadoOParcial,
          OR: [
            { fechaPago: { gte: inicioMesAnterior, lt: inicioMesActual } },
            { fechaPago: null, createdAt: { gte: inicioMesAnterior, lt: inicioMesActual } },
          ],
        },
      }),
      prisma.pago.findMany({
        where: {
          ...pagadoOParcial,
          OR: [
            { fechaPago: { gte: inicioVentana } },
            { fechaPago: null, createdAt: { gte: inicioVentana } },
          ],
        },
        select: { montoPagado: true, fechaPago: true, createdAt: true },
      }),
      prisma.estudiante.groupBy({
        by: ["nivel"],
        _count: { _all: true },
        where: { estado: "ACTIVO" },
      }),
      prisma.pago.groupBy({
        by: ["estadoPago"],
        _count: { _all: true },
      }),
      prisma.pago.count({ where: vencido }),
      prisma.pago.aggregate({ _sum: { saldo: true }, where: vencido }),
      prisma.pago.count({
        where: {
          estadoPago: { in: ["PENDIENTE", "PARCIAL"] },
          saldo: { gt: 0 },
          fechaVencimiento: { gte: ahora, lte: enSieteDias },
        },
      }),
      prisma.estudiante.count({ where: { estado: "ACTIVO", grupoId: null } }),
      prisma.docente.count({
        where: { estado: "ACTIVO", grupos: { none: { estado: "ACTIVO" } } },
      }),
      prisma.estudiante.count({
        where: { createdAt: { gte: inicioMesActual, lt: inicioMesSiguiente } },
      }),
      prisma.pago.findMany({
        include: { estudiante: { select: { nombre: true, numeroMatricula: true } } },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      prisma.noticia.findMany({
        include: { autor: { select: { nombre: true } } },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
    ]);

    // Serie de ingresos de los últimos 6 meses (rellena con 0 los meses sin pagos).
    const ingresosPorMes: Array<{ mes: string; label: string; ingresos: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const fecha = inicioDeMes(ahora.getFullYear(), ahora.getMonth() - i);
      ingresosPorMes.push({
        mes: claveMes(fecha),
        label: MESES_CORTOS[fecha.getMonth()],
        ingresos: 0,
      });
    }
    const indicePorMes = new Map(ingresosPorMes.map((m, i) => [m.mes, i]));
    for (const pago of pagosVentana) {
      const fecha = pago.fechaPago ?? pago.createdAt;
      const idx = indicePorMes.get(claveMes(fecha));
      if (idx !== undefined) {
        ingresosPorMes[idx].ingresos += Number(pago.montoPagado);
      }
    }

    const estudiantesPorNivel: Record<string, number> = {
      BASICO: 0,
      INTERMEDIO: 0,
      AVANZADO: 0,
    };
    for (const fila of estudiantesPorNivelRaw) {
      estudiantesPorNivel[fila.nivel] = fila._count._all;
    }

    const pagosPorEstado: Record<string, number> = {
      PAGADO: 0,
      PARCIAL: 0,
      PENDIENTE: 0,
      VENCIDO: 0,
    };
    for (const fila of pagosPorEstadoRaw) {
      pagosPorEstado[fila.estadoPago] = fila._count._all;
    }

    res.json({
      stats: {
        estudiantesActivos,
        docentesActivos,
        gruposActivos,
        pagosPendientes,
        ingresosMes: Number(ingresosMesAgg._sum?.montoPagado ?? 0),
        ingresosMesAnterior: Number(ingresosMesAnteriorAgg._sum?.montoPagado ?? 0),
        estudiantesNuevosMes,
      },
      graficas: {
        ingresosPorMes,
        estudiantesPorNivel,
        pagosPorEstado,
      },
      alertas: {
        pagosVencidos,
        montoVencido: Number(montoVencidoAgg._sum?.saldo ?? 0),
        pagosPorVencer,
        estudiantesSinGrupo,
        docentesSinGrupos,
      },
      ultimosPagos: ultimosPagos.map((pago) => ({
        id: pago.id,
        concepto: pago.concepto,
        montoPagado: Number(pago.montoPagado),
        estadoPago: pago.estadoPago,
        estudiante: pago.estudiante,
        createdAt: pago.createdAt,
      })),
      ultimasNoticias: ultimasNoticias.map((noticia) => ({
        id: noticia.id,
        titulo: noticia.titulo,
        categoria: noticia.categoria,
        autor: noticia.autor.nombre,
        createdAt: noticia.createdAt,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener resumen del dashboard" });
  }
});
