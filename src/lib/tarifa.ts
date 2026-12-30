import { api } from "./api";

// Tarifa semanal por defecto. La fuente de verdad es
// ConfiguracionGeneral.tarifaSemanal (la definen en Configuración y la
// aplica el backend al calcular montos); este valor solo respalda el caso
// en que la configuración no exista o esté en 0.
export const DEFAULT_TARIFA_SEMANAL = 125;

/** Tarifa semanal vigente, con respaldo si la configuración no está lista. */
export async function fetchTarifaSemanal(): Promise<number> {
  try {
    const res = await api<{ config: { tarifaSemanal?: string | number } | null }>("/configuracion");
    const value = Number(res.config?.tarifaSemanal);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TARIFA_SEMANAL;
  } catch {
    return DEFAULT_TARIFA_SEMANAL;
  }
}
