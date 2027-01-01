"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiPost } from "@/lib/api";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

function RestablecerContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <main className="min-h-screen grid place-items-center bg-surface-muted p-4">
        <ThemeToggle className="fixed right-4 top-4 z-20" />
        <p className="text-ink-subtle">Enlace de recuperacion invalido o incompleto.</p>
      </main>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirm) {
      setError("Las contrasenas no coinciden");
      return;
    }
    setLoading(true);
    try {
      await apiPost("/auth/reset-password", { token, newPassword });
      toast.success("Contrasena actualizada. Inicia sesion con tu nueva contrasena.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al restablecer la contrasena");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-surface-muted p-4">
      <ThemeToggle className="fixed right-4 top-4 z-20" />
      <section className="w-full max-w-md rounded-2xl bg-surface-raised p-8 shadow-lg">
        <h1 className="text-center font-serif text-2xl font-bold text-[#1E3A5F]">Restablecer contrasena</h1>
        <p className="mt-2 text-center text-sm text-ink-subtle">Elige una nueva contrasena para tu cuenta.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm">
            Nueva contrasena
            <input type="password" required minLength={8} className="mt-1 w-full rounded-md border border-line-strong p-2" placeholder="********" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </label>
          <label className="block text-sm">
            Confirmar contrasena
            <input type="password" required minLength={8} className="mt-1 w-full rounded-md border border-line-strong p-2" placeholder="********" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading} className="w-full rounded-md bg-[#1E3A5F] py-2 font-semibold text-white disabled:opacity-50">
            {loading ? "Guardando..." : "Restablecer"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default function RestablecerPage() {
  return (
    <Suspense fallback={null}>
      <RestablecerContent />
    </Suspense>
  );
}
