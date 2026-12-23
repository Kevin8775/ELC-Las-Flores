"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

type Photo = { id: string; src: string; alt: string };

/** 23 fotos de la landing + 15 del viaje al Mirador el Valle + 2 institucionales.
 *  Las 15 del mirador sustituyeron tomas repetidas del mismo momento.
 *  Alts descriptivos revisados por el usuario (salidas: Granada y Mirador el Valle). */
const FALLBACK_PHOTOS: Photo[] = [
  { id: "fb-1", src: "/carousel-1.webp", alt: "Grupo de estudiantes de ELC Las Flores con sus cuadernos al aire libre" },
  { id: "fb-2", src: "/carousel-2.webp", alt: "Tres estudiantes de ELC sonríen con sus mochilas después de clase" },
  { id: "fb-3", src: "/carousel-3.webp", alt: "Cartel institucional: hacemos una comunidad bilingüe para un mejor futuro" },
  { id: "fb-4", src: "/mirador-1.webp", alt: "Estudiantes de ELC posan en grupo en el mirador del Valle con el lago y el volcán a sus espaldas" },
  { id: "fb-5", src: "/carousel-5.webp", alt: "Estudiantes rinden un examen en el aula de ELC Las Flores" },
  { id: "fb-6", src: "/carousel-6.webp", alt: "Docentes y estudiantes se toman un selfie con el logo de ELC" },
  { id: "fb-7", src: "/carousel-7.webp", alt: "Estudiantes conversan en el pasillo durante el receso de ELC" },
  { id: "fb-8", src: "/carousel-8.webp", alt: "Clase de inglés con niños en el aula de ELC Las Flores" },
  { id: "fb-9", src: "/carousel-9.webp", alt: "Estudiantes trabajan en equipo en el aula azul de ELC" },
  { id: "fb-10", src: "/carousel-10.webp", alt: "Estudiantes de ELC sonríen en sus pupitres durante la clase" },
  { id: "fb-11", src: "/carousel-11.webp", alt: "Estudiantes de ELC en una salida al malecón de Granada" },
  { id: "fb-12", src: "/mirador-2.webp", alt: "Estudiantes de ELC contemplan la vista del Valle desde el mirador" },
  { id: "fb-13", src: "/mirador-3.webp", alt: "Estudiantes de ELC posan con su profesora durante la visita al mirador" },
  { id: "fb-14", src: "/carousel-14.webp", alt: "Estudiantes de ELC visitan la catedral amarilla de Granada" },
  { id: "fb-15", src: "/mirador-4.webp", alt: "Estudiantes de ELC participan en un juego al aire libre durante el viaje" },
  { id: "fb-16", src: "/carousel-16.webp", alt: "Estudiantes posan frente a la iglesia de piedra de Granada" },
  { id: "fb-17", src: "/carousel-17.webp", alt: "Estudiantes rodean la cruz de piedra en la plaza histórica de Granada" },
  { id: "fb-18", src: "/mirador-5.webp", alt: "Estudiante de ELC posa con un miembro de la comunidad durante el evento" },
  { id: "fb-19", src: "/mirador-6.webp", alt: "Estudiantes de ELC viajan en el bus rumbo al mirador del Valle" },
  { id: "fb-20", src: "/carousel-20.webp", alt: "Estudiantes se agrupan bajo el campanario durante una salida de ELC" },
  { id: "fb-21", src: "/carousel-21.webp", alt: "Gran grupo de estudiantes de ELC en una caminata por Granada" },
  { id: "fb-22", src: "/carousel-22.webp", alt: "Estudiantes con camisetas verdes de ELC presentan su cartel de comunidad" },
  { id: "fb-23", src: "/mirador-7.webp", alt: "Estudiantes suben a la torre del mirador durante el viaje" },
  { id: "fb-24", src: "/carousel-24.webp", alt: "Familias y estudiantes en el evento comunitario de ELC Las Flores" },
  { id: "fb-25", src: "/mirador-8.webp", alt: "Estudiantes de ELC se reúnen bajo la randa del mirador del Valle" },
  { id: "fb-26", src: "/carousel-27.webp", alt: "Estudiantes juegan en parejas durante la dinámica de inglés al aire libre" },
  { id: "fb-27", src: "/mirador-9.webp", alt: "Estudiantes de ELC trabajan en sus cuadernos durante la salida" },
  { id: "fb-28", src: "/carousel-29.webp", alt: "Estudiantes muestran su cartel pintado Learning English is fun" },
  { id: "fb-29", src: "/carousel-30.webp", alt: "Jóvenes posan con el cartel Positive Community Bilingüe de ELC" },
  { id: "fb-30", src: "/carousel-31.webp", alt: "Estudiantes frente a su tablero decorado con globos en el evento de ELC" },
  { id: "fb-31", src: "/carousel-32.webp", alt: "Estudiantes celebran alrededor de la mesa con dulces en ELC" },
  { id: "fb-32", src: "/mirador-10.webp", alt: "Estudiantes completan su tarea al aire libre con su profesora" },
  { id: "fb-33", src: "/mirador-11.webp", alt: "Estudiantes descansan en hamacas durante la visita al mirador" },
  { id: "fb-34", src: "/mirador-12.webp", alt: "Estudiantes comparten juntos bajo la randa durante el viaje" },
  { id: "fb-35", src: "/mirador-13.webp", alt: "Estudiantes y familias celebran con globos en el mirador" },
  { id: "fb-36", src: "/mirador-14.webp", alt: "Estudiantes de ELC participan en la actividad comunitaria del mirador" },
  { id: "fb-37", src: "/carousel-37.webp", alt: "Estudiantes con mochilas posan frente a la pared verde del aula de ELC" },
  { id: "fb-38", src: "/mirador-15.webp", alt: "Estudiantes de ELC atentos en la actividad al aire libre" },
  { id: "fb-39", src: "/elcimage1.webp", alt: "Cartel: ¿así que quieres aprender inglés tan rápido? The English Language Center" },
  { id: "fb-40", src: "/elcimage2.webp", alt: "Escudo de ELC: enriching our community through English, conectando Las Flores con el mundo" },
];

