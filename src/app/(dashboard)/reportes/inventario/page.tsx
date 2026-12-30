"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { downloadCsv, fechaArchivo, type CsvColumn } from "@/lib/csv";
import { ReportActions } from "@/components/reportes/ReportActions";
import { SearchInput } from "@/components/ui/SearchInput";

interface EstudianteInventario {
  id: string;
  numeroMatricula: string;
  nombre: string;
  fechaNacimiento: string;
  edad: number;
  genero: string;
  correoElectronico: string | null;
  telefono: string | null;
  direccion: string;
  nivel: string;
  turno: string;
  estado: string;
  fechaInscripcion: string;
  tutorNombre: string;
  tutorParentesco: string;
  tutorTelefono: string;
  tutorCorreo: string | null;
  grupo: { id: string; nombre: string; nivel: string; turno: string } | null;
  docente: { id: string; nombre: string } | null;
}

interface Respuesta {
  estudiantes: EstudianteInventario[];
  resumen: {
    total: number;
    activos: number;
    porNivel: Record<string, number>;
    porTurno: Record<string, number>;
    porEstado: Record<string, number>;
  };
}

const NIVEL_LABEL: Record<string, string> = {
  BASICO: "Básico",
  INTERMEDIO: "Intermedio",
  AVANZADO: "Avanzado",
};

const TURNO_LABEL: Record<string, string> = {
  MATUTINO: "Mañana",
  VESPERTINO: "Tarde",
  SABATINO: "Sabatino",
};

const CSV_COLUMNS: CsvColumn<EstudianteInventario>[] = [
  { header: "Matrícula", value: (e) => e.numeroMatricula },
  { header: "Nombre", value: (e) => e.nombre },
  { header: "Edad", value: (e) => e.edad },
  { header: "Género", value: (e) => e.genero },
  { header: "Nivel", value: (e) => e.nivel },
  { header: "Turno", value: (e) => e.turno },
  { header: "Grupo", value: (e) => e.grupo?.nombre ?? "" },
  { header: "Docente", value: (e) => e.docente?.nombre ?? "" },
  { header: "Estado", value: (e) => e.estado },
  { header: "Tutor", value: (e) => e.tutorNombre },
  { header: "Parentesco tutor", value: (e) => e.tutorParentesco },
  { header: "Teléfono tutor", value: (e) => e.tutorTelefono },
  { header: "Correo estudiante", value: (e) => e.correoElectronico ?? "" },
  { header: "Teléfono estudiante", value: (e) => e.telefono ?? "" },
  { header: "Dirección", value: (e) => e.direccion },
  { header: "Inscripción", value: (e) => formatDate(e.fechaInscripcion) },
];

