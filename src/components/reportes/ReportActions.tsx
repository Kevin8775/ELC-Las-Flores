"use client";

import { Download, Printer } from "lucide-react";

interface ReportActionsProps {
  onExport: () => void;
  exportDisabled?: boolean;
  exportLabel?: string;
  printDisabled?: boolean;
}

/** Botones comunes de los reportes: imprimir (vista HTML) y exportar CSV. */
export function ReportActions({
  onExport,
  exportDisabled,
  exportLabel = "Exportar CSV",
  printDisabled,
}: ReportActionsProps) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        disabled={printDisabled}
        className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-semibold text-[#1E3A5F] transition hover:border-[#1E3A5F]/40 disabled:opacity-50"
      >
        <Printer className="h-4 w-4" aria-hidden="true" />
        Imprimir
      </button>
      <button
        type="button"
        onClick={onExport}
        disabled={exportDisabled}
        className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#2E5587] disabled:opacity-50"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {exportLabel}
      </button>
    </div>
  );
}
