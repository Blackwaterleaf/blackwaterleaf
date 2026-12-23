import {
  Bell,
  BookOpen,
  Camera,
  Check,
  Compass,
  Cpu,
  Droplets,
  Fish,
  Leaf,
  Map,
  Search,
  ShieldCheck,
  Store,
  UserRound,
  UsersRound,
} from "lucide-react";
import { REFERENCE_ASSETS, WORLD_ASSETS } from "@/lib/worlds";
import "@/styles/design-preview.css";

type MockPage = {
  id: string;
  label: string;
  kicker: string;
  title: string;
  subtitle: string;
  tone: "botany" | "aquarium" | "ai" | "knowledge" | "feed" | "profile";
  image?: string;
};

const pages: MockPage[] = [
  { id: "explore", label: "Entdecken", kicker: "NATURWELTEN", title: "Natur entdecken.", subtitle: "Botanik, Aquaristik und Terraristik in einem ruhigen System.", tone: "botany", image: REFERENCE_ASSETS.botany },
  { id: "botany", label: "Botanik", kicker: "PFLANZEN", title: "Grün verstehen.", subtitle: "Arten, Pflege und Beobachtung für lebendige Lebensräume.", tone: "botany", image: REFERENCE_ASSETS.botany },
  { id: "aquarium", label: "Aquarium", kicker: "AQUARISTIK", title: "Wasser im Gleichgewicht.", subtitle: "Becken, Werte und Unterwasserwelt auf einen Blick.", tone: "aquarium", image: REFERENCE_ASSETS.aquarium },
  { id: "ai", label: "KI", kicker: "KI-ARTENBESTIMMUNG", title: "Natur erkennen.", subtitle: "Pflanzen und Tiere. Mit einem neuen Blick.", tone: "ai", image: REFERENCE_ASSETS.ai },
  { id: "knowledge", label: "Datenbank", kicker: "NATURWISSEN", title: "Fakten vor Vermutungen.", subtitle: "Quellenbasiertes Wissen, ruhig und nachvollziehbar.", tone: "knowledge", image: REFERENCE_ASSETS.botany },
  { id: "feed", label: "Feed", kicker: "COMMUNITY", title: "Echte Momente.", subtitle: "Naturbeobachtungen von echten Konten, sichtbar und ehrlich.", tone: "feed", image: WORLD_ASSETS.terrarium },
  { id: "profile", label: "Profil", kicker: "DEIN KONTO", title: "Deine Natur.", subtitle: "Konto, Sammlungen und Freigaben an einem Ort.", tone: "profile" },
];

function Header() {
  return (
    <header className="mock-screen__header">
      <div className="mock-brand">
        <span className="mock-brand__mark"><Leaf size={18} /></span>
        <span><strong>Blackwaterleaf</strong><small>KI-Assistent / Artenbestimmung</small></span>
      </div>
      <div className="mock-header-actions" aria-hidden="true"><Search /><Store /><Bell /><UserRound /></div>
    </header>
  );
}

function BottomNav({ active }: { active: string }) {
  const items = [
    ["Entdecken", Compass, "explore"],
    ["Karte", Map, "map"],
    ["Erfassen", Camera, "capture"],
    ["KI", Cpu, "ai"],
    ["Datenbank", BookOpen, "knowledge"],
    ["Feed", UsersRound, "feed"],
    ["Profil", UserRound, "profile"],
  ] as const;
  return <nav className="mock-screen__nav" aria-label="Vorschau Hauptnavigation">{items.map(([label, Icon, id]) => <span key={id} className={active === id ? "is-active" : ""}><Icon /><small>{label}</small></span>)}</nav>;
}

function Hero({ page }: { page: MockPage }) {
  return <section className={`mock-screen__hero ${page.image ? "" : "mock-screen__hero--plain"}`}>
    {page.image ? <img src={page.image} alt="" /> : null}
    <div className="mock-screen__hero-shade" />
    <div className="mock-screen__hero-copy"><span className="mock-kicker">{page.kicker}</span><h2>{page.title}</h2><p>{page.subtitle}</p>{page.id === "ai" ? <span className="mock-status">KI kommt noch</span> : null}</div>
  </section>;
}

