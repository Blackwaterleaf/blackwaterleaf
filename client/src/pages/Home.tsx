import { useI18n } from "@/i18n";
import { HOME_SEO_DESCRIPTIONS, HOME_SEO_TITLES } from "@/lib/seo";
import { WORLD_ASSETS } from "@/lib/worlds";
import { ArrowRight, UsersRound } from "lucide-react";
import { useEffect } from "react";
import { Link } from "wouter";

export default function Home() {
  const { t, locale } = useI18n();
  const pageTitle = HOME_SEO_TITLES[locale];
  const pageDescription = HOME_SEO_DESCRIPTIONS[locale];

  useEffect(() => {
    document.title = pageTitle;
    document.documentElement.lang = locale;
    document.querySelector('meta[name="description"]')?.setAttribute("content", pageDescription);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", pageTitle);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", pageDescription);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", pageTitle);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", pageDescription);
  }, [locale, pageDescription, pageTitle]);

  return (
    <div className="home-stack">
      <section className="home-hero hero-scene" style={{ backgroundImage: `url(${WORLD_ASSETS.botany})` }}>
        <div className="hero-copy">
          <p className="eyebrow">{locale === "de" ? "Deine Tier- und Pflanzenwelt" : "Your animal & plant world"}</p>
          <h1 className="home-reference-title">{t("home.hero.title")}</h1>
          <p>{t("home.hero.body")}</p>
          <div className="hero-actions">
            <Link href="/register" className="primary-action"><UsersRound size={16} />{t("home.hero.signup")}</Link>
            <Link href="/knowledge" className="hero-text-link">{t("home.hero.action")}<ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section className="home-portal-row" aria-label={locale === "de" ? "BlackWaterLeaf Portale" : "BlackWaterLeaf portals"}>
        <Link href="/world/botany" className="home-portal-card"><span className="eyebrow">Botanik</span><h2>{locale === "de" ? "Wasserpflanzen & Wissen" : "Water plants & knowledge"}</h2><p>{locale === "de" ? "Arten, Pflege und Beobachtung für grüne Lebensräume." : "Species, care and observation for green habitats."}</p><ArrowRight size={16} /></Link>
        <Link href="/world/aquarium" className="home-portal-card"><span className="eyebrow">Aquaristik</span><h2>{locale === "de" ? "Fische & Wirbellose" : "Fish & invertebrates"}</h2><p>{locale === "de" ? "Aquarien verstehen, Tiere verantwortungsvoll halten." : "Understand aquariums and care for animals responsibly."}</p><ArrowRight size={16} /></Link>
        <Link href="/world/terrarium" className="home-portal-card"><span className="eyebrow">Terraristik</span><h2>{locale === "de" ? "Terrarien & Lebensräume" : "Terrariums & habitats"}</h2><p>{locale === "de" ? "Naturnahe Lebensräume mit Wissen planen." : "Plan nature-inspired habitats with confidence."}</p><ArrowRight size={16} /></Link>
      </section>
    </div>
  );
}
