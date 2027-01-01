"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Loader2, Pause, Play, PenLine, ChevronDown, Quote, Send } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import CardSwap, { Card } from "./CardSwap";
import Folder from "./Folder";
import { useTheme } from "@/lib/theme";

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
      <p ref={textRef} className="testimonial-text mt-3 line-clamp-4 text-sm leading-6 text-ink-muted">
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
      <div className="mt-auto flex items-center gap-3 border-t border-line-soft pt-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
          {item.nombre.charAt(0)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{item.nombre}</p>
          <p className="min-h-[16px] truncate text-xs text-ink-subtle">{item.rol || "\u00A0"}</p>
        </div>
      </div>
    </div>
  );
}

/** Los controles que viven fuera de la carpeta (paginador y pausa) usan un
    listener nativo de pointerdown con stopPropagation: el stopPropagation
    sintético de React no corta la propagación nativa que escucha el
    documento, y esos clics contarían como "clic fuera" (closeOnOutsideClick)
    y cerrarían la carpeta. */
function stopPointerPropagation(e: PointerEvent) {
  e.stopPropagation();
}

export function TestimonialsSection() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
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
  // El formulario de testimonio detrás de un botón (no a la vista de
  // inmediato): al abrir espera el despliegue para enfocar el primer
  // campo; al cerrar devuelve el foco al botón (WCAG 2.4.3).
  const [formOpen, setFormOpen] = useState(false);
  const formToggleRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusTimer = useRef(0);
  // Carpeta controlada: el ciclo de página (cierra → cambia → reabre) se
  // maneja desde el padre; los cambios del usuario (clic, Esc, clic fuera)
  // llegan por onOpenChange.
  const [folderOpen, setFolderOpen] = useState(true);
  const [page, setPage] = useState(0);
  const pauseRef = useRef<HTMLButtonElement | null>(null);
  // Ref callbacks: el botón de pausa y el paginador se montan con los
  // datos, así que los listeners se enganchan y desenganchan con ellos.
  const attachPauseRef = useCallback((el: HTMLButtonElement | null) => {
    pauseRef.current?.removeEventListener("pointerdown", stopPointerPropagation);
    pauseRef.current = el;
    el?.addEventListener("pointerdown", stopPointerPropagation);
  }, []);
  const pagerRef = useRef<HTMLDivElement | null>(null);
  const attachPagerRef = useCallback((el: HTMLDivElement | null) => {
    pagerRef.current?.removeEventListener("pointerdown", stopPointerPropagation);
    pagerRef.current = el;
    el?.addEventListener("pointerdown", stopPointerPropagation);
  }, []);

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
  const [onFolder, setOnFolder] = useState(false);
  useEffect(() => {
    const mqWide = window.matchMedia("(min-width: 1024px)");
    const mqRoomy = window.matchMedia("(min-width: 1200px)");
    const mqFolder = window.matchMedia("(min-width: 768px)");
    const update = () => {
      setWide(mqWide.matches);
      setRoomy(mqRoomy.matches);
      setOnFolder(mqFolder.matches);
    };
    update();
    mqWide.addEventListener("change", update);
    mqRoomy.addEventListener("change", update);
    mqFolder.addEventListener("change", update);
    return () => {
      mqWide.removeEventListener("change", update);
      mqRoomy.removeEventListener("change", update);
      mqFolder.removeEventListener("change", update);
    };
  }, []);

  // Desktop: páginas de 6 tarjetas (≥1024) o 4 (768–1023), para que no
  // queden diminutas. Por debajo de 768 no hay carpeta (la sección usa el
  // mazo móvil, que muestra todos los testimonios).
  const pageSize = wide ? 6 : 4;
  const pages = onFolder ? Math.max(1, Math.ceil(testimonials.length / pageSize)) : 1;

  // Si la ventana (o los datos) reducen las páginas, se muestra la primera
  // sin un effect: valor derivado en render (el estado crudo queda fuera de
  // rango y el paginador lo normaliza al volver a medir).
  const currentPage = page >= pages ? 0 : page;

  const folderItems = useMemo(() => {
    const start = onFolder ? currentPage * pageSize : 0;
    return testimonials
      .slice(start, start + pageSize)
      .map((item) => ({ content: <TestimonialBody item={item} /> }));
  }, [testimonials, onFolder, currentPage, pageSize]);

  // Cambio de página manual con la coreografía que ya funcionaba en la
  // rotación: cierra, cambia de página (+1.4s) y reabre (+1.6s), para que
  // el cambio se vea animado. Con movimiento reducido el cambio es
  // instantáneo y sin cerrar. No hay rotación automática en desktop: la
  // página la controla quien navega (paginador de mini-carpetas).
  const cycleTimers = useRef<number[]>([]);
  const clearCycle = useCallback(() => {
    cycleTimers.current.forEach((t) => clearTimeout(t));
    cycleTimers.current = [];
  }, []);
  useEffect(() => clearCycle, [clearCycle]);

  const goToPage = (target: number) => {
    if (!onFolder || target === currentPage) return;
    clearCycle();
    if (reduce) {
      setPage(target);
      return;
    }
    setFolderOpen(false);
    cycleTimers.current.push(window.setTimeout(() => setPage(target), 1400));
    cycleTimers.current.push(window.setTimeout(() => setFolderOpen(true), 1600));
  };

  // Despliegue del formulario de testimonio tras su botón.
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
    <section id="testimonios" className="relative bg-surface-raised py-16 sm:py-24">
      <div className="elc-section-alt absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">Lo que dicen de nosotros</h2>
        </div>

        {loading ? (
          <div className="mt-12 grid animate-fade-in gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-line bg-surface-raised p-6 shadow-sm">
                <div className="h-4 w-3/4 rounded bg-surface-strong" />
                <div className="mt-4 space-y-2">
                  <div className="h-3 w-full rounded bg-surface-strong" />
                  <div className="h-3 w-5/6 rounded bg-surface-strong" />
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-surface-strong" />
                  <div className="h-3 w-24 rounded bg-surface-strong" />
                </div>
              </div>
            ))}
          </div>
        ) : testimonials.length === 0 ? (
          <p className="mt-12 py-8 text-center text-sm text-ink-subtle">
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
                color={isDark ? "#2e5587" : "#1e3a5f"}
                paperColor={isDark ? "#2a2735" : "#ffffff"}
                theme={isDark ? "dark" : "light"}
                label="Testimonios"
                items={folderItems}
                size={roomy ? 2.05 : wide ? 1.85 : 1.45}
                fitCount={pageSize}
                open={folderOpen}
                onOpenChange={setFolderOpen}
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
                theme={isDark ? "dark" : "light"}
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

            {/* Paginador de la carpeta (solo desktop): mini-carpetas
                numeradas, una por página. El clic cierra, cambia de página
                y reabre; el listener nativo del contenedor evita que el
                clic cuente como "clic fuera" y cierre la carpeta. Con una
                sola página no se muestra (no hay nada que paginar). */}
            {onFolder && pages > 1 && (
              <div
                ref={attachPagerRef}
                role="group"
                aria-label="Páginas de testimonios"
                className="mt-2 flex justify-end gap-2"
              >
                {Array.from({ length: pages }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => goToPage(i)}
                    aria-label={`Página ${i + 1} de ${pages}`}
                    aria-current={i === currentPage ? "page" : undefined}
                    className={`min-w-9 rounded-t-md rounded-b-lg px-3 py-2 text-sm font-bold shadow-sm transition ${
                      i === currentPage
                        ? "bg-primary text-white"
                        : "border border-line bg-surface-raised text-ink-subtle hover:border-primary/40 hover:text-primary"
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}

            {/* Pausa del mazo móvil (WCAG 2.2.2): en desktop no hay
                movimiento automático, solo navegación manual con las
                mini-carpetas de arriba. */}
            {!onFolder && testimonials.length >= 2 && !reduce && (
              <div className="mt-2 flex justify-center">
                <button
                  ref={attachPauseRef}
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-pressed={paused}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-raised px-4 py-2 text-sm font-semibold text-ink-muted shadow-sm transition hover:border-primary/40 hover:text-primary"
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
            <p className="mt-2 text-center text-sm text-ink-subtle">Tu opinión ayuda a otros a conocer nuestra institución.</p>

            {sent ? (
              <div className="mt-6 rounded-2xl bg-green-50 p-6 text-center">
                <p className="font-semibold text-green-800">Gracias por compartir tu experiencia.</p>
                <p className="mt-1 text-sm text-green-600">Será revisada por nuestros administradores antes de publicarse.</p>
              </div>
            ) : (
              <>
                <button
                  ref={formToggleRef}
                  type="button"
                  onClick={toggleForm}
                  aria-expanded={formOpen}
                  aria-controls="form-testimonio"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised px-6 py-3 text-sm font-bold text-ink-mid transition hover:border-primary/40 hover:text-primary"
                >
                  <PenLine className="h-4 w-4" />
                  Dejar tu testimonio
                  <ChevronDown className={`h-4 w-4 transition-transform ${formOpen ? "rotate-180" : ""}`} />
                </button>
                {/* Despliegue con animación de altura (grid 0fr → 1fr):
                    el form es el hijo del grid y lleva min-h-0 + overflow
                    para poder colapsar. Cerrado, inert saca los campos del
                    orden de tabulación; el bloque global de
                    prefers-reduced-motion deja la transición instantánea. */}
                <div
                  id="form-testimonio"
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
                      <label htmlFor="t-nombre" className="sr-only">Tu nombre</label>
                      <input
                        id="t-nombre"
                        type="text"
                        placeholder="Tu nombre"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        required
                        className="w-full rounded-xl border border-line px-4 py-3 text-sm placeholder:text-ink-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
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
                        className="w-full resize-none rounded-xl border border-line px-4 py-3 text-sm placeholder:text-ink-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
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
                        className="w-full rounded-xl border border-line px-4 py-3 text-sm placeholder:text-ink-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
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
                </div>
              </>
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
        <p className="text-ink-muted">&ldquo;{open?.texto}&rdquo;</p>
        <p className="mt-4 text-sm font-semibold text-ink">{open?.nombre}</p>
        {open?.rol && <p className="text-xs text-ink-subtle">{open.rol}</p>}
      </Modal>
    </section>
  );
}
