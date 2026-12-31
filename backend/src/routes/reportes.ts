import { Router, type Request } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { docenteDelUsuario, estudiantesDelDocente } from "../lib/docente";

export const reportesRouter = Router();

reportesRouter.use(requireAuth);
// Los reportes administrativos (datos personales y financieros de todo el
// centro) son solo para administradores; cada ruta lo declara con adminOnly.
// Las rutas /docente/* atienden al panel docente y filtran a sus grupos.
const adminOnly = requireRole("ADMIN", "SUPER_ADMIN");
const staffOnly = requireRole("ADMIN", "SUPER_ADMIN", "DOCENTE");

const NIVELES = ["BASICO", "INTERMEDIO", "AVANZADO"] as const;
const TURNOS = ["MATUTINO", "VESPERTINO", "SABATINO"] as const;
const ESTADOS_ESTUDIANTE = ["ACTIVO", "INACTIVO", "EGRESADO"] as const;

function queryString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseEnum<T extends string>(value: string, allowed: readonly T[]): T | undefined {
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function edadDesde(fechaNacimiento: Date, hoy = new Date()): number {
  let edad = hoy.getFullYear() - fechaNacimiento.getFullYear();
  const m = hoy.getMonth() - fechaNacimiento.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < fechaNacimiento.getDate())) edad -= 1;
  return edad;
}

