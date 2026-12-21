const features = [
  {
    title: "Acompañamiento humano",
    text: "Te guiamos paso a paso con atención personalizada para que alcances tus metas.",
  },
  {
    title: "Inglés para el mundo",
    text: "Desarrolla habilidades reales de comunicación para conectar con oportunidades internacionales.",
  },
  {
    title: "Examen de ubicación",
    text: "Evaluamos tu nivel de inglés sin costo para colocarte en el grupo adecuado.",
  },
];

export function FeaturesSection() {
  return (
    <section className="elc-section-alt relative py-20">
      <div className="relative mx-auto max-w-4xl px-4">
        <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">
          Lo que nos hace diferentes
        </h2>

        <dl className="mt-10 divide-y divide-slate-200/80 border-y border-slate-200/80">
          {features.map((item) => (
            <div key={item.title} className="grid gap-2 py-6 md:grid-cols-[minmax(0,18rem)_1fr] md:gap-8">
              <dt className="text-base font-bold text-slate-900">{item.title}</dt>
              <dd className="leading-7 text-slate-600">{item.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
