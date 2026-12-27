"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { MessageCircle } from "lucide-react";
import StarBorder from "./StarBorder";
import FoldText from "./FoldText";

const WHATSAPP_NUMBER = "50578421018";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("¡Hola! Quiero inscribirme en ELC Las Flores.")}`;

/** Info práctica bajo los CTAs (antes repartida en las 4 esquinas del hero). */
const infoChips = ["Sábados", "Niveles A1 – B2", "Las Flores, Masaya", "Examen de ubicación gratis"];

/** La foto de fondo se mueve al 15% de la velocidad del scroll (va más lenta). */
const PARALLAX_MAX = 40;
const PARALLAX_RATE = 0.15;

export function HeroSection() {
  const bgRef = useRef<HTMLDivElement>(null);

  // Parallax sutil del fondo: solo escritorio con puntero fino y sin prefers-reduced-motion.
  useEffect(() => {
    const el = bgRef.current;
    if (!el) return;

    const canParallax = () =>
      window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!canParallax()) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = Math.min(window.scrollY * PARALLAX_RATE, PARALLAX_MAX);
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
    <section className="relative flex min-h-[88svh] items-center overflow-hidden">
      {/* Foto de fondo full-bleed. El contenedor sobresale 48px por arriba para
          que el parallax (máx. 40px hacia abajo) no deje un hueco en el borde. */}
      <div ref={bgRef} className="absolute inset-x-0 -top-12 bottom-0 [will-change:translate]">
        <Image
          src="/hero-mirador.webp"
          alt="Estudiantes de ELC Las Flores en el mirador del Valle con el volcán y el lago a sus espaldas"
          fill
          priority
          quality={85}
          sizes="100vw"
          className="object-cover object-[center_65%] contrast-[1.03] saturate-[1.05]"
        />
        {/* Degradado para que el texto blanco quede legible sobre la foto. */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/65 to-slate-900/45" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-4 py-24 text-center">
        <h1
          className="elc-hero-step text-shadow-lg"
          style={{ animationDelay: "80ms" }}
        >
          <FoldText
            text="Inglés los sábados en Las Flores"
            trigger="mount"
            splitBy="char"
            hinge="top"
            foldStyle="paper"
            fontSize="clamp(2.25rem, 6vw, 3.75rem)"
            fontWeight={900}
            color="#ffffff"
          />
        </h1>

        <p
          className="elc-hero-step mt-6 max-w-xl text-base leading-7 text-slate-200 md:text-lg"
          style={{ animationDelay: "160ms" }}
        >
          Examen de ubicación gratis y niveles A1 a B2 en The English Language
          Center.
        </p>

        <div
          className="elc-hero-step mt-9 flex flex-wrap items-center justify-center gap-4"
          style={{ animationDelay: "240ms" }}
        >
          <StarBorder
            as="a"
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="#ffffff"
            trailColor="#ffffff"
            borderColor="rgba(255,255,255,0.35)"
            backgroundColor="#1e3a5f"
            textColor="#ffffff"
            radius={9999}
            theme="dark"
            hover="lap"
            className="shadow-xl shadow-black/25"
            /* Padding/tipografía en línea: ganan a las reglas base de
               StarBorder.css (font: inherit) sin depender del orden del CSS. */
            style={{ padding: "1rem 1.75rem", gap: "0.625rem", fontSize: "0.875rem", fontWeight: 700 }}
          >
            <MessageCircle className="h-4 w-4" />
            Inscribirme por WhatsApp
          </StarBorder>
          <a
            href="#sobre"
            className="inline-flex items-center rounded-full border border-white/40 bg-white/10 px-7 py-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
          >
            Conocer el centro
          </a>
        </div>

        {/* Info práctica en chips: antes estaban en las 4 esquinas del hero. */}
        <ul
          className="elc-hero-step mt-10 flex flex-wrap items-center justify-center gap-2"
          style={{ animationDelay: "320ms" }}
        >
          {infoChips.map((chip) => (
            <li
              key={chip}
              className="rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-sm"
            >
              {chip}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
