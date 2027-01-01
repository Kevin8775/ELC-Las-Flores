"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { ChevronDown, Loader2, PenLine, Send } from "lucide-react";

type NoticiaImagen = {
  id: string;
  url: string;
  alt: string | null;
};

type Noticia = {
  id: string;
  titulo: string;
  categoria: string;
  createdAt: string;
  imagenes: NoticiaImagen[];
};

export function NewsSection() {
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [loading, setLoading] = useState(true);
  const [correo, setCorreo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  // El formulario de comentarios detrás de un botón (no a la vista de
  // inmediato): al abrir espera el despliegue para enfocar el primer
  // campo; al cerrar devuelve el foco al botón (WCAG 2.4.3).
  const [formOpen, setFormOpen] = useState(false);
  const formToggleRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusTimer = useRef(0);

  useEffect(() => {
    api<{ noticias: Noticia[] }>("/noticias")
      .then((data) => setNoticias(data.noticias))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString("es-NI", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correo.trim() || !mensaje.trim()) return;
    setSending(true);
    setError("");

    try {
      await api("/comentarios", {
        method: "POST",
        body: JSON.stringify({ correo: correo.trim(), mensaje: mensaje.trim() }),
        skipAuth: true,
      });
      setSent(true);
      setCorreo("");
      setMensaje("");
    } catch {
      setError("Ocurrió un error al enviar tu comentario. Intenta de nuevo.");
    } finally {
      setSending(false);
    }
  };

  // Despliegue del formulario de comentario tras su botón.
  const toggleForm = (): void => {
    const willOpen = !formOpen;
    setFormOpen(willOpen);
    window.clearTimeout(focusTimer.current);
    if (willOpen) {
      // Enfoca el primer campo cuando el panel terminó de desplegarse.
      focusTimer.current = window.setTimeout(() => {
        formRef.current?.querySelector<HTMLElement>("input, textarea")?.focus();
      }, 320);
    } else {
      // Al cerrar, el foco vuelve al botón (WCAG 2.4.3).
      requestAnimationFrame(() => formToggleRef.current?.focus());
    }
  };
  useEffect(() => () => window.clearTimeout(focusTimer.current), []);

  const items = noticias;

  return (
    <section id="noticias" className="bg-surface-raised py-12 sm:py-16">
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">Noticias y novedades</h2>
          <p className="max-w-xl text-ink-subtle">Comunicados, eventos y logros que publica el centro.</p>
        </div>

        <div
          key={loading ? "skeleton" : "content"}
          className="mt-10 animate-fade-in border-t border-line"
        >
          {loading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex animate-pulse items-center gap-6 border-b border-line py-6">
                  <div className="h-20 w-32 shrink-0 rounded-xl bg-surface-strong md:h-24 md:w-56" />
                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-24 rounded bg-surface-strong" />
                    <div className="h-6 w-2/3 rounded bg-surface-strong" />
                  </div>
                </div>
              ))
            : items.length === 0
            ? <p className="py-8 text-center text-sm text-ink-subtle">Aún no hay noticias publicadas.</p>
            : items.slice(0, 6).map((item) => {
                const firstImage = item.imagenes?.[0];
                return (
                  <article
                    key={item.id}
                    className="flex flex-col gap-4 border-b border-line py-6 md:flex-row md:items-center md:gap-6"
                  >
                    {firstImage && (
                      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl md:w-56">
                        <Image
                          src={firstImage.url}
                          alt={firstImage.alt || item.titulo}
                          fill
                          className="object-cover"
                          sizes="(max-width: 768px) 100vw, 224px"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-light">
                          {item.categoria}
                        </span>
                        <span className="text-xs text-ink-subtle">{formatDate(item.createdAt)}</span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-ink md:text-xl">{item.titulo}</h3>
                    </div>
                  </article>
                );
              })}
        </div>

        <div className="mx-auto mt-14 max-w-lg">
          <div className="elc-card-pro p-8">
            <h3 className="text-center font-serif text-xl font-bold text-primary">Comenta una noticia</h3>
            <p className="mt-2 text-center text-sm text-ink-subtle">Tu comentario lo revisa el equipo antes de publicarlo.</p>

            {sent ? (
              <div className="mt-6 rounded-2xl bg-green-50 p-6 text-center">
                <p className="font-semibold text-green-800">Gracias por tu comentario.</p>
                <p className="mt-1 text-sm text-green-600">Será revisado por nuestros administradores.</p>
              </div>
            ) : (
              <>
                <button
                  ref={formToggleRef}
                  type="button"
                  onClick={toggleForm}
                  aria-expanded={formOpen}
                  aria-controls="form-comentario"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised px-6 py-3 text-sm font-bold text-ink-mid transition hover:border-primary/40 hover:text-primary"
                >
                  <PenLine className="h-4 w-4" />
                  Escribir un comentario
                  <ChevronDown className={`h-4 w-4 transition-transform ${formOpen ? "rotate-180" : ""}`} />
                </button>
                {/* Despliegue con animación de altura (grid 0fr → 1fr):
                    el form es el hijo del grid y lleva min-h-0 + overflow
                    para poder colapsar. Cerrado, inert saca los campos del
                    orden de tabulación; el bloque global de
                    prefers-reduced-motion deja la transición instantánea. */}
                <div
                  id="form-comentario"
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                >
                  <form
                    ref={formRef}
                    onSubmit={handleSubmit}
                    inert={!formOpen}
                    className="min-h-0 space-y-4 overflow-hidden"
                  >
                    {/* Sin margen/padding en el form: como es el hijo del
                        grid, su margin-box inflaría la pista 0fr y el panel
                        nunca colapsaría a 0. El hueco va en el primer
                        campo, dentro del recorte. */}
                    <div className="mt-4">
                      <label htmlFor="c-correo" className="sr-only">Tu correo electrónico</label>
                      <input
                        id="c-correo"
                        type="email"
                        placeholder="Tu correo electrónico"
                        value={correo}
                        onChange={(e) => setCorreo(e.target.value)}
                        required
                        className="w-full rounded-xl border border-line px-4 py-3 text-sm placeholder:text-ink-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-mensaje" className="sr-only">Tu comentario</label>
                      <textarea
                        id="c-mensaje"
                        placeholder="Escribe tu comentario..."
                        rows={4}
                        value={mensaje}
                        onChange={(e) => setMensaje(e.target.value)}
                        required
                        className="w-full resize-none rounded-xl border border-line px-4 py-3 text-sm placeholder:text-ink-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                      />
                    </div>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/15 transition hover:-translate-y-0.5 hover:bg-primary-light disabled:opacity-60"
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      {sending ? "Enviando..." : "Enviar comentario"}
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
