import { Pagination } from "@/components/Pagination";
import { ReferenceHero } from "@/components/ReferenceOverlay";
import { StatePanel } from "@/components/StatePanel";
import {
  MARKETPLACE_CARD_WIDTHS,
  SmartImage,
  THUMBNAIL_WIDTHS,
} from "@/components/SmartImage";
import {
  readMarketplaceFavorites,
  toggleMarketplaceFavorite,
  writeMarketplaceFavorites,
} from "@/lib/marketplaceCart";
import {
  marketplaceCategoryLabel,
  marketplaceDisclosure,
  type MarketplaceProduct,
} from "@/lib/marketplacePresentation";
import { trpc } from "@/lib/trpc";
import { REFERENCE_ASSETS } from "@/lib/worlds";
import {
  ArrowRight,
  ExternalLink,
  Heart,
  PackageOpen,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";

/** Cards rendered per page; navigation replaces the current cards. */
export const MARKETPLACE_PAGE_SIZE = 12;

export default function Marketplace() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [partnerId, setPartnerId] = useState<number | "all">("all");
  const [category, setCategory] = useState<string | "all">("all");
  const [favorites, setFavorites] = useState<MarketplaceProduct[]>([]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const catalogue = trpc.partners.marketplacePage.useQuery(
    {
      page: pageIndex,
      limit: MARKETPLACE_PAGE_SIZE,
      search: debouncedSearch,
      partnerId: partnerId === "all" ? undefined : partnerId,
      category: category === "all" ? undefined : category,
    },
    {
      retry: false,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      gcTime: 60_000,
    }
  );

  useEffect(() => {
    document.title = "Marktplatz · BlackWaterLeaf";
    setFavorites(readMarketplaceFavorites());
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPageIndex(0);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const products = catalogue.data?.products ?? [];
  const partners = catalogue.data?.partners ?? [];
  const categories = useMemo(
    () =>
      [...(catalogue.data?.categories ?? [])].sort((first, second) =>
        marketplaceCategoryLabel(first).localeCompare(
          marketplaceCategoryLabel(second),
          "de"
        )
      ),
    [catalogue.data?.categories]
  );
  const hasFilters =
    Boolean(debouncedSearch) || partnerId !== "all" || category !== "all";
  const selectPartner = (value: number | "all") => {
    setPartnerId(value);
    setPageIndex(0);
  };
  const selectCategory = (value: string | "all") => {
    setCategory(value);
    setPageIndex(0);
  };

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

      <section className="marketplace-toolbar" aria-label="Produkte filtern">
        <label className="marketplace-search">
          <Search size={18} />
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            maxLength={200}
            placeholder="Produkte oder Partner suchen"
            aria-label="Produkte oder Partner suchen"
          />
        </label>
        <button
          className="marketplace-cart-trigger"
          type="button"
          onClick={() => setFavoritesOpen(true)}
          aria-label="Merkliste öffnen"
        >
          <Heart size={18} />
          <span>Merkliste</span>
        </button>
      </section>

      <section
        id="partnerangebote"
        className="marketplace-catalogue"
        aria-label="Partnerangebote"
      >
        <div className="section-heading">
          <h2>Partnerangebote</h2>
        </div>
        {partners.length > 1 ? (
          <div
            className="marketplace-filters"
            role="list"
            aria-label="Partner auswählen"
          >
            <button
              className={partnerId === "all" ? "active" : ""}
              type="button"
              onClick={() => selectPartner("all")}
            >
              Alle Partner
            </button>
            {partners.map(partner => (
              <button
                key={partner.id}
                className={partner.id === partnerId ? "active" : ""}
                type="button"
                onClick={() => selectPartner(partner.id)}
              >
                {partner.name}
              </button>
            ))}
          </div>
        ) : null}
        {categories.length ? (
          <div
            className="marketplace-filters marketplace-filters--categories"
            role="list"
            aria-label="Kategorie auswählen"
          >
            <button
              className={category === "all" ? "active" : ""}
              type="button"
              onClick={() => selectCategory("all")}
            >
              Alle Kategorien
            </button>
            {categories.map(item => (
              <button
                key={item}
                className={item === category ? "active" : ""}
                type="button"
                onClick={() => selectCategory(item)}
              >
                {marketplaceCategoryLabel(item)}
              </button>
            ))}
          </div>
        ) : null}

        {catalogue.isLoading ? <MarketplaceLoading /> : null}
        {catalogue.isError ? (
          <StatePanel
            code="MARKET/ERROR"
            state="error"
            title="Marktplatz derzeit nicht verfügbar"
            body="Die freigegebenen Partnerangebote konnten nicht verifiziert werden. Bitte versuche es später erneut."
          />
        ) : null}
        {!catalogue.isLoading &&
        !catalogue.isError &&
        products.length === 0 &&
        !hasFilters &&
        pageIndex === 0 ? (
          <StatePanel
            code="MARKET/EMPTY"
            title="Noch keine freigegebenen Angebote"
            body="Aktuell sind keine freigegebenen Partnerangebote verfügbar."
          />
        ) : null}
        {!catalogue.isLoading &&
        !catalogue.isError &&
        products.length === 0 &&
        (hasFilters || pageIndex > 0) ? (
          <StatePanel
            code="MARKET/FILTER"
            title="Kein passendes Angebot"
            body="Ändere die Suche oder wähle einen anderen Partner."
          />
        ) : null}
        {!catalogue.isLoading && !catalogue.isError && products.length ? (
          <div className="marketplace-grid">
            {products.map(product => {
              const isFavorite = favorites.some(
                favorite => favorite.id === product.id
              );
              return (
                <article key={product.id} className="marketplace-card">
                  <button
                    type="button"
                    className={`marketplace-favorite-toggle ${isFavorite ? "is-favorite" : ""}`}
                    onClick={() => toggleFavorite(product)}
                    aria-label={`${product.title} ${isFavorite ? "aus der Merkliste entfernen" : "zur Merkliste hinzufügen"}`}
                    aria-pressed={isFavorite}
                  >
                    <Heart
                      size={17}
                      fill={isFavorite ? "currentColor" : "none"}
                    />
                  </button>
                  <Link
                    href={`/marketplace/product/${product.id}`}
                    className="marketplace-card__image"
                  >
                    {product.imageUrl ? (
                      <SmartImage
                        src={product.imageUrl}
                        alt={product.imageAltText ?? product.title}
                        widths={MARKETPLACE_CARD_WIDTHS}
                        sizes="(min-width: 1200px) 360px, (min-width: 760px) 33vw, 50vw"
                      />
                    ) : (
                      <span>
                        <PackageOpen size={31} />
                        Kein Produktbild
                      </span>
                    )}
                  </Link>
                  <div className="marketplace-card__body">
                    <p className="marketplace-card__disclosure">
                      {marketplaceDisclosure(product)}
                    </p>
                    <span className="marketplace-category">
                      {marketplaceCategoryLabel(product.marketplaceCategory)}
                    </span>
                    <Link href={`/marketplace/product/${product.id}`}>
                      <h3>{product.title}</h3>
                    </Link>
                    {product.description ? (
                      <p className="marketplace-card__description">
                        {product.description}
                      </p>
                    ) : (
                      <p className="marketplace-card__description">
                        Mehr Details und Bedingungen direkt beim Partner.
                      </p>
                    )}
                    <div className="marketplace-card__offer">
                      <div className="marketplace-card__price">
                        <span>Preis</span>
                        <strong>
                          {product.priceLabel ?? "Preis beim Partner"}
                        </strong>
                      </div>
                      <span className="marketplace-card__vendor">
                        {product.sourceVendor ??
                          (product.partnerType === "company"
                            ? "Unternehmenspartner"
                            : "Persönliche Empfehlung")}
                      </span>
                    </div>
                    <div className="marketplace-card__actions">
                      <Link
                        href={`/marketplace/product/${product.id}`}
                        className="marketplace-detail-link"
                      >
                        Details <ArrowRight size={15} />
                      </Link>
                      <span
                        className={
                          isFavorite
                            ? "marketplace-saved-status"
                            : "marketplace-save-hint"
                        }
                      >
                        {isFavorite ? "Gemerkt" : "Merken per Herz"}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
        {!catalogue.isLoading &&
        !catalogue.isError &&
        (pageIndex > 0 || catalogue.data?.hasNextPage) ? (
          <Pagination
            page={pageIndex}
            hasNextPage={catalogue.data?.hasNextPage ?? false}
            onPageChange={setPageIndex}
            label="Partnerangebote blättern"
          />
        ) : null}
        <p className="marketplace-card__disclosure">
          BlackWaterLeaf verkauft nicht selbst. Preis, Verfügbarkeit, Zahlung,
          Versand und Rückgabe gelten beim jeweiligen Partner.
        </p>
      </section>

      <MarketplaceFavorites
        open={favoritesOpen}
        onClose={() => setFavoritesOpen(false)}
        favorites={favorites}
        onChange={next => {
          setFavorites(next);
          writeMarketplaceFavorites(next);
        }}
      />
    </div>
  );
}

function MarketplaceFavorites({
  open,
  onClose,
  favorites,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  favorites: MarketplaceProduct[];
  onChange: (next: MarketplaceProduct[]) => void;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  useEffect(() => {
    setPageIndex(0);
  }, [open]);
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(favorites.length / MARKETPLACE_PAGE_SIZE) - 1)
  );
  const visibleFavorites = favorites.slice(
    page * MARKETPLACE_PAGE_SIZE,
    (page + 1) * MARKETPLACE_PAGE_SIZE
  );
  if (!open) return null;
  return (
    <div
      className="marketplace-cart-layer"
      role="dialog"
      aria-modal="true"
      aria-label="Favoriten in der Merkliste"
    >
      <button
        className="marketplace-cart-backdrop"
        type="button"
        aria-label="Merkliste schließen"
        onClick={onClose}
      />
      <aside className="marketplace-cart marketplace-favorites">
        <header>
          <div>
            <p className="eyebrow">Deine Merkliste</p>
            <h2>Favoriten</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Schließen">
            <X size={20} />
          </button>
        </header>
        {favorites.length === 0 ? (
          <div className="marketplace-cart-empty">
            <Heart size={27} />
            <p>
              Markiere Produkte mit dem Herz, damit sie hier für später
              gespeichert bleiben.
            </p>
          </div>
        ) : (
          <div className="marketplace-favorite-list">
            {visibleFavorites.map(product => (
              <article key={product.id} className="marketplace-favorite-line">
                {product.imageUrl ? (
                  <SmartImage
                    src={product.imageUrl}
                    alt=""
                    widths={THUMBNAIL_WIDTHS}
                    sizes="96px"
                  />
                ) : (
                  <span className="marketplace-cart-fallback">
                    <PackageOpen size={16} />
                  </span>
                )}
                <div>
                  <strong>{product.title}</strong>
                  <small>
                    {product.priceLabel ?? "Preis beim Partner"} ·{" "}
                    {product.partnerName}
                  </small>
                </div>
                <a
                  className="marketplace-favorite-link"
                  href={product.destinationUrl}
                  target="_blank"
                  rel="sponsored nofollow noopener"
                  aria-label={`${product.title} beim Partner öffnen`}
                >
                  <ExternalLink size={15} />
                </a>
                <button
                  className="marketplace-remove"
                  type="button"
                  aria-label={`${product.title} aus der Merkliste entfernen`}
                  onClick={() =>
                    onChange(
                      favorites.filter(favorite => favorite.id !== product.id)
                    )
                  }
                >
                  <Heart size={16} fill="currentColor" />
                </button>
              </article>
            ))}
          </div>
        )}
        {favorites.length > MARKETPLACE_PAGE_SIZE ? (
          <Pagination
            page={page}
            hasNextPage={(page + 1) * MARKETPLACE_PAGE_SIZE < favorites.length}
            onPageChange={setPageIndex}
            label="Merkliste blättern"
          />
        ) : null}
        <p className="marketplace-cart-note">
          Favoriten bleiben nur auf diesem Gerät. Preis, Verfügbarkeit, Zahlung,
          Versand und Rückgabe gelten beim jeweiligen Partner.
        </p>
      </aside>
    </div>
  );
}

function MarketplaceLoading() {
  return (
    <section
      className="marketplace-loading"
      aria-busy="true"
      aria-live="polite"
      role="status"
    >
      <div className="marketplace-loading__copy">
        <span className="marketplace-loading__pulse" aria-hidden="true" />
        <div>
          <strong>Partnerangebote werden geprüft</strong>
          <p>Es werden nur aktuell freigegebene, aktive Angebote geladen.</p>
        </div>
      </div>
      <div className="marketplace-loading__grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="marketplace-loading__card" key={index}>
            <i />
            <span />
            <b />
            <em />
          </div>
        ))}
      </div>
    </section>
  );
}
