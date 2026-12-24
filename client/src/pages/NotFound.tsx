import { ReferenceEmptyState, ReferenceHero } from "@/components/ReferenceOverlay";
import { REFERENCE_ASSETS } from "@/lib/worlds";
import { Home, Leaf, Search } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="reference-page reference-page--botany reference-not-found">
      <ReferenceHero
        tone="botany"
        image={REFERENCE_ASSETS.botany}
        eyebrow="Hinweis · 404"
        title="Dieser Pfad endet hier."
        subtitle="Die angefragte Seite existiert nicht oder wurde an einen anderen Ort verschoben. Deine privaten Daten bleiben unverändert."
        icon={Search}
        badge="Navigation"
      />
      <ReferenceEmptyState
        tone="botany"
        state="error"
        code="Hinweis · 404"
        title="Seite nicht gefunden"
        body="Kehre zur Startseite zurück oder entdecke die vorhandenen Naturwelten. Es wurden keine Inhalte, Messwerte oder Konten ersetzt."
        action={<Link className="primary-action" href="/"><Home size={16} />Zur Startseite</Link>}
      />
      <section className="reference-recovery-grid" aria-label="Verfügbare Ziele">
        <Link href="/explore"><Leaf size={17} /><span><strong>Entdecken</strong><small>Welten und Wissen öffnen</small></span></Link>
        <Link href="/community"><Search size={17} /><span><strong>Community</strong><small>Freigegebene Momente ansehen</small></span></Link>
      </section>
    </div>
  );
}
