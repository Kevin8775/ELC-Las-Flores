"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Loader2, Pause, Play, Quote, Send } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import CardSwap, { Card } from "./CardSwap";
import Folder from "./Folder";

type Testimonial = {
  id: string;
  nombre: string;
  texto: string;
  rol?: string;
};

/** Contenido de una tarjeta: texto recortado a 4 líneas (todas iguales).
    En el mazo se pasa onReadMore para el "Leer más" (abre el Modal); en la
    carpeta de desktop no, porque el clic ya hace zoom con el texto completo. */
function TestimonialBody({ item, onReadMore }: { item: Testimonial; onReadMore?: () => void }) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (el) setTruncated(el.scrollHeight > el.clientHeight + 1);
  }, [item.texto]);

  return (
    <div className="flex h-full flex-col p-5 sm:p-6">
      <Quote className="h-7 w-7 text-primary/10" />
      {/* Altura fija de 4 líneas: todas las tarjetas miden igual, corto o largo. */}
      <p ref={textRef} className="testimonial-text mt-3 line-clamp-4 text-sm leading-6 text-slate-600">
        &ldquo;{item.texto}&rdquo;
      </p>
      <div className="mt-2 h-5">
        {truncated && onReadMore && (
          <button
            type="button"
            onClick={onReadMore}
            className="text-sm font-semibold text-primary transition hover:text-primary-light"
          >
            Leer más
          </button>
        )}
      </div>
      <div className="mt-auto flex items-center gap-3 border-t border-slate-100 pt-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
          {item.nombre.charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{item.nombre}</p>
          <p className="min-h-[16px] truncate text-xs text-slate-500">{item.rol || "\u00A0"}</p>
        </div>
      </div>
    </div>
  );
}

