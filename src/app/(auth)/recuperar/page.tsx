"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { apiPost } from "@/lib/api";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function RecuperarPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiPost("/auth/forgot-password", { email });
      setMessage("Si el correo existe, te enviamos un enlace de recuperacion.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al enviar el correo");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-surface-muted p-4">
      <ThemeToggle className="fixed right-4 top-4 z-20" />
      <section className="w-full max-w-md rounded-2xl bg-surface-raised p-8 shadow-lg">
        <h1 className="text-center font-serif text-2xl font-bold text-[#1E3A5F]">Recuperar contrasena</h1>
        <p className="mt-2 text-center text-sm text-ink-subtle">
          Ingresa tu correo y te enviamos un enlace para restablecer la contrasena.
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm">
            Correo electronico
            <input
              type="email"
              required
              className="mt-1 w-full rounded-md border border-line-strong p-2"
              placeholder="admin@elc.edu.ni"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" disabled={loading} className="w-full rounded-md bg-[#1E3A5F] py-2 font-semibold text-white disabled:opacity-50">
            {loading ? "Enviando..." : "Enviar enlace"}
          </button>
        </form>
        {message && <p className="mt-4 text-center text-sm">{message}</p>}
        <p className="mt-4 text-center text-sm">
          <Link href="/" className="text-[#2E5587] underline">
            Volver a la pagina principal
          </Link>
        </p>
      </section>
    </main>
  );
}
