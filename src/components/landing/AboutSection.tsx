import Image from "next/image";
import GlareHover from "./GlareHover";

export function AboutSection() {
  return (
    <section className="elc-section-alt py-16 sm:py-24" id="sobre">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="font-serif text-3xl font-black leading-tight text-primary md:text-4xl">
              Un centro de inglés en Las Flores, con clases los sábados
            </h2>
            <p className="mt-6 text-base leading-7 text-slate-600">
              The English Language Center da clases de inglés en Las Flores,
              Masaya, para niños, jóvenes y adultos.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Abrimos en 2026 con grupos de A1 a B2 todos los sábados. Antes de
              empezar haces un examen de ubicación gratis para saber en qué
              nivel entras.
            </p>
          </div>

          <div className="relative">
            {/* GlareHover envuelve la foto: destello al pasar el cursor
                (modo hover, sin loop) y brillo en el borde (rimGlint).
                La sombra va en el wrapper porque overflow:hidden la
                recortaría si estuviera en la imagen. */}
            <GlareHover
              width="100%"
              height="auto"
              borderRadius="16px"
              mode="hover"
              variant="streak"
              glareColor="#ffffff"
              glareOpacity={0.5}
              glareSize={30}
              softness={0.6}
              glareAngle={-45}
              blendMode="screen"
              rimGlint
              transitionDuration={650}
              className="shadow-[0_32px_64px_-16px_rgba(30,58,95,0.3)]"
            >
              <Image
                src="/Image2.webp"
                alt="Docente y estudiantes de ELC Las Flores frente al banner del centro"
                width={1109}
                height={960}
                className="h-auto w-full rounded-2xl"
              />
            </GlareHover>
          </div>
        </div>
      </div>
    </section>
  );
}