// 1) Docentes y sus grupos
reportesRouter.get("/docentes-grupos", adminOnly, async (req, res) => {
  try {
    const nivel = parseEnum(queryString(req.query.nivel), NIVELES);
    const turno = parseEnum(queryString(req.query.turno), TURNOS);
    const estado = parseEnum(queryString(req.query.estado), ["ACTIVO", "INACTIVO"] as const);

    const docentes = await prisma.docente.findMany({
      where: {
        ...(estado && { estado }),
      },
      include: {
        grupos: {
          where: {
            estado: "ACTIVO",
            ...(nivel && { nivel }),
            ...(turno && { turno }),
          },
          orderBy: [{ nivel: "asc" }, { turno: "asc" }, { nombre: "asc" }],
          include: {
            estudiantes: {
              where: { estado: "ACTIVO" },
              select: { id: true, nombre: true, numeroMatricula: true },
              orderBy: { nombre: "asc" },
            },
          },
        },
      },
      orderBy: [{ nombre: "asc" }],
    });

    const data = docentes
      .filter((d) => {
        // Con filtros de nivel/turno solo interesan docentes con grupos que
        // coincidan; sin filtros se muestran también los que no tienen grupos.
        if (nivel || turno) return d.grupos.length > 0;
        return true;
      })
      .map((d) => {
        const totalEstudiantes = d.grupos.reduce((acc, g) => acc + g.estudiantes.length, 0);
        return {
          id: d.id,
          nombre: d.nombre,
          correoElectronico: d.correoElectronico,
          telefono: d.telefono,
          especialidad: d.especialidad,
          estado: d.estado,
          grupos: d.grupos.map((g) => ({
            id: g.id,
            nombre: g.nombre,
            nivel: g.nivel,
            turno: g.turno,
            estudianteCount: g.estudiantes.length,
            estudiantes: g.estudiantes,
          })),
          totalGrupos: d.grupos.length,
          totalEstudiantes,
        };
      });

    res.json({
      docentes: data,
      resumen: {
        docentes: data.length,
        grupos: data.reduce((acc, d) => acc + d.totalGrupos, 0),
        estudiantes: data.reduce((acc, d) => acc + d.totalEstudiantes, 0),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de docentes y grupos" });
  }
});

// 2) Inventario de estudiantes
reportesRouter.get("/inventario-estudiantes", adminOnly, async (req, res) => {
  try {
    const nivel = parseEnum(queryString(req.query.nivel), NIVELES);
    const turno = parseEnum(queryString(req.query.turno), TURNOS);
    const estado = parseEnum(queryString(req.query.estado), ESTADOS_ESTUDIANTE);
    const grupoId = queryString(req.query.grupoId);
    const buscar = queryString(req.query.buscar);

    const where: Prisma.EstudianteWhereInput = {
      ...(nivel && { nivel }),
      ...(turno && { turno }),
      ...(estado && { estado }),
      ...(grupoId && { grupoId }),
      ...(buscar && {
        OR: [
          { nombre: { contains: buscar, mode: "insensitive" } },
          { numeroMatricula: { contains: buscar, mode: "insensitive" } },
          { correoElectronico: { contains: buscar, mode: "insensitive" } },
          { tutorNombre: { contains: buscar, mode: "insensitive" } },
        ],
      }),
    };

    const estudiantes = await prisma.estudiante.findMany({
      where,
      include: {
        grupo: {
          select: {
            id: true,
            nombre: true,
            nivel: true,
            turno: true,
            docente: { select: { id: true, nombre: true } },
          },
        },
        docenteAsignado: { select: { id: true, nombre: true } },
      },
      orderBy: [{ nombre: "asc" }],
    });

    const data = estudiantes.map((e) => ({
      id: e.id,
      numeroMatricula: e.numeroMatricula,
      nombre: e.nombre,
      fechaNacimiento: e.fechaNacimiento,
      edad: edadDesde(e.fechaNacimiento),
      genero: e.genero,
      correoElectronico: e.correoElectronico,
      telefono: e.telefono,
      direccion: e.direccion,
      nivel: e.nivel,
      turno: e.turno,
      estado: e.estado,
      fechaInscripcion: e.fechaInscripcion,
      tutorNombre: e.tutorNombre,
      tutorParentesco: e.tutorParentesco,
      tutorTelefono: e.tutorTelefono,
      tutorCorreo: e.tutorCorreo,
      grupo: e.grupo,
      docente: e.grupo?.docente ?? e.docenteAsignado ?? null,
    }));

    const porNivel: Record<string, number> = { BASICO: 0, INTERMEDIO: 0, AVANZADO: 0 };
    const porTurno: Record<string, number> = { MATUTINO: 0, VESPERTINO: 0, SABATINO: 0 };
    const porEstado: Record<string, number> = { ACTIVO: 0, INACTIVO: 0, EGRESADO: 0 };
    for (const e of data) {
      porNivel[e.nivel] = (porNivel[e.nivel] ?? 0) + 1;
      porTurno[e.turno] = (porTurno[e.turno] ?? 0) + 1;
      porEstado[e.estado] = (porEstado[e.estado] ?? 0) + 1;
    }

    res.json({
      estudiantes: data,
      resumen: {
        total: data.length,
        activos: porEstado.ACTIVO,
        porNivel,
        porTurno,
        porEstado,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el inventario de estudiantes" });
  }
});

// 3) Historial académico (notas + asistencia por estudiante)
reportesRouter.get("/historial-academico", adminOnly, async (req, res) => {
  try {
    const nivel = parseEnum(queryString(req.query.nivel), NIVELES);
    const turno = parseEnum(queryString(req.query.turno), TURNOS);
    const grupoId = queryString(req.query.grupoId);
    const estudianteId = queryString(req.query.estudianteId);
    const periodo = queryString(req.query.periodo);

    const where: Prisma.EstudianteWhereInput = {
      ...(estudianteId && { id: estudianteId }),
      ...(nivel && { nivel }),
      ...(turno && { turno }),
      ...(grupoId && { grupoId }),
    };

    const estudiantes = await prisma.estudiante.findMany({
      where,
      include: {
        grupo: { select: { id: true, nombre: true } },
        notas: {
          where: periodo
            ? { periodo: { contains: periodo, mode: "insensitive" } }
            : undefined,
          include: { docente: { select: { nombre: true } } },
          orderBy: { fechaRegistro: "desc" },
        },
        asistencias: { select: { estado: true } },
      },
      orderBy: [{ nombre: "asc" }],
    });

    const data = estudiantes.map((e) => {
      const notas = e.notas.map((n) => ({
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
      }));
      const promedio =
        notas.length > 0
          ? Math.round((notas.reduce((acc, n) => acc + n.calificacion, 0) / notas.length) * 100) / 100
          : null;
      const totalAsist = e.asistencias.length;
      const asistio = e.asistencias.filter(
        (a) => a.estado === "PRESENTE" || a.estado === "TARDANZA"
      ).length;
      return {
        id: e.id,
        nombre: e.nombre,
        numeroMatricula: e.numeroMatricula,
        nivel: e.nivel,
        turno: e.turno,
        estado: e.estado,
        grupo: e.grupo,
        notas,
        promedio,
        asistencia: {
          total: totalAsist,
          presentes: asistio,
          porcentaje: totalAsist > 0 ? Math.round((asistio / totalAsist) * 100) : null,
        },
      };
    });

    const conNotas = data.filter((e) => e.notas.length > 0);
    const promedioGeneral =
      conNotas.length > 0
        ? Math.round(
            (conNotas.reduce((acc, e) => acc + (e.promedio ?? 0), 0) / conNotas.length) * 100
          ) / 100
        : null;

    res.json({
      estudiantes: data,
      resumen: {
        estudiantes: data.length,
        conNotas: conNotas.length,
        promedioGeneral,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el historial académico" });
  }
});

// 4) Deudores y pagos vencidos
reportesRouter.get("/deudores", adminOnly, async (req, res) => {
  try {
    const nivel = parseEnum(queryString(req.query.nivel), NIVELES);
    const turno = parseEnum(queryString(req.query.turno), TURNOS);
    const soloVencidos =
      queryString(req.query.vencidos) === "1" || queryString(req.query.vencidos) === "true";
    const buscar = queryString(req.query.buscar);

    const ahora = new Date();
    // Un pago se considera vencido si su estado es VENCIDO o si ya pasó la
    // fecha de vencimiento y aún tiene saldo (los PAGADO se excluyen aparte).
    const where: Prisma.PagoWhereInput = {
      estadoPago: { in: ["PENDIENTE", "PARCIAL", "VENCIDO"] },
      ...(soloVencidos && {
        OR: [
          { estadoPago: "VENCIDO" },
          { fechaVencimiento: { lt: ahora }, estadoPago: { in: ["PENDIENTE", "PARCIAL"] } },
        ],
      }),
      estudiante: {
        ...(nivel && { nivel }),
        ...(turno && { turno }),
        ...(buscar && {
          OR: [
            { nombre: { contains: buscar, mode: "insensitive" } },
            { numeroMatricula: { contains: buscar, mode: "insensitive" } },
          ],
        }),
      },
    };

    const pagos = await prisma.pago.findMany({
      where,
      include: {
        estudiante: {
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            nivel: true,
            turno: true,
            telefono: true,
            tutorNombre: true,
            tutorTelefono: true,
            grupo: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: [{ fechaVencimiento: "asc" }],
    });

    const data = pagos.map((p) => {
      const saldo = Number(p.saldo);
      const diasVencidos = Math.max(
        0,
        Math.floor((ahora.getTime() - new Date(p.fechaVencimiento).getTime()) / 86_400_000)
      );
      return {
        id: p.id,
        recibo: p.recibo,
        tipoPago: p.tipoPago,
        concepto: p.concepto,
        mes: p.mes,
        anio: p.anio,
        monto: Number(p.monto),
        montoPagado: Number(p.montoPagado),
        saldo,
        estadoPago: p.estadoPago,
        fechaVencimiento: p.fechaVencimiento,
        estudiante: p.estudiante,
        vencido: p.estadoPago === "VENCIDO" || (saldo > 0 && new Date(p.fechaVencimiento) < ahora),
        diasVencidos,
      };
    });

    const estudiantesUnicos = new Set(data.map((p) => p.estudiante.id));

    res.json({
      deudores: data,
      resumen: {
        estudiantes: estudiantesUnicos.size,
        pagos: data.length,
        totalDeuda: data.reduce((acc, p) => acc + p.saldo, 0),
        totalVencido: data.filter((p) => p.vencido).reduce((acc, p) => acc + p.saldo, 0),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de deudores" });
  }
});

// 5) Ventas de libros
const FORMATOS_LIBRO = ["PDF", "WORD", "POWERPOINT"] as const;
const ESTADOS_PAGO = ["PAGADO", "PENDIENTE", "PARCIAL", "VENCIDO"] as const;

reportesRouter.get("/ventas-libros", adminOnly, async (req, res) => {
  try {
    const libroId = queryString(req.query.libroId);
    const formato = parseEnum(queryString(req.query.formato), FORMATOS_LIBRO);
    const estadoPago = parseEnum(queryString(req.query.estado), ESTADOS_PAGO);
    const desde = queryString(req.query.desde);
    const hasta = queryString(req.query.hasta);
    const buscar = queryString(req.query.buscar);

    const fechaFiltro: Prisma.DateTimeFilter = {};
    if (desde) {
      const d = new Date(`${desde}T00:00:00`);
      if (!Number.isNaN(d.getTime())) fechaFiltro.gte = d;
    }
    if (hasta) {
      const h = new Date(`${hasta}T23:59:59.999`);
      if (!Number.isNaN(h.getTime())) fechaFiltro.lte = h;
    }

    const where: Prisma.PagoWhereInput = {
      tipoPago: "LIBRO",
      ...(libroId && { libroId }),
      ...(estadoPago && { estadoPago }),
      ...(Object.keys(fechaFiltro).length > 0 && { fechaPago: fechaFiltro }),
      ...(formato && { libro: { formato } }),
      ...(buscar && {
        OR: [
          { recibo: { contains: buscar, mode: "insensitive" } },
          { concepto: { contains: buscar, mode: "insensitive" } },
          { libro: { titulo: { contains: buscar, mode: "insensitive" } } },
          { estudiante: { nombre: { contains: buscar, mode: "insensitive" } } },
          { estudiante: { numeroMatricula: { contains: buscar, mode: "insensitive" } } },
        ],
      }),
    };

    const [pagos, libros] = await Promise.all([
      prisma.pago.findMany({
        where,
        include: {
          libro: { select: { id: true, titulo: true, formato: true } },
          estudiante: {
            select: {
              id: true,
              nombre: true,
              numeroMatricula: true,
              nivel: true,
              turno: true,
            },
          },
        },
        orderBy: [{ fechaPago: "desc" }, { createdAt: "desc" }],
      }),
      prisma.libro.findMany({
        select: { id: true, titulo: true, formato: true, estado: true },
        orderBy: { titulo: "asc" },
      }),
    ]);

    const ventas = pagos.map((p) => ({
      id: p.id,
      recibo: p.recibo,
      concepto: p.concepto,
      monto: Number(p.monto),
      montoPagado: Number(p.montoPagado),
      saldo: Number(p.saldo),
      estadoPago: p.estadoPago,
      metodoPago: p.metodoPago,
      fechaPago: p.fechaPago,
      fechaVencimiento: p.fechaVencimiento,
      observaciones: p.observaciones,
      libro: p.libro,
      estudiante: p.estudiante,
    }));

    res.json({
      ventas,
      libros,
      resumen: {
        cantidad: ventas.length,
        total: ventas.reduce((acc, v) => acc + v.monto, 0),
        totalPagado: ventas.reduce((acc, v) => acc + v.montoPagado, 0),
        saldo: ventas.reduce((acc, v) => acc + v.saldo, 0),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de ventas de libros" });
  }
});

// ---------------------------------------------------------------------------
// Reportes del panel docente (/reportes/docente/*)
// Un DOCENTE solo ve datos de sus propios grupos/estudiantes; el admin puede
// consultarlos sin filtro. Todos filtran en servidor y devuelven resumen.
// ---------------------------------------------------------------------------

const TIPOS_PERIODO = ["MENSUAL", "TRIMESTRAL", "SEMESTRAL", "ANUAL"] as const;
const ESTADOS_ASISTENCIA = ["PRESENTE", "AUSENTE", "TARDANZA", "JUSTIFICADO"] as const;
const TIPOS_PAGO = ["MENSUAL", "SEMANAL", "LIBRO"] as const;

async function alcanceDocenteReportes(
  req: Request
): Promise<{ docenteId: string | null } | { error: string }> {
  if (req.user!.role !== "DOCENTE") return { docenteId: null };
  const propio = await docenteDelUsuario(req.user!.id);
  if (!propio) return { error: "Tu cuenta no está vinculada a un perfil docente" };
  return { docenteId: propio };
}

function rangoFechas(desde: string, hasta: string): Prisma.DateTimeFilter | undefined {
  const filtro: Prisma.DateTimeFilter = {};
  if (desde) {
    const d = new Date(`${desde}T00:00:00`);
    if (!Number.isNaN(d.getTime())) filtro.gte = d;
  }
  if (hasta) {
    const h = new Date(`${hasta}T23:59:59.999`);
    if (!Number.isNaN(h.getTime())) filtro.lte = h;
  }
  return Object.keys(filtro).length > 0 ? filtro : undefined;
}

// 1) Pagos / estado de cuenta de los estudiantes del docente
reportesRouter.get("/docente/pagos", staffOnly, async (req, res) => {
  try {
    const alcance = await alcanceDocenteReportes(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });

    const estadoPago = parseEnum(queryString(req.query.estado), ESTADOS_PAGO);
    const tipoPago = parseEnum(queryString(req.query.tipo), TIPOS_PAGO);
    const grupoId = queryString(req.query.grupoId);
    const buscar = queryString(req.query.buscar);
    const fechaFiltro = rangoFechas(queryString(req.query.desde), queryString(req.query.hasta));

    const estudianteWhere: Prisma.EstudianteWhereInput = {
      ...(alcance.docenteId && { AND: [estudiantesDelDocente(alcance.docenteId)] }),
      ...(grupoId && { grupoId }),
      ...(buscar && {
        OR: [
          { nombre: { contains: buscar, mode: "insensitive" } },
          { numeroMatricula: { contains: buscar, mode: "insensitive" } },
        ],
      }),
    };

    const where: Prisma.PagoWhereInput = {
      ...(estadoPago && { estadoPago }),
      ...(tipoPago && { tipoPago }),
      ...(fechaFiltro && { fechaPago: fechaFiltro }),
      ...(Object.keys(estudianteWhere).length > 0 && { estudiante: estudianteWhere }),
    };

    const pagos = await prisma.pago.findMany({
      where,
      include: {
        libro: { select: { id: true, titulo: true, formato: true } },
        estudiante: {
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            nivel: true,
            turno: true,
            grupo: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: [{ fechaVencimiento: "desc" }, { createdAt: "desc" }],
    });

    const ahora = new Date();
    const data = pagos.map((p) => {
      const saldo = Number(p.saldo);
      return {
        id: p.id,
        recibo: p.recibo,
        tipoPago: p.tipoPago,
        concepto: p.concepto,
        mes: p.mes,
        anio: p.anio,
        monto: Number(p.monto),
        montoPagado: Number(p.montoPagado),
        saldo,
        estadoPago: p.estadoPago,
        metodoPago: p.metodoPago,
        fechaPago: p.fechaPago,
        fechaVencimiento: p.fechaVencimiento,
        libro: p.libro,
        estudiante: p.estudiante,
        vencido: p.estadoPago === "VENCIDO" || (saldo > 0 && new Date(p.fechaVencimiento) < ahora),
      };
    });

    const estudiantesUnicos = new Set(data.map((p) => p.estudiante.id));

    res.json({
      pagos: data,
      resumen: {
        cantidad: data.length,
        estudiantes: estudiantesUnicos.size,
        total: data.reduce((acc, p) => acc + p.monto, 0),
        totalPagado: data.reduce((acc, p) => acc + p.montoPagado, 0),
        saldo: data.reduce((acc, p) => acc + p.saldo, 0),
        vencido: data.filter((p) => p.vencido).reduce((acc, p) => acc + p.saldo, 0),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de pagos de tus estudiantes" });
  }
});

// 2) Notas capturadas por el docente (por grupo/estudiante)
reportesRouter.get("/docente/notas", staffOnly, async (req, res) => {
  try {
    const alcance = await alcanceDocenteReportes(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });

    const estudianteId = queryString(req.query.estudianteId);
    const grupoId = queryString(req.query.grupoId);
    const tipoPeriodo = parseEnum(queryString(req.query.tipoPeriodo), TIPOS_PERIODO);
    const buscar = queryString(req.query.buscar);

    const where: Prisma.NotaWhereInput = {
      ...(alcance.docenteId && { docenteId: alcance.docenteId }),
      ...(estudianteId && { estudianteId }),
      ...(tipoPeriodo && { tipoPeriodo }),
      ...((grupoId || buscar) && {
        estudiante: {
          ...(grupoId && { grupoId }),
          ...(buscar && {
            OR: [
              { nombre: { contains: buscar, mode: "insensitive" } },
              { numeroMatricula: { contains: buscar, mode: "insensitive" } },
            ],
          }),
        },
      }),
    };

    const notas = await prisma.nota.findMany({
      where,
      include: {
        docente: { select: { nombre: true } },
        estudiante: {
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            nivel: true,
            turno: true,
            grupo: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: [{ fechaRegistro: "desc" }],
    });

    const data = notas.map((n) => ({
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
      estudiante: n.estudiante,
    }));

    const porEscala: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    for (const n of data) porEscala[n.escalaLetras] = (porEscala[n.escalaLetras] ?? 0) + 1;

    res.json({
      notas: data,
      resumen: {
        cantidad: data.length,
        estudiantes: new Set(data.map((n) => n.estudiante.id)).size,
        promedio:
          data.length > 0
            ? Math.round((data.reduce((acc, n) => acc + n.calificacion, 0) / data.length) * 100) / 100
            : null,
        porEscala,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de notas" });
  }
});

// 3) Asistencia de los grupos del docente
reportesRouter.get("/docente/asistencia", staffOnly, async (req, res) => {
  try {
    const alcance = await alcanceDocenteReportes(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });

    const estado = parseEnum(queryString(req.query.estado), ESTADOS_ASISTENCIA);
    const grupoId = queryString(req.query.grupoId);
    const buscar = queryString(req.query.buscar);
    const fechaFiltro = rangoFechas(queryString(req.query.desde), queryString(req.query.hasta));

    const estudianteWhere: Prisma.EstudianteWhereInput = {
      ...(alcance.docenteId && { AND: [estudiantesDelDocente(alcance.docenteId)] }),
      ...(grupoId && { grupoId }),
      ...(buscar && {
        OR: [
          { nombre: { contains: buscar, mode: "insensitive" } },
          { numeroMatricula: { contains: buscar, mode: "insensitive" } },
        ],
      }),
    };

    const where: Prisma.AsistenciaWhereInput = {
      ...(estado && { estado }),
      ...(fechaFiltro && { fecha: fechaFiltro }),
      ...(Object.keys(estudianteWhere).length > 0 && { estudiante: estudianteWhere }),
    };

    const asistencias = await prisma.asistencia.findMany({
      where,
      include: {
        estudiante: {
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            nivel: true,
            turno: true,
            grupo: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: [{ fecha: "desc" }, { estudiante: { nombre: "asc" } }],
    });

    const data = asistencias.map((a) => ({
      id: a.id,
      fecha: a.fecha,
      estado: a.estado,
      observacion: a.observacion,
      grupoId: a.grupoId,
      estudiante: a.estudiante,
    }));

    const contar = (estadoBuscado: string) =>
      data.filter((a) => a.estado === estadoBuscado).length;
    const total = data.length;
    const presentes = contar("PRESENTE") + contar("TARDANZA");

    res.json({
      asistencias: data,
      resumen: {
        total,
        presentes: contar("PRESENTE"),
        ausentes: contar("AUSENTE"),
        tardanzas: contar("TARDANZA"),
        justificados: contar("JUSTIFICADO"),
        porcentaje: total > 0 ? Math.round((presentes / total) * 100) : null,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener el reporte de asistencia" });
  }
});

// 4) Listas de estudiantes por grupo (rol imprimible)
reportesRouter.get("/docente/listas", staffOnly, async (req, res) => {
  try {
    const alcance = await alcanceDocenteReportes(req);
    if ("error" in alcance) return res.status(403).json({ error: alcance.error });

    const grupoId = queryString(req.query.grupoId);
    const buscar = queryString(req.query.buscar);

    const grupos = await prisma.grupo.findMany({
      where: {
        estado: "ACTIVO",
        ...(alcance.docenteId && { docenteId: alcance.docenteId }),
        ...(grupoId && { id: grupoId }),
      },
      include: {
        docente: { select: { nombre: true } },
        estudiantes: {
          where: {
            estado: "ACTIVO",
            ...(buscar && {
              OR: [
                { nombre: { contains: buscar, mode: "insensitive" } },
                { numeroMatricula: { contains: buscar, mode: "insensitive" } },
                { tutorNombre: { contains: buscar, mode: "insensitive" } },
              ],
            }),
          },
          select: {
            id: true,
            nombre: true,
            numeroMatricula: true,
            genero: true,
            fechaNacimiento: true,
            telefono: true,
            correoElectronico: true,
            tutorNombre: true,
            tutorParentesco: true,
            tutorTelefono: true,
            tutorCorreo: true,
          },
          orderBy: { nombre: "asc" },
        },
      },
      orderBy: [{ nivel: "asc" }, { turno: "asc" }, { nombre: "asc" }],
    });

    const data = grupos
      .filter((g) => !buscar || g.estudiantes.length > 0)
      .map((g) => ({
        id: g.id,
        nombre: g.nombre,
        nivel: g.nivel,
        turno: g.turno,
        docente: g.docente?.nombre ?? null,
        estudiantes: g.estudiantes.map((e) => ({
          ...e,
          edad: edadDesde(e.fechaNacimiento),
        })),
      }));

    res.json({
      grupos: data,
      resumen: {
        grupos: data.length,
        estudiantes: data.reduce((acc, g) => acc + g.estudiantes.length, 0),
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al obtener las listas de estudiantes" });
  }
});
