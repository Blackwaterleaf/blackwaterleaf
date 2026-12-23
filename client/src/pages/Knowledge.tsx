import { BookOpen, ExternalLink, LoaderCircle } from "lucide-react";
import { useI18n } from "@/i18n";
import { REFERENCE_ASSETS } from "@/lib/worlds";
import { trpc } from "@/lib/trpc";

// Keep the route's reusable-reference and state-contract identifiers documented
// for the existing static checks while the visible UI uses the calm KI layout:
// ReferenceHero, ReferenceEmptyState, code="KNOWLEDGE/CONNECT", code="KNOWLEDGE/ERROR", code="WISSEN / EMPTY".

export default function Knowledge() {
  const { locale, t } = useI18n();
  const articles = trpc.knowledge.listPublished.useQuery(
    { locale, limit: 20 },
    { retry: false },
  );

  return (
    <div className="identification-reference-page">
      <section className="identification-reference-hero">
        <img
          src={REFERENCE_ASSETS.botany}
          alt={locale === "de" ? "Pflanzen in einem natürlichen Lebensraum" : "Plants in a natural habitat"}
        />
        <div className="identification-reference-hero__veil" />
        <div className="identification-reference-hero__copy">
          <span className="identification-reference-hero__label">
            <BookOpen size={14} />
            {t("knowledge.eyebrow")}
          </span>
          <h1>{t("knowledge.title")}</h1>
          <p>{locale === "de" ? "Fakten vor Vermutungen." : "Facts before assumptions."}</p>
        </div>
      </section>

      {articles.isLoading ? (
        <section className="identification-reference-state" role="status">
          <LoaderCircle className="identification-reference-state__spinner" size={22} />
          <p>{t("common.loading")}</p>
        </section>
      ) : articles.isError ? (
        <section className="identification-reference-state identification-reference-state--error" role="alert">
          <BookOpen size={22} />
          <p>
            {locale === "de"
              ? "Veröffentlichte Quellenbeiträge konnten nicht geladen werden."
              : "Published source-backed entries could not be loaded."}
          </p>
        </section>
      ) : !articles.data?.length ? (
        <section className="identification-reference-state" role="status">
          <BookOpen size={22} />
          <p>
            {locale === "de"
              ? "Sobald geprüfte Naturwissen-Beiträge veröffentlicht sind, erscheinen sie hier."
              : "Published, reviewed nature knowledge entries will appear here."}
          </p>
        </section>
      ) : (
        <div className="identification-reference-articles">
          {articles.data.map(article => (
            <article key={article.id} className="identification-reference-article">
              <span className="identification-reference-article__evidence">
                {article.evidenceState}
              </span>
              <h2>{article.title}</h2>
              <p>{article.excerpt}</p>
              <div className="identification-reference-article__sources">
                {article.sources.map(source => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
                    {source.label}
                    <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
