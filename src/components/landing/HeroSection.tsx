"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { MessageCircle } from "lucide-react";
import { MagneticLink } from "./MagneticLink";

const WHATSAPP_NUMBER = "50578421018";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("¡Hola! Quiero inscribirme en ELC Las Flores.")}`;

const cornerData = [
  { position: "left-6 top-6", label: "Las Flores, Masaya" },
  { position: "right-6 top-6", label: "Fundado en 2026" },
  { position: "left-6 bottom-6", label: "Sábados · A1 – B2" },
  { position: "right-6 bottom-6", label: "Examen de ubicación gratis" },
];

/** Desplazamiento máximo del parallax de la foto del hero, en píxeles.
 *  Tope 40px: el h1 está a 48px (mt-12) y la foto nunca debe encimarse con él. */
const PARALLAX_MAX = 40;
/** La foto se mueve al 15% de la velocidad del scroll (va más lenta que la página). */
const PARALLAX_RATE = 0.15;

export function HeroSection() {
  const photoRef = useRef<HTMLDivElement>(null);

  // Parallax sutil: solo escritorio con puntero fino y sin prefers-reduced-motion.
  useEffect(() => {
    const el = photoRef.current;
    if (!el) return;

    const canParallax = () =>
      window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!canParallax()) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = Math.min(window.scrollY * PARALLAX_RATE, PARALLAX_MAX);
      // Propiedad `translate` (no `transform`) para no pisar la animación de entrada.
      el.style.translate = `0 ${offset.toFixed(1)}px`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    update();

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section className="relative overflow-hidden">
      {cornerData.map((item) => (
        <span
          key={item.label}
          style={{ animationDelay: "320ms" }}
          className={`elc-hero-step absolute hidden text-xs font-medium text-slate-500 lg:block ${item.position}`}
        >
          {item.label}
        </span>
      ))}

      <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-20 text-center lg:py-24">
        <div ref={photoRef} className="elc-hero-step w-full [will-change:translate]">
          <Image
            src="/carousel-1.webp"
            alt="Estudiantes de ELC Las Flores con sus cuadernos"
            width={1599}
            height={899}
            priority
            className="h-auto w-full rounded-2xl shadow-[0_32px_64px_-16px_rgba(30,58,95,0.35)]"
          />
        </div>

        <h1 className="elc-hero-step mt-12 text-4xl font-black leading-[1.05] tracking-tight text-primary md:text-5xl lg:text-6xl" style={{ animationDelay: "80ms" }}>
          Inglés los sábados en Las Flores
        </h1>

        <p className="elc-hero-step mt-6 max-w-xl text-base leading-7 text-slate-600 md:text-lg" style={{ animationDelay: "160ms" }}>
          Examen de ubicación gratis y niveles A1 a B2 en The English Language
          Center.
        </p>

        <div className="elc-hero-step mt-9 flex flex-wrap items-center justify-center gap-4" style={{ animationDelay: "240ms" }}>
          <MagneticLink
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 rounded-full bg-primary px-7 py-4 text-sm font-bold text-white shadow-xl shadow-primary/25 transition hover:bg-primary-light"
          >
            <MessageCircle className="h-4 w-4" />
            Inscribirme por WhatsApp
          </MagneticLink>
          <a
            href="#sobre"
            className="inline-flex items-center rounded-full border border-slate-200 bg-white px-7 py-4 text-sm font-semibold text-primary transition hover:border-primary/40 hover:bg-slate-50"
          >
            Conocer el centro
          </a>
        </div>
      </div>
    </section>
  );
}
