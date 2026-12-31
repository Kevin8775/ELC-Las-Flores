import Link from "next/link";
import { ArrowLeft } from "lucide-react";

const reportes = [
  {
    href: "/docente/reportes/pagos",
    nombre: "Pagos de mis estudiantes",
    descripcion:
      "Estado de cuenta, deudores y cobros de los estudiantes de tus grupos, con exportación CSV e impresión",
  },
  {
    href: "/docente/reportes/notas",
    nombre: "Notas por grupo",
    descripcion: "Calificaciones que has capturado, con filtros por grupo y tipo de periodo",
  },
  {
    href: "/docente/reportes/asistencia",
    nombre: "Asistencia por grupo",
    descripcion: "Presentes, ausentes, tardanzas y justificados por rango de fechas",
  },
  {
    href: "/docente/reportes/listas",
    nombre: "Listas de estudiantes",
    descripcion: "Rol imprimible por grupo con matrícula, edad y contacto del tutor",
  },
];

export default function DocenteReportesPage() {
  return (
    <main>
      <Link
        href="/docente"
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-[#1E3A5F] print:hidden"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Volver al panel docente
      </Link>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#1E3A5F]">Reportes</h1>
      <p className="mt-1 text-sm text-slate-500">
        Reportes de tus grupos. Todos se pueden imprimir o exportar a CSV desde su propia página.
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
