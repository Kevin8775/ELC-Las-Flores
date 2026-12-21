import Image from "next/image";

export function AboutSection() {
  return (
    <section className="elc-section-alt py-20" id="sobre">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="font-serif text-3xl font-black leading-tight text-primary md:text-4xl">
              El inglés que abre puertas, el acompañamiento que necesitas.
            </h2>
            <p className="mt-6 text-base leading-7 text-slate-600">
              ELC Las Flores combina excelencia académica y un acompañamiento
              cercano para guiarte paso a paso en tu aprendizaje.
            </p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Fundado en 2026 en Las Flores, Masaya, ofrecemos grupos sabatinos
              de A1 a B2 con docentes que te conocen por tu nombre.
            </p>
          </div>

          <div className="relative">
            <Image
              src="/Image2.webp"
              alt="Docente y estudiantes de ELC Las Flores frente al banner del centro"
              width={1109}
              height={960}
              className="h-auto w-full rounded-2xl shadow-[0_32px_64px_-16px_rgba(30,58,95,0.3)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
