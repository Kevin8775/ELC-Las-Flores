"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";

const fallbackSlides = [
  ...Array.from({ length: 38 }, (_, i) => ({
    src: `/carousel-${i + 1}.webp`,
    alt: `ELC Las Flores - imagen ${i + 1}`,
  })),
  { src: "/elcimage1.webp", alt: "ELC Las Flores - imagen institucional 1" },
  { src: "/elcimage2.webp", alt: "ELC Las Flores - imagen institucional 2" },
];

type SlideData = {
  id: string;
  src: string;
  alt: string | null;
};

const AUTO_INTERVAL = 5000;
const SWIPE_THRESHOLD = 50;
/** Imágenes montadas hasta esta distancia al centro (offset). Más allá de 2
   la tarjeta queda de canto (90°) o por detrás: no pinta. */
const RENDER_RANGE = 2;
/** Opacidad por distancia al centro: la profundidad se lee también en el tono. */
const OPACITY_BY_DISTANCE = [1, 0.8, 0.55];

export function LandingCarousel() {
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [touchStartX, setTouchStartX] = useState(0);
  const [touchDeltaX, setTouchDeltaX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    const fallback = fallbackSlides.map((s, i) => ({ id: `fb-${i}`, src: s.src, alt: s.alt }));
    api<{ slides: SlideData[] }>("/slides")
      .then((data) => {
        setSlides(data.slides.length > 0 ? [...fallback, ...data.slides] : fallback);
      })
      .catch(() => {
        setSlides(fallback);
      });
  }, []);

  const total = slides.length;

  const clearTimer = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    intervalRef.current = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_INTERVAL);
  }, [clearTimer, total]);

  useEffect(() => {
    // Sin autoplay para quien pidió reducir el movimiento.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!paused && total > 0 && !reduced) startTimer();
    else clearTimer();
    return clearTimer;
  }, [paused, startTimer, clearTimer, total]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") setActiveIndex((prev) => (prev - 1 + total) % total);
      else if (e.key === "ArrowRight") setActiveIndex((prev) => (prev + 1) % total);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [total]);

  const goTo = (i: number) => {
    setActiveIndex(i);
    if (!paused) startTimer();
  };

  const prev = () => goTo((activeIndex - 1 + total) % total);
  const next = () => goTo((activeIndex + 1) % total);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
    setTouchDeltaX(0);
    setIsSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isSwiping) return;
    setTouchDeltaX(e.touches[0].clientX - touchStartX);
  };

  const handleTouchEnd = () => {
    if (touchDeltaX > SWIPE_THRESHOLD) prev();
    else if (touchDeltaX < -SWIPE_THRESHOLD) next();
    setIsSwiping(false);
    setTouchDeltaX(0);
  };

  /** Distancia más corta al índice activo, con vuelta en anillo (-total/2 .. total/2). */
  const offsetFor = (i: number) => {
    let d = i - activeIndex;
    if (total > 0) {
      if (d > total / 2) d -= total;
      else if (d < -total / 2) d += total;
    }
    return d;
  };

  if (slides.length === 0) return null;

  return (
    <section
      className="group relative h-[340px] w-full overflow-hidden sm:h-[440px] lg:h-[500px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      role="region"
      aria-roledescription="carrusel"
      aria-label="Galería de imágenes institucionales"
    >
      {/* Máscara solo sobre la escena: las flechas y los dots quedan fuera. */}
      <div className="elc-cover-mask absolute inset-0">
        <div className="elc-cover-scene h-full w-full">
          <ul className="elc-cover-track relative h-full w-full list-none">
            {slides.map((slide, i) => {
              const offset = offsetFor(i);
              const abs = Math.abs(offset);
              const isActive = offset === 0;
              return (
                <li
                  key={slide.id}
                  className={`elc-cover-item aspect-video w-[86vw] overflow-hidden rounded-2xl shadow-[0_25px_50px_-12px_rgba(30,58,95,0.35)] sm:w-[78vw] lg:w-[min(760px,52vw)] ${
                    abs <= RENDER_RANGE ? "elc-cover-near" : ""
                  }`}
                  style={
                    {
                      "--offset": offset,
                      opacity: OPACITY_BY_DISTANCE[abs] ?? 0,
                      zIndex: 20 - Math.min(abs, 10),
                      pointerEvents: isActive ? "auto" : "none",
                    } as React.CSSProperties
                  }
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Imagen ${i + 1} de ${total}`}
                  aria-hidden={!isActive}
                >
                  {abs <= RENDER_RANGE && (
                    <Image
                      src={slide.src}
                      alt={slide.alt || ""}
                      fill
                      className={`object-cover ${isActive ? "elc-kb" : ""}`}
                      priority={abs <= 1}
                      sizes="(max-width: 640px) 86vw, (max-width: 1024px) 78vw, 760px"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <button
        type="button"
        onClick={prev}
        className="absolute left-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-lg ring-1 ring-slate-200 transition-[opacity,background-color] duration-300 hover:bg-white sm:left-5 sm:h-12 sm:w-12"
        aria-label="Imagen anterior"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={next}
        className="absolute right-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-lg ring-1 ring-slate-200 transition-[opacity,background-color] duration-300 hover:bg-white sm:right-5 sm:h-12 sm:w-12"
        aria-label="Imagen siguiente"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="absolute bottom-4 left-0 right-0 z-30 hidden items-center justify-center gap-2 sm:flex">
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Ir a la imagen ${i + 1}`}
            aria-current={i === activeIndex ? "true" : undefined}
            onClick={() => goTo(i)}
            className={`relative after:absolute after:-inset-2 after:content-[''] h-2 w-2 rounded-full transition-[scale,background-color] duration-300 ${
              i === activeIndex ? "scale-x-[2.5] bg-primary" : "bg-slate-300 hover:bg-slate-400"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
