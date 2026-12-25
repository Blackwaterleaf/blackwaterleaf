import { Pagination } from "@/components/Pagination";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/i18n";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";

const SPECIES_KNOWLEDGE_PAGE_SIZE = 5;

export default function SpeciesKnowledge() {
  const params = useParams<{ scientificName: string }>();
  const { locale } = useI18n();
  const scientificName = params.scientificName ?? "";
  const [pageIndex, setPageIndex] = useState(0);
  const entries = trpc.knowledge.listBySpecies.useQuery(
    { scientificName, locale },
    {
      enabled: Boolean(scientificName),
      retry: false,
      refetchOnWindowFocus: false,
    }
  );
  useEffect(() => {
    setPageIndex(0);
  }, [scientificName, locale]);
  const speciesEntries = entries.data ?? [];
  const page = Math.min(
    pageIndex,
    Math.max(
      0,
      Math.ceil(speciesEntries.length / SPECIES_KNOWLEDGE_PAGE_SIZE) - 1
    )
  );
  const visibleEntries = speciesEntries.slice(
    page * SPECIES_KNOWLEDGE_PAGE_SIZE,
    (page + 1) * SPECIES_KNOWLEDGE_PAGE_SIZE
  );

  return (
    <div className="species-knowledge-page reference-page reference-page--botany">
      <Link className="species-knowledge-back" href="/assistant">
        <ArrowLeft size={18} />
        Zur Artenbestimmung
      </Link>
      <header className="species-knowledge-header">
        <span className="eyebrow">Datenbank · veröffentlichte Quellen</span>
        <h1>{scientificName}</h1>
        <p>
          Der wissenschaftliche Name stammt aus einem unbestätigten
          KI-Vorschlag. Diese Ansicht zeigt nur vorhandene veröffentlichte
          Beiträge, die diesen Namen nennen, und deren Quellen.
        </p>
      </header>
      {entries.isLoading ? (
        <p className="species-knowledge-status" role="status">
          <Loader2 className="spin" size={16} /> Einträge werden geladen …
        </p>
      ) : entries.isError ? (
        <div className="species-knowledge-error" role="alert">
          <p>
            Die Datenbank ist momentan nicht erreichbar. Es werden keine
            Ersatzartikel angezeigt.
          </p>
          <button type="button" onClick={() => void entries.refetch()}>
            Erneut versuchen
          </button>
        </div>
      ) : !entries.data?.length ? (
        <article className="species-knowledge-empty">
          <h2>Noch kein veröffentlichter Eintrag</h2>
          <p>
            Für {scientificName} sind aktuell keine passenden veröffentlichten
            Beiträge hinterlegt. Das ist weder eine Bestätigung noch eine
            Widerlegung des KI-Vorschlags.
          </p>
          <Link href="/knowledge">Gesamte Datenbank öffnen</Link>
        </article>
      ) : (
        <>
          {visibleEntries.map(entry => (
            <article
              className="species-knowledge-entry glass-panel"
              key={entry.id}
            >
              <h2>{entry.title}</h2>
              <p>{entry.excerpt}</p>
              <div className="species-knowledge-sources">
                {entry.sources.map(source => (
                  <p key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.label} <ExternalLink size={12} />
                    </a>
                  </p>
                ))}
              </div>
            </article>
          ))}
          {speciesEntries.length > SPECIES_KNOWLEDGE_PAGE_SIZE ? (
            <Pagination
              page={page}
              hasNextPage={
                (page + 1) * SPECIES_KNOWLEDGE_PAGE_SIZE < speciesEntries.length
              }
              onPageChange={setPageIndex}
              locale={locale}
              label={
                locale === "de"
                  ? "Artenwissen blättern"
                  : "Browse species knowledge"
              }
            />
          ) : null}
        </>
      )}
    </div>
  );
}
