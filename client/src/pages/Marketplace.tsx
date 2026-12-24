import { ReferenceHero } from "@/components/ReferenceOverlay";
import { StatePanel } from "@/components/StatePanel";
import { MARKETPLACE_CARD_WIDTHS, SmartImage, THUMBNAIL_WIDTHS } from "@/components/SmartImage";
import { readMarketplaceFavorites, toggleMarketplaceFavorite, writeMarketplaceFavorites } from "@/lib/marketplaceCart";
import { filterMarketplaceProducts, marketplaceCategoryLabel, marketplaceDisclosure, type MarketplaceProduct } from "@/lib/marketplacePresentation";
import { trpc } from "@/lib/trpc";
import { REFERENCE_ASSETS } from "@/lib/worlds";
import { ArrowRight, ExternalLink, Heart, Leaf, PackageOpen, Search, ShoppingBag, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";

/** Cards rendered per page; more cards are appended with "Weitere Produkte laden". */
export const MARKETPLACE_PAGE_SIZE = 24;

export default function Marketplace() {
  const catalogue = trpc.partners.marketplace.useQuery(undefined, { retry: false });
  const [search, setSearch] = useState("");
  const [partnerId, setPartnerId] = useState<number | "all">("all");
  const [category, setCategory] = useState<string | "all">("all");
  const [favorites, setFavorites] = useState<MarketplaceProduct[]>([]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(MARKETPLACE_PAGE_SIZE);

  useEffect(() => {
    document.title = "Marktplatz · BlackWaterLeaf";
    setFavorites(readMarketplaceFavorites());
  }, []);

  const products = catalogue.data ?? [];
  const partners = useMemo(() => Array.from(new Map(products.map(product => [product.partnerId, { id: product.partnerId, name: product.partnerName }])).values()), [products]);
  const categories = useMemo(() => Array.from(new Set(products.map(product => product.marketplaceCategory).filter((value): value is string => Boolean(value)))).sort((first, second) => marketplaceCategoryLabel(first).localeCompare(marketplaceCategoryLabel(second), "de")), [products]);
  const filtered = useMemo(() => filterMarketplaceProducts(products, search, partnerId, category), [products, search, partnerId, category]);
  useEffect(() => { setVisibleCount(MARKETPLACE_PAGE_SIZE); }, [search, partnerId, category]);
  const visibleProducts = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const favoriteCount = favorites.length;

  const toggleFavorite = (product: MarketplaceProduct) => {
    const next = toggleMarketplaceFavorite(favorites, product);
    setFavorites(next);
    writeMarketplaceFavorites(next);
  };

  return (
    <div className="marketplace-page reference-page reference-page--aquarium">
      <ReferenceHero
        tone="aquarium"
        icon={ShoppingBag}
        eyebrow="BlackWaterLeaf Marktplatz"
        title="Gutes findet seinen Ort."
        subtitle="Entdecke sorgfältig freigegebene Angebote unserer Partner für Aquaristik, Botanik und Terraristik."
        image={REFERENCE_ASSETS.aquarium}
        badge="Partnerangebote"
      />

      <section className="marketplace-entry glass-panel" aria-label="Marktplatz Einstieg">
        <div className="marketplace-entry__icon"><ShoppingBag size={20} /></div>
        <div><span className="eyebrow">Kuratiert & transparent</span><h2>Finde, was zu deiner Welt passt.</h2><p>Durchsuche ausschließlich aktuell freigegebene Partnerangebote oder sichere Artikel für später in deiner lokalen Merkliste.</p></div>
        <a className="secondary-action" href="#partnerangebote"><Search size={16} />Angebote ansehen</a>
      </section>

      <section className="marketplace-trust glass-panel">
        <Leaf size={20} />
        <div><strong>Transparent vermittelt</strong><p>BlackWaterLeaf verkauft nicht selbst. Produkte, Versand, Rückgabe und Zahlung liegen beim jeweiligen Partner. Jeder externe Link ist als Angebot eines Partners gekennzeichnet.</p></div>
      </section>

      <section className="marketplace-toolbar" aria-label="Produkte filtern">
        <label className="marketplace-search"><Search size={18} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Produkte oder Partner suchen" aria-label="Produkte oder Partner suchen" /></label>
        <button className="marketplace-cart-trigger" type="button" onClick={() => setFavoritesOpen(true)} aria-label={`Merkliste öffnen, ${favoriteCount} Favoriten`}><Heart size={18} /><span>Merkliste</span>{favoriteCount ? <b>{favoriteCount}</b> : null}</button>
      </section>

      <section id="partnerangebote" className="marketplace-catalogue" aria-label="Partnerangebote">
        <div className="section-heading"><div><span className="eyebrow">Ausgewählt & transparent</span><h2>Partnerangebote</h2></div><span className="marketplace-count">{catalogue.isLoading ? "…" : `${filtered.length} Produkte`}</span></div>
        {partners.length > 1 ? <div className="marketplace-filters" role="list" aria-label="Partner auswählen"><button className={partnerId === "all" ? "active" : ""} type="button" onClick={() => setPartnerId("all")}>Alle Partner</button>{partners.map(partner => <button key={partner.id} className={partner.id === partnerId ? "active" : ""} type="button" onClick={() => setPartnerId(partner.id)}>{partner.name}</button>)}</div> : null}
        {categories.length ? <div className="marketplace-filters marketplace-filters--categories" role="list" aria-label="Kategorie auswählen"><button className={category === "all" ? "active" : ""} type="button" onClick={() => setCategory("all")}>Alle Kategorien</button>{categories.map(item => <button key={item} className={item === category ? "active" : ""} type="button" onClick={() => setCategory(item)}>{marketplaceCategoryLabel(item)}</button>)}</div> : null}

        {catalogue.isLoading ? <MarketplaceLoading /> : null}
        {catalogue.isError ? <StatePanel code="MARKET/ERROR" state="error" title="Marktplatz derzeit nicht verfügbar" body="Die freigegebenen Partnerangebote konnten nicht verifiziert werden. Bitte versuche es später erneut." /> : null}
        {!catalogue.isLoading && !catalogue.isError && products.length === 0 ? <StatePanel code="MARKET/EMPTY" title="Noch keine freigegebenen Angebote" body="Sobald ein Partner freigegeben ist und Artikel aktiviert hat, erscheinen die Produkte hier. Für KiemenKumpel können die Artikel später aus deiner PDF vorbereitet und kontrolliert eingepflegt werden." /> : null}
        {!catalogue.isLoading && !catalogue.isError && products.length > 0 && filtered.length === 0 ? <StatePanel code="MARKET/FILTER" title="Kein passendes Angebot" body="Ändere die Suche oder wähle einen anderen Partner." /> : null}
        {visibleProducts.length ? <div className="marketplace-grid">{visibleProducts.map(product => {
          const isFavorite = favorites.some(favorite => favorite.id === product.id);
          return <article key={product.id} className="marketplace-card"><button type="button" className={`marketplace-favorite-toggle ${isFavorite ? "is-favorite" : ""}`} onClick={() => toggleFavorite(product)} aria-label={`${product.title} ${isFavorite ? "aus der Merkliste entfernen" : "zur Merkliste hinzufügen"}`} aria-pressed={isFavorite}><Heart size={17} fill={isFavorite ? "currentColor" : "none"} /></button><Link href={`/marketplace/product/${product.id}`} className="marketplace-card__image">{product.imageUrl ? <SmartImage src={product.imageUrl} alt={product.imageAltText ?? product.title} widths={MARKETPLACE_CARD_WIDTHS} sizes="(min-width: 1200px) 360px, (min-width: 760px) 33vw, 50vw" /> : <span><PackageOpen size={31} />Kein Produktbild</span>}</Link><div className="marketplace-card__body"><p className="marketplace-card__disclosure">{marketplaceDisclosure(product)}</p><span className="marketplace-category">{marketplaceCategoryLabel(product.marketplaceCategory)}</span><Link href={`/marketplace/product/${product.id}`}><h3>{product.title}</h3></Link>{product.description ? <p className="marketplace-card__description">{product.description}</p> : <p className="marketplace-card__description">Mehr Details und Bedingungen direkt beim Partner.</p>}<div className="marketplace-card__offer"><div className="marketplace-card__price"><span>Preis</span><strong>{product.priceLabel ?? "Preis beim Partner"}</strong></div><span className="marketplace-card__vendor">{product.sourceVendor ?? (product.partnerType === "company" ? "Unternehmenspartner" : "Persönliche Empfehlung")}</span></div><div className="marketplace-card__actions"><Link href={`/marketplace/product/${product.id}`} className="marketplace-detail-link">Details <ArrowRight size={15} /></Link><span className={isFavorite ? "marketplace-saved-status" : "marketplace-save-hint"}>{isFavorite ? "Gemerkt" : "Merken per Herz"}</span></div></div></article>;
        })}</div> : null}
        {visibleCount < filtered.length ? <div className="marketplace-more"><button type="button" className="secondary-action" onClick={() => setVisibleCount(count => count + MARKETPLACE_PAGE_SIZE)}>Weitere {Math.min(MARKETPLACE_PAGE_SIZE, filtered.length - visibleCount)} Produkte laden</button><span>{visibleCount} von {filtered.length} Produkten angezeigt</span></div> : null}
      </section>

      <MarketplaceFavorites open={favoritesOpen} onClose={() => setFavoritesOpen(false)} favorites={favorites} onChange={next => { setFavorites(next); writeMarketplaceFavorites(next); }} />
    </div>
  );
}

function MarketplaceFavorites({ open, onClose, favorites, onChange }: { open: boolean; onClose: () => void; favorites: MarketplaceProduct[]; onChange: (next: MarketplaceProduct[]) => void }) {
  if (!open) return null;
  return <div className="marketplace-cart-layer" role="dialog" aria-modal="true" aria-label="Favoriten in der Merkliste"><button className="marketplace-cart-backdrop" type="button" aria-label="Merkliste schließen" onClick={onClose} /><aside className="marketplace-cart marketplace-favorites"><header><div><p className="eyebrow">Deine Merkliste</p><h2>Favoriten</h2></div><button type="button" onClick={onClose} aria-label="Schließen"><X size={20} /></button></header>{favorites.length === 0 ? <div className="marketplace-cart-empty"><Heart size={27} /><p>Markiere Produkte mit dem Herz, damit sie hier für später gespeichert bleiben.</p></div> : <div className="marketplace-favorite-list">{favorites.map(product => <article key={product.id} className="marketplace-favorite-line">{product.imageUrl ? <SmartImage src={product.imageUrl} alt="" widths={THUMBNAIL_WIDTHS} sizes="96px" /> : <span className="marketplace-cart-fallback"><PackageOpen size={16} /></span>}<div><strong>{product.title}</strong><small>{product.priceLabel ?? "Preis beim Partner"} · {product.partnerName}</small></div><a className="marketplace-favorite-link" href={product.destinationUrl} target="_blank" rel="sponsored nofollow noopener" aria-label={`${product.title} beim Partner öffnen`}><ExternalLink size={15} /></a><button className="marketplace-remove" type="button" aria-label={`${product.title} aus der Merkliste entfernen`} onClick={() => onChange(favorites.filter(favorite => favorite.id !== product.id))}><Heart size={16} fill="currentColor" /></button></article>)}</div>}<p className="marketplace-cart-note">Favoriten bleiben nur auf diesem Gerät. Preis, Verfügbarkeit, Zahlung, Versand und Rückgabe gelten beim jeweiligen Partner.</p></aside></div>;
}

function MarketplaceLoading() {
  return <section className="marketplace-loading" aria-busy="true" aria-live="polite" role="status"><div className="marketplace-loading__copy"><span className="marketplace-loading__pulse" aria-hidden="true" /><div><strong>Partnerangebote werden geprüft</strong><p>Es werden nur aktuell freigegebene, aktive Angebote geladen.</p></div></div><div className="marketplace-loading__grid" aria-hidden="true">{Array.from({ length: 4 }, (_, index) => <div className="marketplace-loading__card" key={index}><i /><span /><b /><em /></div>)}</div></section>;
}
