"use client";

import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { onConfirmPending } from "@/lib/confirm";

type PendingConfirm = {
  title: string;
  message: string;
  resolve: (accepted: boolean) => void;
};

// Diálogo de confirmación compartido: se monta una vez en el layout del
// dashboard y lo usa confirmAction() desde cualquier página.
export function ConfirmDialog() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  useEffect(() => onConfirmPending(setPending), []);

  function settle(accepted: boolean) {
    pending?.resolve(accepted);
    setPending(null);
  }

  return (
    // z por encima de los modales de página (también z-50) para que el
    // diálogo de confirmación siempre quede visible.
    <div className="relative z-[60]">
      <Modal
        open={pending !== null}
        onClose={() => settle(false)}
        title={pending?.title ?? "Confirmar"}
        className="max-w-md"
      >
        <p className="text-sm text-slate-600">{pending?.message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => settle(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="accent" onClick={() => settle(true)}>
            Confirmar
          </Button>
        </div>
      </Modal>
    </div>
  );
}
