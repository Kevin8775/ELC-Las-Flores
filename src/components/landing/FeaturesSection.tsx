const features = [
  {
    title: "Examen de ubicación gratis",
    text: "Es presencial y sin costo: con él sabes en qué nivel empiezas.",
  },
  {
    title: "Clases los sábados",
    text: "Una vez por semana, con el horario que corresponde a tu nivel y edad.",
  },
  {
    title: "Niveles A1 a B2",
    text: "Cuatro niveles del Marco Común Europeo, en grupos por edad y nivel.",
  },
];

export function FeaturesSection() {
  return (
    <section className="elc-section-alt relative py-12 sm:py-16">
      <div className="relative mx-auto max-w-4xl px-4">
        <h2 className="font-serif text-3xl font-black text-primary md:text-4xl">
          Qué ofrecemos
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
