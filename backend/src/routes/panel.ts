import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";

export const panelRouter = Router();

panelRouter.use(requireAuth);

// Panel del estudiante: sus notas, pagos, asistencia y grupo. Solo el
// propio estudiante (vía Estudiante.userId) puede ver sus datos.
panelRouter.get("/estudiante", requireRole("ESTUDIANTE"), async (req, res) => {
  try {
    const estudiante = await prisma.estudiante.findUnique({
      where: { userId: req.user!.id },
      include: {
        grupo: {
          include: {
            docente: { select: { id: true, nombre: true, correoElectronico: true } },
          },
        },
        docenteAsignado: { select: { id: true, nombre: true, correoElectronico: true } },
        notas: {
          include: { docente: { select: { nombre: true } } },
          orderBy: { fechaRegistro: "desc" },
        },
        pagos: {
          orderBy: [{ anio: "desc" }, { mes: "desc" }, { createdAt: "desc" }],
        },
        asistencias: {
          include: { grupo: { select: { nombre: true } } },
          orderBy: { fecha: "desc" },
          take: 120,
        },
      },
    });

    if (!estudiante) {
      return res.status(404).json({
        error: "Tu cuenta todavía no está vinculada a un registro de estudiante. Contacta a administración.",
      });
    }

    const docente = estudiante.grupo?.docente ?? estudiante.docenteAsignado ?? null;

    const calificaciones = estudiante.notas.map((n) => Number(n.calificacion));
    const promedio =
      calificaciones.length > 0
        ? Math.round((calificaciones.reduce((a, b) => a + b, 0) / calificaciones.length) * 100) / 100
        : null;

    // Porcentaje de asistencia: PRESENTE y TARDANZA cuentan como asistió.
    const totalAsistencia = estudiante.asistencias.length;
    const asistio = estudiante.asistencias.filter(
      (a) => a.estado === "PRESENTE" || a.estado === "TARDANZA"
    ).length;
    const asistenciaPorcentaje =
      totalAsistencia > 0 ? Math.round((asistio / totalAsistencia) * 100) : null;

    const saldoPendiente = estudiante.pagos.reduce((acc, p) => {
      if (p.estadoPago === "PAGADO") return acc;
      const saldo = Number(p.monto) - Number(p.montoPagado);
      return acc + Math.max(0, saldo);
    }, 0);

    res.json({
      estudiante: {
        id: estudiante.id,
        nombre: estudiante.nombre,
        numeroMatricula: estudiante.numeroMatricula,
        nivel: estudiante.nivel,
        turno: estudiante.turno,
        estado: estudiante.estado,
        correoElectronico: estudiante.correoElectronico,
        grupo: estudiante.grupo
          ? { id: estudiante.grupo.id, nombre: estudiante.grupo.nombre }
          : null,
        docente: docente ? { id: docente.id, nombre: docente.nombre } : null,
      },
      resumen: {
        promedio,
        totalNotas: estudiante.notas.length,
        asistenciaPorcentaje,
        totalAsistencias: totalAsistencia,
        saldoPendiente,
        totalPagos: estudiante.pagos.length,
      },
      notas: estudiante.notas.map((n) => ({
        id: n.id,
        periodo: n.periodo,
        tipoPeriodo: n.tipoPeriodo,
        unidad: n.unidad,
        descripcion: n.descripcion,
        calificacion: Number(n.calificacion),
        escalaLetras: n.escalaLetras,
        observaciones: n.observaciones,
        fechaRegistro: n.fechaRegistro,
        docente: n.docente.nombre,
      })),
      pagos: estudiante.pagos.map((p) => ({
        id: p.id,
        tipoPago: p.tipoPago,
        concepto: p.concepto,
        mes: p.mes,
        anio: p.anio,
        monto: Number(p.monto),
        montoPagado: Number(p.montoPagado),
        saldo: Number(p.saldo),
        estadoPago: p.estadoPago,
        fechaPago: p.fechaPago,
        createdAt: p.createdAt,
      })),
      asistencias: estudiante.asistencias.map((a) => ({
        id: a.id,
        fecha: a.fecha,
        estado: a.estado,
        observacion: a.observacion,
        grupo: a.grupo?.nombre ?? null,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el panel del estudiante" });
  }
});

// Panel del docente: sus grupos con estudiantes y sus últimas notas.
panelRouter.get("/docente", requireRole("DOCENTE"), async (req, res) => {
  try {
    const docente = await prisma.docente.findUnique({
      where: { userId: req.user!.id },
      include: {
        grupos: {
          where: { estado: "ACTIVO" },
          orderBy: [{ nivel: "asc" }, { turno: "asc" }, { nombre: "asc" }],
          include: {
            estudiantes: {
              where: { estado: "ACTIVO" },
              select: { id: true, nombre: true, numeroMatricula: true, nivel: true, turno: true },
              orderBy: { nombre: "asc" },
            },
          },
        },
        estudiantes: {
          where: { estado: "ACTIVO" },
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            nivel: true,
            turno: true,
            grupo: { select: { id: true, nombre: true } },
          },
          orderBy: { nombre: "asc" },
        },
        notas: {
          orderBy: { fechaRegistro: "desc" },
          take: 30,
          include: {
            estudiante: { select: { id: true, nombre: true, numeroMatricula: true } },
          },
        },
        _count: { select: { notas: true } },
      },
    });

    if (!docente) {
      return res.status(404).json({
        error: "Tu cuenta todavía no está vinculada a un perfil docente. Contacta a administración.",
      });
    }

    // Estudiantes únicos visibles para el docente (por grupo o asignación
    // directa), para el selector de captura de notas.
    const unicos = new Map<string, { id: string; nombre: string; numeroMatricula: string; nivel: string; turno: string; grupo: string | null }>();
    for (const g of docente.grupos) {
      for (const e of g.estudiantes) {
        unicos.set(e.id, {
          id: e.id,
          nombre: e.nombre,
          numeroMatricula: e.numeroMatricula,
          nivel: e.nivel,
          turno: e.turno,
          grupo: g.nombre,
        });
      }
    }
    for (const e of docente.estudiantes) {
      if (!unicos.has(e.id)) {
        unicos.set(e.id, {
          id: e.id,
          nombre: e.nombre,
          numeroMatricula: e.numeroMatricula,
          nivel: e.nivel,
          turno: e.turno,
          grupo: e.grupo?.nombre ?? null,
        });
      }
    }

    res.json({
      docente: {
        id: docente.id,
        nombre: docente.nombre,
        correoElectronico: docente.correoElectronico,
        especialidad: docente.especialidad,
      },
      grupos: docente.grupos.map((g) => ({
        id: g.id,
        nombre: g.nombre,
        nivel: g.nivel,
        turno: g.turno,
        estudiantes: g.estudiantes,
        estudianteCount: g.estudiantes.length,
      })),
      estudiantes: Array.from(unicos.values()),
      notas: docente.notas.map((n) => ({
        id: n.id,
        estudianteId: n.estudianteId,
        estudiante: n.estudiante,
        periodo: n.periodo,
        tipoPeriodo: n.tipoPeriodo,
        unidad: n.unidad,
        descripcion: n.descripcion,
        calificacion: Number(n.calificacion),
        escalaLetras: n.escalaLetras,
        observaciones: n.observaciones,
        fechaRegistro: n.fechaRegistro,
      })),
      resumen: {
        grupos: docente.grupos.length,
        estudiantes: unicos.size,
        notas: docente._count.notas,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el panel del docente" });
  }
});
