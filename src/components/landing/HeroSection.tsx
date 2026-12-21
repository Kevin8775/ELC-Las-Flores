import Image from "next/image";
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

export function HeroSection() {
  return (
    <section className="relative overflow-hidden">
      {cornerData.map((item) => (
        <span
          key={item.label}
          className={`absolute hidden text-xs font-medium text-slate-500 lg:block ${item.position}`}
        >
          {item.label}
        </span>
      ))}

      <div className="elc-hero-enter mx-auto flex max-w-3xl flex-col items-center px-4 py-20 text-center lg:py-24">
        <Image
          src="/carousel-1.webp"
          alt="Estudiantes de ELC Las Flores con sus cuadernos"
          width={1599}
          height={899}
          priority
          className="h-auto w-full rounded-2xl shadow-[0_32px_64px_-16px_rgba(30,58,95,0.35)]"
        />

        <h1 className="mt-12 text-4xl font-black leading-[1.05] tracking-tight text-primary md:text-5xl lg:text-6xl">
          Inglés los sábados en Las Flores
        </h1>

        <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 md:text-lg">
          Examen de ubicación gratis y niveles A1 a B2 en The English Language
          Center.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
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
