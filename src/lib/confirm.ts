// Confirmación con interfaz propia (promesa), en lugar de window.confirm.
// El host se monta una vez en el layout del dashboard; si no está montado
// (p.ej. una página fuera del dashboard), cae al diálogo nativo.
type PendingConfirm = {
  title: string;
  message: string;
  resolve: (accepted: boolean) => void;
};

let listener: ((pending: PendingConfirm) => void) | null = null;

export function onConfirmPending(cb: (pending: PendingConfirm) => void): () => void {
  listener = cb;
  return () => {
    if (listener === cb) listener = null;
  };
}

export function confirmAction(message: string, title = "Confirmar"): Promise<boolean> {
  if (!listener) {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise<boolean>((resolve) => {
    listener!({ title, message, resolve });
  });
}