export default function ReporteInventarioPage() {
  const [data, setData] = useState<Respuesta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [nivel, setNivel] = useState("");
  const [turno, setTurno] = useState("");
  const [estado, setEstado] = useState("");
  const [grupoId, setGrupoId] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<Respuesta>("/reportes/inventario-estudiantes")
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "No se pudo cargar el reporte");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const grupos = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, string>();
    for (const e of data.estudiantes) {
      if (e.grupo) map.set(e.grupo.id, e.grupo.nombre);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);

  const filtrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.estudiantes.filter((e) => {
      if (nivel && e.nivel !== nivel) return false;
      if (turno && e.turno !== turno) return false;
      if (estado && e.estado !== estado) return false;
      if (grupoId && e.grupo?.id !== grupoId) return false;
      if (!q) return true;
      return [e.nombre, e.numeroMatricula, e.tutorNombre, e.correoElectronico ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [data, busqueda, nivel, turno, estado, grupoId]);

  const totales = useMemo(() => {
    const activos = filtrados.filter((e) => e.estado === "ACTIVO").length;
    return {
      total: filtrados.length,
      activos,
      inactivos: filtrados.length - activos,
    };
  }, [filtrados]);

  if (loading) {
    return (
      <main className="flex items-center justify-center gap-2 py-24 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F]" /> Cargando reporte...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Inventario de estudiantes</h1>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-800">
          {error ?? "No se pudo cargar el reporte"}
        </div>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Inventario de estudiantes</h1>
          <p className="mt-1 text-sm text-slate-500">Listado completo con datos de contacto, grupo, docente y estado</p>
        </div>
        <ReportActions
          onExport={() => downloadCsv(`inventario-estudiantes-${fechaArchivo()}`, CSV_COLUMNS, filtrados)}
          exportDisabled={filtrados.length === 0}
        />
      </div>

      <div className="elc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        <div className="sm:col-span-2">
          <SearchInput
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar estudiante"
            placeholder="Buscar por nombre, matrícula o tutor..."
          />
        </div>
        <label className="block text-sm">
          Estado
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="ACTIVO">Activo</option>
            <option value="INACTIVO">Inactivo</option>
            <option value="EGRESADO">Egresado</option>
          </select>
        </label>
        <label className="block text-sm">
          Nivel
          <select
            value={nivel}
            onChange={(e) => setNivel(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los niveles</option>
            <option value="BASICO">Básico</option>
            <option value="INTERMEDIO">Intermedio</option>
            <option value="AVANZADO">Avanzado</option>
          </select>
        </label>
        <label className="block text-sm">
          Turno
          <select
            value={turno}
            onChange={(e) => setTurno(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los turnos</option>
            <option value="MATUTINO">Mañana</option>
            <option value="VESPERTINO">Tarde</option>
            <option value="SABATINO">Sabatino</option>
          </select>
        </label>
        <label className="block text-sm">
          Grupo
          <select
            value={grupoId}
            onChange={(e) => setGrupoId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm"
          >
            <option value="">Todos los grupos</option>
            {grupos.map(([id, nombre]) => (
              <option key={id} value={id}>{nombre}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Mostrados</p>
          <p className="mt-1 text-2xl font-black text-[#1E3A5F]">{totales.total}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Activos</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{totales.activos}</p>
        </div>
        <div className="elc-card p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Inactivos / egresados</p>
          <p className="mt-1 text-2xl font-black text-slate-700">{totales.inactivos}</p>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="elc-card border-dashed p-10 text-center text-slate-400">
          Sin resultados para los filtros seleccionados
        </div>
      ) : (
        <div className="elc-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th scope="col" className="p-2">Matrícula</th>
                <th scope="col" className="p-2">Estudiante</th>
                <th scope="col" className="p-2 text-right">Edad</th>
                <th scope="col" className="p-2">Nivel</th>
                <th scope="col" className="p-2">Turno</th>
                <th scope="col" className="p-2">Grupo</th>
                <th scope="col" className="p-2">Docente</th>
                <th scope="col" className="p-2">Estado</th>
                <th scope="col" className="p-2">Tutor</th>
                <th scope="col" className="p-2">Teléfono tutor</th>
                <th scope="col" className="p-2">Inscripción</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((e) => (
                <tr key={e.id} className="border-t border-slate-200">
                  <td className="whitespace-nowrap p-2 font-mono text-xs">{e.numeroMatricula}</td>
                  <td className="p-2 font-medium">{e.nombre}</td>
                  <td className="p-2 text-right">{e.edad}</td>
                  <td className="p-2">{NIVEL_LABEL[e.nivel] ?? e.nivel}</td>
                  <td className="p-2">{TURNO_LABEL[e.turno] ?? e.turno}</td>
                  <td className="p-2">{e.grupo?.nombre ?? "—"}</td>
                  <td className="p-2">{e.docente?.nombre ?? "—"}</td>
                  <td className="p-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                        e.estado === "ACTIVO"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {e.estado}
                    </span>
                  </td>
                  <td className="p-2">
                    {e.tutorNombre}
                    <span className="block text-xs text-slate-400">{e.tutorParentesco}</span>
                  </td>
                  <td className="whitespace-nowrap p-2">{e.tutorTelefono}</td>
                  <td className="whitespace-nowrap p-2">{formatDate(e.fechaInscripcion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
