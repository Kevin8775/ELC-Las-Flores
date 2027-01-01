"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { homeForRole } from "@/lib/access";
import { Eye, EyeOff } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const user = await login(
        emailRef.current?.value ?? "",
        passwordRef.current?.value ?? "",
        remember
      );
      router.push(homeForRole(user.role));
    } catch (err) {
      // Mostrar el error real: 401 = credenciales incorrectas, 429 = rate
      // limit (con minutos de espera), 5xx = fallo del servidor, y un
      // TypeError de fetch = no se pudo conectar. Antes todo se mostraba
      // como "Credenciales invalidas", incluso un servidor caído.
      const message = err instanceof Error ? err.message : "";
      if (err instanceof TypeError) {
        setError("No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.");
      } else if (message === "Credenciales invalidas") {
        setError("Credenciales invalidas. Verifica tu correo y contrasena.");
      } else if (message) {
        setError(message);
      } else {
        setError("Credenciales invalidas. Verifica tu correo y contrasena.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-surface-muted p-4">
      <ThemeToggle className="fixed right-4 top-4 z-20" />
      <section className="w-full max-w-md rounded-2xl bg-surface-raised p-8 shadow-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-surface-muted">
            <Image src="/LogoELCLFM.webp" alt="ELC Las Flores" width={80} height={80} className="h-full w-full object-contain p-1" />
          </div>
          <p className="text-sm font-semibold text-[#2E5587]">ELC Las Flores</p>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#1E3A5F]">Iniciar sesion</h1>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm">
            Correo electronico
            <input ref={emailRef} type="email" className="mt-1 w-full rounded-md border border-line-strong p-2" placeholder="admin@elc.edu.ni" required />
          </label>
          <label className="block text-sm">
            Contrasena
            <div className="relative mt-1">
              <input ref={passwordRef} type={showPassword ? "text" : "password"} className="w-full rounded-md border border-line-strong p-2 pr-10" placeholder="********" required />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-muted">
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </label>
          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Recordarme
          </label>
          <button type="submit" disabled={loading} className="w-full rounded-md bg-[#1E3A5F] py-2 font-semibold text-white disabled:opacity-50">
            {loading ? "Entrando..." : "Entrar"}
          </button>
          <p className="text-center text-sm">
            <Link href="/recuperar" className="text-[#2E5587] underline">
              ¿Olvidaste tu contrasena?
            </Link>
          </p>
          <p className="text-center text-sm">
            <Link href="/" className="text-[#2E5587] underline">
              Volver a la pagina principal
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
