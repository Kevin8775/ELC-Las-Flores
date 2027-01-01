"use client";

import { useSyncExternalStore } from "react";

// Estado de colapso del sidebar de escritorio, persistido en localStorage
// y compartido entre el layout (margen del contenido) y el propio sidebar.
// Se usa useSyncExternalStore para leer el valor guardado sin setState
// dentro de un effect (regla react-hooks/set-state-in-effect) y sin
// provocar mismatch de hidratacion: en el servidor siempre arranca expandido.
const STORAGE_KEY = "elc-sidebar-collapsed";

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

export function setSidebarCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    // Almacenamiento no disponible (modo privado, cuotas): seguimos en memoria.
  }
  for (const listener of listeners) listener();
}

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
