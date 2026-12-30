// Formateo compartido del panel: el dinero y las fechas se muestran igual
// en todas las pantallas (antes cada página armaba su propio string).

const LOCALE = "es-NI";

/** C$ 1,250 — acepta number o el string que devuelve Prisma (Decimal). */
export function formatMoney(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? NaN);
  if (!Number.isFinite(n)) return "C$ 0";
  return `C$ ${n.toLocaleString(LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

/** 15 ene 2026 — "—" si el valor falta o no es una fecha válida. */
export function formatDate(
  value: string | number | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (value === null || value === undefined || value === "") return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(LOCALE, options ?? { year: "numeric", month: "short", day: "numeric" });
}

/** 15 ene 2026, 09:30 */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
