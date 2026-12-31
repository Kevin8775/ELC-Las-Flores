import Link from "next/link";

const reportes = [
  {
    href: "/reportes/notas",
    nombre: "Informe de calificaciones",
    descripcion: "Notas por estudiante con filtros por nivel y turno",
  },
  {
    href: "/reportes/pagos",
    nombre: "Estado de cuenta y reporte general de pagos",
    descripcion: "Pagos con filtros por estudiante, año, nivel, turno y estado",
  },
  {
    href: "/reportes/control-pagos",
    nombre: "Control de Pagos Sabatino",
    descripcion: "Control mensual sabatino por bimestre",
  },
  {
    href: "/reportes/constancia",
    nombre: "Constancia de matrícula",
    descripcion: "Constancia imprimible por estudiante",
  },
  {
    href: "/reportes/asistencia",
    nombre: "Lista de estudiantes por docente",
    descripcion: "Estudiantes asignados a cada docente",
  },
  {
    href: "/reportes/docentes-grupos",
    nombre: "Docentes y sus grupos",
    descripcion: "Grupos activos por docente y cantidad de estudiantes",
  },
  {
    href: "/reportes/inventario",
    nombre: "Inventario de estudiantes",
    descripcion: "Listado completo con contacto, grupo, docente y estado",
  },
  {
    href: "/reportes/historial-academico",
    nombre: "Historial académico",
    descripcion: "Calificaciones, promedio y asistencia por estudiante",
  },
  {
    href: "/reportes/deudores",
    nombre: "Deudores y pagos vencidos",
    descripcion: "Saldos pendientes, vencimientos y días de atraso",
  },
  {
    href: "/reportes/ventas-libros",
    nombre: "Ventas de libros",
    descripcion: "Pagos de libros con filtros por libro, formato, estado y fecha",
  },
];

export default function ReportesPage() {
  return (
    <main>
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Reportes e impresión</h1>
      <p className="mt-1 text-sm text-slate-500">
        Todos los reportes se pueden imprimir o exportar a CSV desde su propia página.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {reportes.map((r) => (
          <Link key={r.href} href={r.href} className="elc-card p-4 hover:border-[#2E5587]">
            <p className="font-semibold text-slate-900">{r.nombre}</p>
            <p className="mt-1 text-sm text-slate-500">{r.descripcion}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