export function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [nombre, setNombre] = useState("");
  const [texto, setTexto] = useState("");
  const [rol, setRol] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    api<{ testimonios: Testimonial[] }>("/testimonios")
      .then((data) => setTestimonials(data.testimonios))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Breakpoints de la carpeta de desktop: definen cuántos testimonios entran
  // en el abanico y a qué tamaño se dibuja, para que quepa siempre sin
  // desbordar el contenedor (el abanico mide ~2.4× el ancho de la carpeta).
  const [wide, setWide] = useState(false);
  const [roomy, setRoomy] = useState(false);
  useEffect(() => {
    const mqWide = window.matchMedia("(min-width: 1024px)");
    const mqRoomy = window.matchMedia("(min-width: 1200px)");
    const update = () => {
      setWide(mqWide.matches);
      setRoomy(mqRoomy.matches);
    };
    update();
    mqWide.addEventListener("change", update);
    mqRoomy.addEventListener("change", update);
    return () => {
      mqWide.removeEventListener("change", update);
      mqRoomy.removeEventListener("change", update);
    };
  }, []);

  // Desktop: hasta 6 testimonios en la carpeta; tablet (768–1023): 4, para
  // que las tarjetas no queden diminutas. El mazo móvil muestra todos.
  const folderItems = useMemo(
    () =>
      testimonials
        .slice(0, wide ? 6 : 4)
        .map((item) => ({ content: <TestimonialBody item={item} /> })),
    [testimonials, wide]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !texto.trim()) return;
    setSending(true);
    setError("");

    try {
      await api("/testimonios", {
        method: "POST",
        body: JSON.stringify({ nombre: nombre.trim(), texto: texto.trim(), rol: rol.trim() || undefined }),
        skipAuth: true,
      });
      setSent(true);
      setNombre("");
      setTexto("");
      setRol("");
    } catch {
      setError("Ocurrió un error al enviar tu testimonio. Intenta de nuevo.");
    } finally {
      setSending(false);
    }
  };

  const open = openIndex !== null ? testimonials[openIndex] : null;

  return (
    <section id="testimonios" className="relative bg-white py-16 sm:py-24">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#f8fbff_0%,#f0f6ff_50%,#f8fbff_100%)]" />
      <div className="relative mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">Lo que dicen de nosotros</h2>
        </div>

        {loading ? (
          <div className="mt-12 grid animate-fade-in gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="mt-4 space-y-2">
                  <div className="h-3 w-full rounded bg-slate-200" />
                  <div className="h-3 w-5/6 rounded bg-slate-200" />
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-200" />
                  <div className="h-3 w-24 rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : testimonials.length === 0 ? (
          <p className="mt-12 py-8 text-center text-sm text-slate-500">
            Todavía no hay testimonios publicados. Puedes dejar el primero.
          </p>
        ) : (
          <div className="mt-12 animate-fade-in">
            {/* Desktop: carpeta animada con el abanico de testimonios.
                pt-16: las tarjetas abanicadas sobresalen por encima de la
                carpeta y no deben tocar el título. */}
            <div className="hidden justify-center pt-16 md:flex">
              <Folder
                mode="flap"
                variant="solid"
                layout="spread"
                color="#1e3a5f"
                theme="light"
                label="Testimonios"
                items={folderItems}
                size={roomy ? 2.05 : wide ? 1.85 : 1.45}
                defaultOpen
                openOn="click"
                peek
                intro
                draggable={false}
                zoomOnClick
              />
            </div>

            {/* Móvil: mazo de tarjetas. Sin altura fija: el sizer calcula su
                alto con el aspect-ratio y el escalado queda idéntico (antes
                el contenedor fijo dejaba ~100px de aire fantasma). */}
            <div className="md:hidden">
              <CardSwap
                label="Testimonios"
                autoplay={!paused}
                onCardClick={(index, isFront) => {
                  if (isFront) setOpenIndex(index);
                }}
              >
                {testimonials.map((item, index) => (
                  <Card key={item.id}>
                    <TestimonialBody item={item} onReadMore={() => setOpenIndex(index)} />
                  </Card>
                ))}
              </CardSwap>
            </div>

            {/* Pausa manual (WCAG 2.2.2): solo el mazo se mueve solo de
                forma indefinida; la carpeta no tiene autoplay y es de
                desktop. Con movimiento reducido nunca arranca. */}
            {testimonials.length >= 2 && !reduce && (
              <div className="mt-2 flex justify-center md:hidden">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-pressed={paused}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-primary/40 hover:text-primary"
                >
                  {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  {paused ? "Reanudar" : "Pausar"}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mx-auto mt-14 max-w-lg">
          <div className="elc-card-pro p-8">
            <h3 className="text-center font-serif text-xl font-bold text-primary">Comparte tu experiencia</h3>
            <p className="mt-2 text-center text-sm text-slate-500">Tu opinión ayuda a otros a conocer nuestra institución.</p>

            {sent ? (
              <div className="mt-6 rounded-2xl bg-green-50 p-6 text-center">
                <p className="font-semibold text-green-800">Gracias por compartir tu experiencia.</p>
                <p className="mt-1 text-sm text-green-600">Será revisada por nuestros administradores antes de publicarse.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="t-nombre" className="sr-only">Tu nombre</label>
                  <input
                    id="t-nombre"
                    type="text"
                    placeholder="Tu nombre"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                <div>
                  <label htmlFor="t-texto" className="sr-only">Tu experiencia</label>
                  <textarea
                    id="t-texto"
                    placeholder="Escribe tu experiencia..."
                    rows={4}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    required
                    className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                <div>
                  <label htmlFor="t-rol" className="sr-only">Tu rol</label>
                  <input
                    id="t-rol"
                    type="text"
                    placeholder="Tu rol (opcional): Madre de familia, Estudiante"
                    value={rol}
                    onChange={(e) => setRol(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/15 transition hover:-translate-y-0.5 hover:bg-primary-light disabled:opacity-60"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {sending ? "Enviando..." : "Enviar testimonio"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={open !== null}
        onClose={() => setOpenIndex(null)}
        title={open?.nombre ?? ""}
        className="max-w-lg"
      >
        <p className="text-slate-600">&ldquo;{open?.texto}&rdquo;</p>
        <p className="mt-4 text-sm font-semibold text-slate-900">{open?.nombre}</p>
        {open?.rol && <p className="text-xs text-slate-500">{open.rol}</p>}
      </Modal>
    </section>
  );
}