type SlideData = { id: string; src: string; alt: string | null };

function Tile({ photo }: { photo: Photo }) {
  return (
    <li className="relative h-40 w-60 shrink-0 overflow-hidden rounded-xl shadow-[0_16px_32px_-16px_rgba(30,58,95,0.35)] md:h-48 md:w-72">
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes="(max-width: 768px) 240px, 288px"
        className="object-cover"
      />
    </li>
  );
}

/** Galería de dos filas que se desplazan en direcciones opuestas según el
 *  scroll: la fila superior avanza y la inferior retrocede a medida que la
 *  sección cruza el viewport. Sin autoplay ni controles — el movimiento lo
 *  manda el usuario. Las imágenes se cargan perezosamente (loading="lazy"). */
export function PhotoRowsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const rowARef = useRef<HTMLUListElement>(null);
  const rowBRef = useRef<HTMLUListElement>(null);
  const [photos, setPhotos] = useState<Photo[]>(FALLBACK_PHOTOS);

  // Fotos subidas desde el dashboard (/slides), si el backend está disponible.
  useEffect(() => {
    api<{ slides: SlideData[] }>("/slides")
      .then((data) => {
        if (data.slides.length > 0) {
          setPhotos([
            ...FALLBACK_PHOTOS,
            ...data.slides.map((s) => ({
              id: s.id,
              src: s.src,
              alt: s.alt || "Foto de ELC Las Flores",
            })),
          ]);
        }
      })
      .catch(() => {
        // Sin backend (local) se quedan las fotos de fallback.
      });
  }, []);

  const photoCount = photos.length;

  // Parallax horizontal de las dos filas, mismo patrón que el hero:
  // listener passive + rAF + propiedad `translate`. Con prefers-reduced-motion
  // no se registra ningún listener: las filas quedan estáticas.
  useEffect(() => {
    const section = sectionRef.current;
    const rowA = rowARef.current;
    const rowB = rowBRef.current;
    if (!section || !rowA || !rowB) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 cuando la sección entra por abajo del viewport, 1 cuando sale por arriba.
      const progress = Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)));
      const shiftA = Math.max(0, rowA.scrollWidth - section.clientWidth);
      const shiftB = Math.max(0, rowB.scrollWidth - section.clientWidth);
      rowA.style.translate = `${(-progress * shiftA).toFixed(1)}px 0`;
      rowB.style.translate = `${(-(1 - progress) * shiftB).toFixed(1)}px 0`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [photoCount]);

  const rowA = photos.filter((_, i) => i % 2 === 0);
  const rowB = photos.filter((_, i) => i % 2 === 1);

  return (
    <section
      ref={sectionRef}
      aria-label="Galería de fotos de ELC Las Flores"
      className="overflow-hidden py-6 md:py-8"
    >
      <ul ref={rowARef} className="flex w-max gap-3 [will-change:translate] md:gap-4">
        {rowA.map((photo) => (
          <Tile key={photo.id} photo={photo} />
        ))}
      </ul>
      <ul ref={rowBRef} className="mt-3 flex w-max gap-3 [will-change:translate] md:mt-4 md:gap-4">
        {rowB.map((photo) => (
          <Tile key={photo.id} photo={photo} />
        ))}
      </ul>
    </section>
  );
}
