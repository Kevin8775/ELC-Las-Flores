import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import StarBorder from "./StarBorder";

const WHATSAPP_NUMBER = "50578421018";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("¡Hola! Quiero inscribirme en ELC Las Flores.")}`;

export function FooterContactSection() {
  return (
    <section id="contacto" className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:pt-24 sm:pb-20">
      <div className="elc-on-dark relative overflow-hidden rounded-[28px] bg-primary shadow-2xl shadow-primary/20">
        <div className="relative grid items-center gap-10 px-8 py-14 md:grid-cols-2 md:px-12">
          <div>
            <h2 className="font-serif text-3xl font-black text-white leading-tight md:text-4xl">
              Inscríbete por WhatsApp
            </h2>
            <p className="mt-4 max-w-md text-white/75">
              Escríbenos y te decimos en qué nivel empiezas. El examen de
              ubicación es gratis.
            </p>
            <StarBorder
              as="a"
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              color="#ffffff"
              trailColor="#ffffff"
              borderColor="rgba(255,255,255,0.35)"
              backgroundColor="#25d366"
              textColor="#052e16"
              radius={9999}
              theme="dark"
              hover="lap"
              className="shadow-lg shadow-whatsapp/20"
              style={{ marginTop: "2rem", padding: "0.875rem 1.75rem", gap: "0.625rem", fontSize: "0.875rem", fontWeight: 700 }}
            >
              Inscribirme por WhatsApp <MessageCircle className="h-4 w-4" />
            </StarBorder>
          </div>

          <div className="space-y-5">
            <div className="flex items-start gap-4 rounded-2xl bg-white/8 px-5 py-4 backdrop-blur-sm">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <p className="text-sm font-semibold text-white">Ubicación</p>
                <p className="mt-0.5 text-sm text-white/75">Las Flores, Masaya, Nicaragua</p>
              </div>
            </div>
            <div className="flex items-start gap-4 rounded-2xl bg-white/8 px-5 py-4 backdrop-blur-sm">
              <Phone className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <p className="text-sm font-semibold text-white">Teléfono</p>
                <p className="mt-0.5 text-sm text-white/75">+505 7842 1018</p>
              </div>
            </div>
            <div className="flex items-start gap-4 rounded-2xl bg-white/8 px-5 py-4 backdrop-blur-sm">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <p className="text-sm font-semibold text-white">Correo</p>
                <p className="mt-0.5 text-sm text-white/75">contacto@elclasflores.edu.ni</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
