import { prisma } from "./prisma";

// Tarifa semanal por defecto. La fuente de verdad es
// ConfiguracionGeneral.tarifaSemanal; este valor respalda el caso en que
// la configuración no exista o esté en 0 (el panel permite guardar 0).
export const DEFAULT_TARIFA_SEMANAL = 125;

export async function getTarifaSemanal(): Promise<number> {
  try {
    const config = await prisma.configuracionGeneral.findFirst({
      select: { tarifaSemanal: true },
    });
    const value = Number(config?.tarifaSemanal ?? 0);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_TARIFA_SEMANAL;
  } catch (error) {
    console.error(error);
    return DEFAULT_TARIFA_SEMANAL;
  }
}