function Body({ id }: { id: string }) {
  if (id === "ai") return <div className="mock-body"><section className="mock-upload"><span>DEINE BILDER</span><div className="mock-upload-icon"><Camera /><b>+</b></div><small>Bild auswählen oder aufnehmen</small><em><span>0/3 Bilder</span><span>/10</span></em></section><button className="mock-button mock-button--disabled" type="button" disabled><Cpu size={15} />Analyse starten</button></div>;
  if (id === "knowledge") return <div className="mock-body"><article className="mock-card"><span className="mock-chip">GEPRÜFT</span><h3>Quellenbasiertes Naturwissen</h3><p>Veröffentlichte Beiträge mit nachvollziehbaren Quellen und ruhigem Lesefluss.</p><a>Quellen öffnen <span>↗</span></a></article><article className="mock-card"><span className="mock-chip">DATENBANK</span><h3>Arten sicher einordnen</h3><p>Botanik, Aquaristik und Terraristik wachsen in einer gemeinsamen Wissensstruktur.</p><a>Mehr erfahren <span>↗</span></a></article></div>;
  if (id === "feed") return <div className="mock-body"><article className="mock-post"><div className="mock-post__author"><span>JL</span><div><strong>Jana L.</strong><small>Heute, 12:18</small></div></div><img src={WORLD_ASSETS.terrarium} alt="Echter Community-Naturmoment" /><p>Ein neuer Naturmoment aus dem Terrarium.</p><div className="mock-post__meta"><span>♡ 24</span><span>12 Kommentare</span></div></article></div>;
  if (id === "profile") return <div className="mock-body"><section className="mock-account"><span className="mock-avatar"><UserRound /></span><div><span className="mock-chip">KONTO</span><h3>Tim Höfges</h3><p>Deine privaten Sammlungen und Freigaben.</p></div><ShieldCheck /></section><article className="mock-card mock-card--compact"><h3>Meine Bereiche</h3><div className="mock-stat-row"><span>Botanik</span><b>12 Einträge</b></div><div className="mock-stat-row"><span>Aquaristik</span><b>3 Becken</b></div><div className="mock-stat-row"><span>Freigaben</span><b>Aktiv</b></div></article></div>;
  if (id === "aquarium") return <div className="mock-body"><article className="mock-card"><span className="mock-chip mock-chip--cyan">AKTIVES BECKEN</span><h3>Mein Süßwasserbecken</h3><div className="mock-stat-row"><span>Temperatur</span><b>24,5 °C</b></div><div className="mock-stat-row"><span>pH-Wert</span><b>6,8</b></div></article><div className="mock-two-cards"><article className="mock-card"><Droplets /><strong>Wasserwerte</strong><small>Privat verwalten</small></article><article className="mock-card"><Fish /><strong>Besatz</strong><small>Arten im Blick</small></article></div></div>;
  if (id === "botany") return <div className="mock-body"><article className="mock-card"><span className="mock-chip">SAMMLUNG</span><h3>Meine Pflanzen</h3><div className="mock-plant-row"><span className="mock-plant-dot" /><div><strong>Monstera deliciosa</strong><small>Zuletzt gepflegt heute</small></div><Check /></div><div className="mock-plant-row"><span className="mock-plant-dot mock-plant-dot--light" /><div><strong>Anubias barteri</strong><small>Aquarium · privat</small></div><Check /></div></article><button className="mock-button" type="button"><Leaf size={15} />Pflanze hinzufügen</button></div>;
  return <div className="mock-body"><div className="mock-two-cards"><article className="mock-card"><Leaf /><strong>Botanik</strong><small>Pflanzen & Pflege</small></article><article className="mock-card"><Fish /><strong>Aquarium</strong><small>Wasser & Leben</small></article></div><article className="mock-card"><span className="mock-chip">HEUTE</span><h3>Ein ruhiger Ort für echte Beobachtungen.</h3><p>Entdecke Themen, speichere Wissen und erfasse nur, was wirklich passiert.</p></article></div>;
}

function MockScreen({ page }: { page: MockPage }) {
  const active = page.id === "botany" || page.id === "aquarium" ? "explore" : page.id;
  return <article className={`mock-screen mock-screen--${page.tone}`}><Header /><div className="mock-screen__content"><Hero page={page} /><Body id={page.id} /></div><BottomNav active={active} /></article>;
}

export default function DesignPreview() {
  return <main className="design-preview"><header className="design-preview__intro"><span className="mock-chip">DESIGN-MOCKUP · NICHT LIVE</span><h1>Ein Muster. Viele Naturwelten.</h1><p>Alle Hauptseiten folgen derselben ruhigen Blackwaterleaf-Sprache. Themen bekommen eigene Akzente, Funktionen und echte Daten bleiben in den produktiven Seiten erhalten.</p></header><section className="design-preview__grid">{pages.map(page => <div key={page.id} className="design-preview__item"><div className="design-preview__label"><span>{page.label}</span><small>{page.tone === "ai" ? "Violetter KI-Akzent" : page.tone === "aquarium" ? "Cyaner Wasser-Akzent" : page.tone === "profile" ? "Neutraler Konto-Akzent" : "Botanischer Grün-Akzent"}</small></div><MockScreen page={page} /></div>)}</section><p className="design-preview__note">Diese Vorschau ist eine kostengünstige visuelle Entscheidungshilfe. Sie verändert keine produktiven Routen und führt keine echten Aktionen aus.</p></main>;
}
