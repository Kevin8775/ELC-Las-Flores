import { LandingHeader } from "@/components/landing/LandingHeader";
import { HeroSection } from "@/components/landing/HeroSection";
import { AboutSection } from "@/components/landing/AboutSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { MaterialSection } from "@/components/landing/MaterialSection";
import { TestimonialsSection } from "@/components/landing/TestimonialsSection";
import { NewsSection } from "@/components/landing/NewsSection";
import { FaqSection } from "@/components/landing/FaqSection";
import { SocialSection } from "@/components/landing/SocialSection";
import { FooterContactSection } from "@/components/landing/FooterContactSection";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { BackToTop } from "@/components/landing/BackToTop";
import { PhotoRowsSection } from "@/components/landing/PhotoRowsSection";

export default function Home() {
  return (
    <div className="landing-type elc-landing-bg min-h-screen bg-[linear-gradient(180deg,#f8fbff_0%,#eef4fb_100%)] text-slate-900">
      <LandingHeader />
      <main>
        <HeroSection />
        <PhotoRowsSection />
        <AboutSection />
        <FeaturesSection />
        <MaterialSection />
        <TestimonialsSection />
        <NewsSection />
        <FaqSection />
        <SocialSection />
        <FooterContactSection />
      </main>
      <LandingFooter />
      <BackToTop />
    </div>
  );
}
