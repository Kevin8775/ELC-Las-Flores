"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface Configuracion {
  id: string;
  nombreAcademia: string;
  direccion: string;
  telefono: string;
  redesSociales?: unknown;
  logoUrl?: string;
  tarifaMensual: number | string;
  tarifaSemanal: number | string;
  anioEscolarActivo: number;
  emailNotificaciones?: string;
}

export default function ConfiguracionPage() {
  const [nombreAcademia, setNombreAcademia] = useState("");
  const [telefono, setTelefono] = useState("");
  const [tarifaMensual, setTarifaMensual] = useState("");
  const [tarifaSemanal, setTarifaSemanal] = useState("");

  useEffect(() => {
    api<{ config: Configuracion }>("/configuracion")
      .then((data) => {
        const c = data.config;
        if (!c) return;
        setNombreAcademia(c.nombreAcademia);
        setTelefono(c.telefono);
        setTarifaMensual(String(c.tarifaMensual));
        setTarifaSemanal(String(c.tarifaSemanal));
      })
      .catch(() => toast.error("Error al cargar la configuracion"));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/configuracion", {
        method: "PUT",
        body: JSON.stringify({
          nombreAcademia,
          telefono,
          tarifaMensual: Number(tarifaMensual) || 0,
          tarifaSemanal: Number(tarifaSemanal) || 0,
        }),
      });
      toast.success("Configuracion guardada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar la configuracion");
    }
  }

  return (
    <main>
      <h1 className="font-serif text-3xl font-bold text-[#1E3A5F]">Configuracion general</h1>
      <form className="elc-card mt-6 grid gap-4 p-5 md:grid-cols-2" onSubmit={handleSubmit}>
        <label className="text-sm">
          Nombre de la academia
          <input className="mt-1 w-full rounded-md border border-slate-300 p-2" value={nombreAcademia} onChange={(e) => setNombreAcademia(e.target.value)} />
        </label>
        <label className="text-sm">
          Telefono
          <input className="mt-1 w-full rounded-md border border-slate-300 p-2" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </label>
        <label className="text-sm">
          Tarifa mensual
          <input className="mt-1 w-full rounded-md border border-slate-300 p-2" type="number" step="0.01" value={tarifaMensual} onChange={(e) => setTarifaMensual(e.target.value)} />
        </label>
        <label className="text-sm">
          Tarifa semanal
          <input className="mt-1 w-full rounded-md border border-slate-300 p-2" type="number" step="0.01" value={tarifaSemanal} onChange={(e) => setTarifaSemanal(e.target.value)} />
        </label>
        <button type="submit" className="rounded-md bg-[#1E3A5F] px-4 py-2 text-white">
          Guardar
        </button>
      </form>
    </main>
  );
}
