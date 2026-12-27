"use client";

import Image from "next/image";
import { BookOpen, ChevronUp, ExternalLink } from "lucide-react";
import { useRef, useState } from "react";
import { BookCatalog } from "./BookCatalog";

export function MaterialSection() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const toggle = (): void => {
    const willOpen = !open;
    setOpen(willOpen);
    if (!willOpen) {
      // Al colapsar, el foco vuelve al botón (WCAG 2.4.3).
      requestAnimationFrame(() => toggleRef.current?.focus());
    }
  };

  return (
    <section id="material" className="bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">
          Material didáctico
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
          Estos son los libros con los que trabajamos en clase. Ábrelos y hojea el
          catálogo nivel por nivel antes de inscribirte.
        </p>

        {/* Ficha oficial de la serie (Oxford): da contexto y respaldo
            editorial al material que se muestra abajo. */}
        <a
          href="https://elt.oup.com/catalogue/items/global/adult_courses/american_english_file_fourth_edition"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-primary transition hover:text-primary-light hover:underline"
        >
          Conoce la serie oficial American English File
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">(se abre en una pestaña nueva)</span>
        </a>

        <div id="material-catalog" className="mt-10 flex flex-col items-center gap-7">
          {open ? (
            <div className="w-full">
              <BookCatalog autoFocus />
            </div>
          ) : (
            <div className="w-44 [perspective:1000px] sm:w-56">
              {/* Libro colapsado: portada con volumen, esquinas rectas. */}
              <div className="book-mini relative aspect-[1296/688] shadow-2xl shadow-slate-900/30">
                <Image
                  src="/GeneralSectionOfAmericanEnglishFile.webp"
                  alt="Portada del material American English File"
                  fill
                  priority
                  sizes="(max-width: 640px) 44vw, 14rem"
                  className="object-cover"
                />
                {/* Lomo del libro. */}
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-slate-900/45 via-slate-900/15 to-transparent"
                />
              </div>
            </div>
          )}

          <button
            ref={toggleRef}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="material-catalog"
            className={
              open
                ? "inline-flex items-center gap-2.5 rounded-full border border-slate-300 bg-white px-7 py-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
                : "inline-flex items-center gap-2.5 rounded-full bg-primary px-7 py-4 text-sm font-bold text-white shadow-xl shadow-black/25 transition hover:bg-primary-light"
            }
          >
            {open ? (
              <>
                <ChevronUp className="h-4 w-4" /> Ocultar material
              </>
            ) : (
              <>
                <BookOpen className="h-4 w-4" /> Ver material didáctico
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
