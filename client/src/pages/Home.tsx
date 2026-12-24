import { LeafCore } from "@/components/LeafCore";
import { StatePanel } from "@/components/StatePanel";
import { FEED_PHOTO_WIDTHS, SmartImage, THUMBNAIL_WIDTHS, imageVariantUrl } from "@/components/SmartImage";
import { WorldCard } from "@/components/WorldCard";
import { useI18n } from "@/i18n";
import { publicPartnerCardPresentation } from "@/lib/partnerPresentation";
import { trpc } from "@/lib/trpc";
import { HOME_SEO_DESCRIPTIONS, HOME_SEO_TITLES, HOME_WORLD_IMAGE_ALTS } from "@/lib/seo";
import { WORLD_ASSETS, WORLD_CONFIG } from "@/lib/worlds";
import { useAuth } from "@/_core/hooks/useAuth";
import { ArrowRight, Leaf, Play, RadioTower, Sparkles, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";

export const HOME_PARTNER_PRODUCT_LIMIT = 6;

// Runde 3 (V12): compact founder preview on the page instead of a blocking dialog.
function FounderPreview({ locale, t }: { locale: "de" | "en"; t: (key: "welcome.eyebrow" | "welcome.title" | "welcome.intro" | "welcome.project" | "welcome.closing" | "welcome.action" | "welcome.story") => string }) {
  return (
    <section id="geschichte" className="home-founder glass-panel" aria-labelledby="home-founder-title">
      <div className="home-founder__mark" aria-hidden="true"><Leaf size={20} /></div>
      <div className="home-founder__copy">
        <span className="eyebrow">{t("welcome.eyebrow")}</span>
        <h2 id="home-founder-title">{t("welcome.title")}</h2>
        <p>{t("welcome.intro")}</p>
        <details className="home-founder__story">
          <summary>{t("welcome.story")}</summary>
          <p>{t("welcome.project")}</p>
          <p>{t("welcome.closing")}</p>
        </details>
        <Link href="/register" className="primary-action">{t("welcome.action")}<ArrowRight size={15} /></Link>
      </div>
    </section>
  );
}

export default function Home() {
  const { t, locale } = useI18n();
  const pageTitle = HOME_SEO_TITLES[locale];
  const pageDescription = HOME_SEO_DESCRIPTIONS[locale];
  const auth = useAuth();
  const platform = trpc.platform.availability.useQuery(undefined, { retry: false });
  const community = trpc.community.feed.useQuery({ limit: 3 }, { retry: false });
  const partners = trpc.partners.homepage.useQuery(undefined, { retry: false });
  const [introVideoPlaying, setIntroVideoPlaying] = useState(false);
  const [introVideoError, setIntroVideoError] = useState(false);

  useEffect(() => {
    document.title = pageTitle;
    document.documentElement.lang = locale;
    document.querySelector('meta[name="description"]')?.setAttribute("content", pageDescription);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", pageTitle);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", pageDescription);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", pageTitle);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", pageDescription);
  }, [locale, pageDescription, pageTitle]);

  const copy = locale === "de"
    ? { welcome: "Deine Tier- und Pflanzenwelt", overview: "Dein Überblick", status: "Aktueller Stand", values: "Werte im Blick", partner: "Ausgewählt & transparent" }
    : { welcome: "Your animal & plant world", overview: "Your overview", status: "Current status", values: "Values at a glance", partner: "Selected & transparent" };

  return (
    <div className="home-stack">

      <section className="home-hero hero-scene" style={{ backgroundImage: `url(${WORLD_ASSETS.botany})` }}>
        <span className="hero-light" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow">{copy.welcome}</p>
          <h1 className="home-reference-title">{t("home.hero.title")}</h1>
          <p>{t("home.hero.body")}</p>
          <div className="hero-actions">
            <Link href="/register" className="primary-action"><UsersRound size={16} />{t("home.hero.signup")}</Link>
            <Link href="/knowledge" className="hero-text-link">{t("home.hero.action")}<ArrowRight size={16} /></Link>
          </div>
        </div>
        <aside className="hero-note" aria-label={copy.status}>
          <Leaf size={18} />
          <span><strong>{locale === "de" ? "Privat starten" : "Start privately"}</strong><small>{locale === "de" ? "Du entscheidest, was sichtbar wird." : "You decide what becomes visible."}</small></span>
        </aside>
      </section>

      <section className="home-portal-row" aria-label={locale === "de" ? "BlackWaterLeaf Portale" : "BlackWaterLeaf portals"}>
        <Link href="/world/botany" className="home-portal-card"><span className="eyebrow">Botanik</span><h2>{locale === "de" ? "Wasserpflanzen & Wissen" : "Water plants & knowledge"}</h2><p>{locale === "de" ? "Arten, Pflege und Beobachtung für grüne Lebensräume." : "Species, care and observation for green habitats."}</p><ArrowRight size={16} /></Link>
        <Link href="/world/aquarium" className="home-portal-card"><span className="eyebrow">Aquaristik</span><h2>{locale === "de" ? "Fische & Wirbellose" : "Fish & invertebrates"}</h2><p>{locale === "de" ? "Aquarien verstehen, Tiere verantwortungsvoll halten." : "Understand aquariums and care for animals responsibly."}</p><ArrowRight size={16} /></Link>
        <Link href="/world/terrarium" className="home-portal-card"><span className="eyebrow">Terraristik</span><h2>{locale === "de" ? "Terrarien & Lebensräume" : "Terrariums & habitats"}</h2><p>{locale === "de" ? "Naturnahe Lebensräume mit Wissen planen." : "Plan nature-inspired habitats with confidence."}</p><ArrowRight size={16} /></Link>
      </section>

      <FounderPreview locale={locale} t={t} />

      <section className="home-intro-film glass-panel" aria-labelledby="home-intro-title">
        <div className="home-intro-film__copy">
          <span className="eyebrow">{locale === "de" ? "BlackWaterLeaf in 8 Sekunden" : "BlackWaterLeaf in 8 seconds"}</span>
          <h2 id="home-intro-title">{locale === "de" ? "Natur wird lebendig, sobald du genauer hinsiehst." : "Nature comes alive when you look closer."}</h2>
          <p>{locale === "de" ? "BlackWaterLeaf verbindet Botanik, Aquaristik und Terraristik mit Wissen, Beobachtung und einer Community, die echte Naturmomente teilt." : "BlackWaterLeaf connects botany, aquatics and terrariums with knowledge, observation and a community sharing real nature moments."}</p>
          <div className="home-intro-film__actions">
            <Link href="/community" className="primary-action"><Play size={15} />{locale === "de" ? "Feed entdecken" : "Explore the feed"}</Link>
            <Link href="/register" className="hero-text-link"><UsersRound size={15} />{locale === "de" ? "Mitglied werden" : "Become a member"}</Link>
          </div>
        </div>
        <div className="home-intro-film__media">
          {!introVideoPlaying && !introVideoError ? <video className="home-intro-film__video" src="/blackwaterleaf-intro.mp4" poster={imageVariantUrl(WORLD_ASSETS.botany, 1280)} muted loop playsInline controls preload="none" onPlay={() => setIntroVideoPlaying(true)} onError={() => setIntroVideoError(true)} aria-label={locale === "de" ? "BlackWaterLeaf Einführungsvideo" : "BlackWaterLeaf introduction video"} /> : <SmartImage className="home-intro-film__video" src={WORLD_ASSETS.botany} alt={locale === "de" ? "BlackWaterLeaf Naturansicht" : "BlackWaterLeaf nature view"} widths={[640, 960, 1280, 1600]} sizes="100vw" />}
          <span className="home-intro-film__badge"><Sparkles size={13} />{locale === "de" ? "Einblicke · Wissen · Community" : "Insight · Knowledge · Community"}</span>
        </div>
      </section>

      <section className="home-promise-grid" aria-label={locale === "de" ? "Was BlackWaterLeaf bietet" : "What BlackWaterLeaf offers"}>
        <article className="home-promise-card"><h3>{locale === "de" ? "Erkennen" : "Identify"}</h3><p>{locale === "de" ? "Pflanzen, Lebensräume und Naturmomente schneller einordnen." : "Understand plants, habitats and nature moments faster."}</p></article>
        <article className="home-promise-card"><h3>{locale === "de" ? "Verstehen" : "Understand"}</h3><p>{locale === "de" ? "Wissen, Pflege und Beobachtung an einem Ort verbinden." : "Connect knowledge, care and observation in one place."}</p></article>
        <article className="home-promise-card"><h3>{locale === "de" ? "Dazugehören" : "Belong"}</h3><p>{locale === "de" ? "Mitglied werden, Momente teilen und die Community mitgestalten." : "Join, share moments and shape the community."}</p></article>
      </section>

      <section className="home-areas">
        <div className="section-heading section-heading--airy">
          <div><span className="eyebrow">{copy.overview}</span><h2>{t("home.worlds.title")}</h2></div>
          <Link href="/explore" className="section-link">{locale === "de" ? "Alle Bereiche" : "All areas"}<ArrowRight size={15} /></Link>
        </div>
        <div className="world-rail world-rail--home">
          {WORLD_CONFIG.map(world => <WorldCard key={world.number} {...world} title={t(world.titleKey)} subtitle={t(world.subtitleKey)} tone={world.realm} imageAlt={HOME_WORLD_IMAGE_ALTS[locale][world.realm]} />)}
        </div>
      </section>

      <section className="home-capture-zone" aria-label={locale === "de" ? "Schnellaktionen" : "Quick actions"}>
        <p>{locale === "de" ? "Dein Moment" : "Your moment"}</p>
        <LeafCore />
      </section>

      <section className="home-moment">
        <div className="section-heading"><div><span className="eyebrow">{t("home.feed.eyebrow")}</span><h2>{t("home.feed.title")}</h2></div><span className="connection-pill"><i />{platform.data?.community === "available" ? "Bereit" : t("common.notConnected")}</span></div>
        {community.isLoading ? (
          <StatePanel code="FEED/CONNECT" state="loading" title={t("common.loading")} body={t("home.truth.body")} />
        ) : community.isError ? (
          <StatePanel code="FEED/ERROR" state="error" title={t("common.error")} body={t("home.feed.emptyBody")} />
        ) : community.data?.length ? (
          <>
            <div className="section-heading"><div><span className="eyebrow">{t("home.community.eyebrow")}</span><h3>{t("home.community.title")}</h3></div><Link href="/community" className="section-link">{t("home.community.link")}<ArrowRight size={15} /></Link></div>
            <div className="home-community-grid">
              {community.data.slice(0, 3).map(post => (
                <Link key={post.id} href="/community" className="featured-moment glass-panel home-community-card">
                  <div className="moment-copy"><span className="eyebrow">{locale === "de" ? "Echter Beitrag" : "Real post"}</span><h3>{post.author.name ?? post.author.username ?? "BlackWaterLeaf"}</h3><p>{post.content}</p></div>
                  {post.media[0] ? <SmartImage src={post.media[0].accessUrl} alt="" widths={FEED_PHOTO_WIDTHS} sizes="(min-width: 900px) 420px, 100vw" /> : null}
                </Link>
              ))}
            </div>
          </>
        ) : (
          <section className="empty-moment" style={{ backgroundImage: `url(${WORLD_ASSETS.botany})` }}>
            <div><span className="eyebrow">{t("home.feed.pending")}</span><h3>{t("home.feed.emptyTitle")}</h3><p>{t("home.feed.emptyBody")}</p></div>
          </section>
        )}
      </section>

      <section className="partner-home-section glass-panel">
        <div className="section-heading"><div><span className="eyebrow">{locale === "de" ? "Empfehlungen" : "Recommendations"}</span><h2>{copy.partner}</h2></div><Link className="partner-marketplace-link" href="/marketplace">{locale === "de" ? "Marktplatz" : "Marketplace"}<ArrowRight size={14} /></Link></div>
        {partners.isLoading ? <p className="partner-empty">{locale === "de" ? "Partnerplatzierungen werden geprüft." : "Partner placements are being verified."}</p> : partners.isError ? <p className="partner-empty">{locale === "de" ? "Partnerplatzierungen sind derzeit nicht verfügbar." : "Partner placements are currently unavailable."}</p> : partners.data?.length ? <div className="partner-home-grid">{partners.data.slice(0, 2).map(partner => { const card = publicPartnerCardPresentation(partner, locale); const previewProducts = card.products.kind === "products" ? card.products.products.slice(0, HOME_PARTNER_PRODUCT_LIMIT) : []; const totalProducts = card.products.kind === "products" ? card.products.total : 0; return <article className="partner-home-card" key={partner.placementId}><span>{card.disclosureLabel}</span><h3>{card.displayName}</h3><p>{card.partyLabel}</p>{card.destinationUrl ? <a href={card.destinationUrl} target="_blank" rel="sponsored nofollow noopener">{locale === "de" ? "Partnerseite öffnen" : "Open partner page"}<ArrowRight size={14} /></a> : null}{card.products.kind === "products" ? <div className="partner-product-teasers"><small>{locale === "de" ? `Auswahl (${previewProducts.length} von ${totalProducts}) · Werbung` : `Selection (${previewProducts.length} of ${totalProducts}) · advertisement`}</small>{previewProducts.map(product => <a key={product.id} className="partner-product-teaser" href={product.destinationUrl} target="_blank" rel="sponsored nofollow noopener">{product.imageUrl ? <SmartImage src={product.imageUrl} alt="" widths={THUMBNAIL_WIDTHS} sizes="(min-width: 900px) 200px, 40vw" /> : null}<span>{product.title}</span>{product.priceLabel ? <strong>{product.priceLabel}</strong> : null}<ArrowRight size={13} /></a>)}{totalProducts > HOME_PARTNER_PRODUCT_LIMIT ? <Link className="partner-marketplace-link" href="/marketplace">{locale === "de" ? `Alle ${totalProducts} Produkte im Marktplatz ansehen` : `View all ${totalProducts} products in marketplace`}<ArrowRight size={14} /></Link> : null}</div> : <p className="partner-product-empty">{card.products.message}</p>}</article>; })}</div> : <p className="partner-empty">{locale === "de" ? "Noch keine aktiv freigegebene Partnerplatzierung." : "No actively approved partner placement yet."}</p>}
      </section>

      <section className="truth-panel glass-panel">
        <RadioTower size={22} />
        <div><span className="eyebrow">{t("home.truth.eyebrow")}</span><h2>{t("home.truth.title")}</h2><p>{t("home.truth.body")}</p></div>
      </section>
    </div>
  );
}
