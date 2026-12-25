import { useI18n } from "@/i18n";
import { HOME_WORLD_IMAGE_ALTS } from "@/lib/seo";
import { midImage, srcSetFor } from "@/lib/imageSrcSets";
import { REFERENCE_ASSETS, WORLD_CONFIG } from "@/lib/worlds";
import { ArrowUpRight, BookOpenText, Leaf } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import "@/styles/explore-reference.css";

export default function Explore() {
  const { t, locale } = useI18n();
  const availability = trpc.platform.availability.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });

  return (
    <div className="explore-reference">
      <section className="explore-reference__hero" aria-labelledby="explore-title">
        <img src={REFERENCE_ASSETS.botany} alt="" />
        <div className="explore-reference__hero-shade" aria-hidden="true" />
        <div className="explore-reference__hero-copy">
          <span className="explore-reference__eyebrow"><Leaf size={14} /> NATURWELTEN</span>
          <h1 id="explore-title">{t("explore.title")}</h1>
          <p>{locale === "de" ? "Botanik, Aquaristik und Terraristik in einem ruhigen System." : "Botany, aquatics and terrariums in one calm system."}</p>
        </div>
      </section>

      <section aria-labelledby="explore-worlds-title">
        <div className="explore-reference__section-heading">
          <span id="explore-worlds-title">{locale === "de" ? "Deine Welten" : "Your worlds"}</span>
          <i aria-hidden="true" />
        </div>
        <div className="explore-reference__worlds">
          {WORLD_CONFIG.map(world => {
            const unavailable = world.availability === "aiAssistant" && availability.data?.aiAssistant !== "available";
            return (
            <Link key={world.href} href={world.href} className={`explore-world-card explore-world-card--${world.realm}`} data-ai-state={world.availability ? (unavailable ? "unavailable" : "available") : undefined}>
              <img src={midImage(world.imageUrl)} srcSet={srcSetFor(world.imageUrl)} sizes="(max-width: 600px) 92vw, 460px" alt={HOME_WORLD_IMAGE_ALTS[locale][world.realm]} loading="lazy" decoding="async" />
              <span className="explore-world-card__shade" aria-hidden="true" />
              <span className="explore-world-card__copy">
                <strong>{t(world.titleKey)}</strong>
                <small>{unavailable ? t("world.assistant.unavailable") : t(world.subtitleKey)}</small>
              </span>
              <ArrowUpRight className="explore-world-card__arrow" size={18} aria-hidden="true" />
            </Link>
            );
          })}
        </div>
      </section>


      <Link href="/knowledge" className="explore-reference__knowledge">
        <span><BookOpenText size={17} /> {locale === "de" ? "Quellenbasiertes Naturwissen" : "Source-based nature knowledge"}</span>
        <ArrowUpRight size={17} />
      </Link>
    </div>
  );
}
