import { Pagination } from "@/components/Pagination";
import { ReferenceHero } from "@/components/ReferenceOverlay";
import { StatePanel } from "@/components/StatePanel";
import { useI18n } from "@/i18n";
import { REFERENCE_ASSETS } from "@/lib/worlds";
import { trpc } from "@/lib/trpc";
import { BookOpen, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";

const KNOWLEDGE_PAGE_SIZE = 10;

export default function Knowledge() {
  const { locale, t } = useI18n();
  const [pageIndex, setPageIndex] = useState(0);
  const articles = trpc.knowledge.listPublished.useQuery(
    { locale, limit: 20 },
    { retry: false, refetchOnWindowFocus: false }
  );
  useEffect(() => {
    setPageIndex(0);
  }, [locale]);
  const publishedArticles = articles.data ?? [];
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(publishedArticles.length / KNOWLEDGE_PAGE_SIZE) - 1)
  );
  const visibleArticles = publishedArticles.slice(
    page * KNOWLEDGE_PAGE_SIZE,
    (page + 1) * KNOWLEDGE_PAGE_SIZE
  );

  return (
    <div className="reference-page reference-page--botany">
      <ReferenceHero
        tone="botany"
        image={REFERENCE_ASSETS.botany}
        eyebrow={t("knowledge.eyebrow")}
        title={t("knowledge.title")}
        subtitle={
          locale === "de"
            ? "Fakten vor Vermutungen."
            : "Facts before assumptions."
        }
        icon={BookOpen}
      />
      {articles.isLoading ? (
        <StatePanel
          code="KNOWLEDGE/CONNECT"
          state="loading"
          title={t("common.loading")}
          body={t("home.truth.body")}
        />
      ) : articles.isError ? (
        <StatePanel
          code="KNOWLEDGE/ERROR"
          state="error"
          title={t("common.error")}
          body={
            locale === "de"
              ? "Veröffentlichte Quellenbeiträge konnten nicht geladen werden. Es werden keine Ersatzartikel angezeigt."
              : "Published source-backed entries could not be loaded. No replacement articles are shown."
          }
        />
      ) : !publishedArticles.length ? (
        <p className="knowledge-empty-note" role="status">
          {locale === "de"
            ? "Quellenbelegte Naturwissen-Beiträge erscheinen hier, sobald sie veröffentlicht sind."
            : "Source-backed nature knowledge entries will appear here once published."}
        </p>
      ) : (
        <>
          <div className="knowledge-grid">
            {visibleArticles.map(article => (
              <article key={article.id} className="knowledge-card glass-panel">
                <span className="evidence-chip">{article.evidenceState}</span>
                <h2>{article.title}</h2>
                <p>{article.excerpt}</p>
                <div className="source-list">
                  {article.sources.map(source => (
                    <a
                      key={source.url}
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.label}
                      <ExternalLink size={12} />
                    </a>
                  ))}
                </div>
              </article>
            ))}
          </div>
          {publishedArticles.length > KNOWLEDGE_PAGE_SIZE ? (
            <Pagination
              page={page}
              hasNextPage={
                (page + 1) * KNOWLEDGE_PAGE_SIZE < publishedArticles.length
              }
              onPageChange={setPageIndex}
              locale={locale}
              label={
                locale === "de"
                  ? "Wissensbeiträge blättern"
                  : "Browse knowledge entries"
              }
            />
          ) : null}
        </>
      )}
    </div>
  );
}
