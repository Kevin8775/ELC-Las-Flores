"use client";

import { formatMoney } from "@/lib/format";

export type IngresoMes = {
  mes: string;
  label: string;
  ingresos: number;
};

function dineroCompacto(valor: number): string {
  if (valor >= 1_000_000) return `C$ ${(valor / 1_000_000).toFixed(1)}M`;
  if (valor >= 1_000) return `C$ ${(valor / 1_000).toFixed(1)}k`;
  return `C$ ${Math.round(valor)}`;
}

/** Gráfica de barras SVG de ingresos por mes (sin librerías externas). */
export function IngresosBarChart({ data }: { data: IngresoMes[] }) {
  const width = 560;
  const height = 240;
  const padding = { top: 28, right: 16, bottom: 34, left: 56 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const maxValor = Math.max(...data.map((d) => d.ingresos), 0);
  const techo = maxValor > 0 ? Math.ceil(maxValor / 500) * 500 : 500;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(techo * f));
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.min(46, slot * 0.58);

  return (
    <div className="w-full">
      {maxValor === 0 && (
        <p className="-mb-2 text-xs text-slate-400">Sin ingresos registrados en los últimos 6 meses.</p>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Ingresos de los últimos seis meses"
      >
        <title>Ingresos de los últimos seis meses</title>
        {ticks.map((tick) => {
          const y = padding.top + plotH - (tick / techo) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray={tick === 0 ? undefined : "4 4"}
              />
              <text
                x={padding.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400"
                fontSize="10"
              >
                {dineroCompacto(tick)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const barH = techo > 0 ? (d.ingresos / techo) * plotH : 0;
          const x = padding.left + i * slot + (slot - barW) / 2;
          const y = padding.top + plotH - barH;
          return (
            <g key={d.mes}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(barH, 0)}
                rx={6}
                fill={i === data.length - 1 ? "#F4C430" : "#1E3A5F"}
                opacity={i === data.length - 1 ? 1 : 0.85}
              >
                <title>{`${d.label}: ${formatMoney(d.ingresos)}`}</title>
              </rect>
              {d.ingresos > 0 && (
                <text
                  x={x + barW / 2}
                  y={Math.max(y - 6, padding.top - 8)}
                  textAnchor="middle"
                  className="fill-slate-500"
                  fontSize="9"
                  fontWeight="600"
                >
                  {dineroCompacto(d.ingresos)}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-500"
                fontSize="11"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export type SegmentoDonut = {
  label: string;
  value: number;
  color: string;
};

/** Gráfica de dona SVG con leyenda (ej. estudiantes por nivel). */
export function DonutChart({
  data,
  titulo,
  centroLabel = "Total",
}: {
  data: SegmentoDonut[];
  titulo: string;
  centroLabel?: string;
}) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  const radius = 54;
  const circunferencia = 2 * Math.PI * radius;
  let acumulado = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
      <svg
        viewBox="0 0 160 160"
        className="h-40 w-40 shrink-0"
        role="img"
        aria-label={titulo}
      >
        <title>{titulo}</title>
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="18"
        />
        {total > 0 &&
          data.map((d) => {
            if (d.value <= 0) return null;
            const fraccion = d.value / total;
            const dash = fraccion * circunferencia;
            const offset = -acumulado * circunferencia;
            acumulado += fraccion;
            return (
              <circle
                key={d.label}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={d.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circunferencia - dash}`}
                strokeDashoffset={offset}
                transform="rotate(-90 80 80)"
              >
                <title>{`${d.label}: ${d.value}`}</title>
              </circle>
            );
          })}
        <text
          x="80"
          y="76"
          textAnchor="middle"
          className="fill-slate-900"
          fontSize="26"
          fontWeight="800"
        >
          {total}
        </text>
        <text
          x="80"
          y="94"
          textAnchor="middle"
          className="fill-slate-400"
          fontSize="10"
          letterSpacing="0.12em"
        >
          {centroLabel.toUpperCase()}
        </text>
      </svg>
      <ul className="space-y-2 text-sm">
        {data.map((d) => {
          const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
          return (
            <li key={d.label} className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: d.color }}
                aria-hidden="true"
              />
              <span className="text-slate-600">{d.label}</span>
              <span className="ml-auto font-semibold text-slate-900">
                {d.value}
                <span className="ml-1 text-xs font-normal text-slate-400">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Barras horizontales de estados de pago. */
export function EstadosPagoBars({
  data,
}: {
  data: Array<{ label: string; value: number; color: string }>;
}) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
        return (
          <div key={d.label}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">{d.label}</span>
              <span className="text-slate-400">
                {d.value} · {pct}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: d.color }}
              />
            </div>
          </div>
        );
      })}
      {total === 0 && <p className="text-xs text-slate-400">Sin pagos registrados.</p>}
    </div>
  );
}
