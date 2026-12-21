import { FacebookIcon, TikTokIcon } from "@/components/icons";

const socialLinks = [
  { icon: FacebookIcon, href: "https://www.facebook.com/profile.php?id=100063896447056", label: "Facebook", hoverBg: "hover:bg-[#1877f2]/15", hoverText: "hover:text-[#1877f2]" },
  { icon: TikTokIcon, href: "https://vm.tiktok.com/ZS9jmxdV4nxRF-KNxhM/", label: "TikTok", hoverBg: "hover:bg-white/15", hoverText: "hover:text-white" },
];

export function SocialSection() {
  return (
    <section className="relative overflow-hidden bg-primary py-20">
      <div className="relative mx-auto max-w-6xl px-4 text-center">
        <h2 className="font-serif text-3xl font-black text-white md:text-4xl">
          Conéctate con nosotros
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-white/60">
          Forma parte de nuestra comunidad y descubre contenido que impulsa tu aprendizaje.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          {socialLinks.map((link) => {
            const Icon = link.icon;
            return (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/8 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition ${link.hoverBg} ${link.hoverText} hover:-translate-y-0.5 hover:shadow-xl`}
              >
                <Icon className="h-5 w-5" />
                {link.label}
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
