"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";

interface Estudiante {
  id: string;
  nombre: string;
  numeroMatricula: string;
  nivel: string;
  turno: string;
  fechaInscripcion: string;
  estado: string;
  genero: string;
  tutorNombre: string;
  tutorParentesco: string;
  grupo: { nivel: string; turno: string } | null;
  docenteAsignado: { nombre: string } | null;
}

export default function ReporteConstanciaPage() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [estudianteId, setEstudianteId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ estudiantes: Estudiante[] }>("/estudiantes")
      .then((data) => setEstudiantes(data.estudiantes))
      .catch(() => setError("No se pudieron cargar los estudiantes. Reintenta en unos segundos."))
      .finally(() => setLoading(false));
  }, []);

  const estudiante = estudiantes.find((e) => e.id === estudianteId) ?? null;
  const fechaEmision = formatDate(new Date(), { day: "numeric", month: "long", year: "numeric" });

  const handleExport = () => {
    if (!estudiante) return;
    const columns: CsvColumn<Estudiante>[] = [
      { header: "Matrícula", value: (e) => e.numeroMatricula },
      { header: "Nombre", value: (e) => e.nombre },
      { header: "Nivel", value: (e) => e.nivel },
      { header: "Turno", value: (e) => e.turno },
      {
        header: "Grupo",
        value: (e) => (e.grupo ? `${e.grupo.nivel} - ${e.grupo.turno}` : ""),
      },
      { header: "Docente asignado", value: (e) => e.docenteAsignado?.nombre ?? "" },
      { header: "Estado", value: (e) => e.estado },
      { header: "Fecha de inscripción", value: (e) => formatDate(e.fechaInscripcion) },
      { header: "Tutor", value: (e) => e.tutorNombre },
      { header: "Parentesco", value: (e) => e.tutorParentesco },
    ];
    downloadCsv(`constancia-matricula-${estudiante.numeroMatricula}-${fechaArchivo()}`, columns, [estudiante]);
  };

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Constancia de matrícula</h1>

      <div className="elc-card grid gap-4 p-6 sm:grid-cols-2 print:hidden">
        <label className="block text-sm">
          Estudiante <span className="text-red-500">*</span>
          <select
            value={estudianteId}
            onChange={(e) => setEstudianteId(e.target.value)}
            className="mt-1 w-full rounded border p-2 text-sm"
          >
            <option value="">Seleccionar estudiante</option>
            {estudiantes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre} ({e.numeroMatricula})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <ReportActions
            onExport={handleExport}
            exportDisabled={!estudiante}
            printDisabled={!estudiante}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error}
        </div>
      )}

      {!estudiante ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Selecciona un estudiante para emitir la constancia
        </div>
      ) : (
        <article className="elc-card mx-auto max-w-3xl p-10">
          <header className="border-b-2 border-[#1E3A5F] pb-4 text-center">
            <h2 className="font-serif text-2xl font-bold text-[#1E3A5F]">
              The English Language Center - Las Flores
            </h2>
            <p className="text-sm uppercase tracking-[0.2em] text-slate-500">Constancia de matrícula</p>
          </header>

          <div className="mt-8 space-y-4 text-sm leading-relaxed text-slate-700">
            <p>
              Se hace constar que <span className="font-semibold text-slate-900">{estudiante.nombre}</span>,
              con número de matrícula <span className="font-semibold text-slate-900">{estudiante.numeroMatricula}</span>,
              se encuentra regularmente inscrito(a) en nuestra institución para el ciclo escolar en curso.
            </p>

            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Nivel</dt>
                <dd className="font-medium text-slate-900">{estudiante.nivel}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Turno</dt>
                <dd className="font-medium text-slate-900">{estudiante.turno}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Grupo</dt>
                <dd className="font-medium text-slate-900">
                  {estudiante.grupo ? `${estudiante.grupo.nivel} - ${estudiante.grupo.turno}` : "Sin grupo asignado"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Docente asignado</dt>
                <dd className="font-medium text-slate-900">
                  {estudiante.docenteAsignado?.nombre ?? "Sin asignar"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Estado</dt>
                <dd className="font-medium text-slate-900">{estudiante.estado}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Fecha de inscripción</dt>
                <dd className="font-medium text-slate-900">
                  {formatDate(estudiante.fechaInscripcion)}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Tutor / responsable</dt>
                <dd className="font-medium text-slate-900">
                  {estudiante.tutorNombre} ({estudiante.tutorParentesco})
                </dd>
              </div>
            </dl>

            <p className="pt-4">
              La presente constancia se extiende a solicitud del interesado(a) para los fines que estime
              conveniente.
            </p>
          </div>

          <footer className="mt-12 flex flex-col items-end gap-1 text-sm text-slate-600">
            <p className="font-serif text-lg font-semibold text-[#1E3A5F]">Masaya, Nicaragua</p>
            <p>{fechaEmision}</p>
            <div className="mt-8 border-t border-slate-400 pt-1 text-center">
              Dirección Académica
            </div>
          </footer>
        </article>
      )}
    </main>
  );
}
