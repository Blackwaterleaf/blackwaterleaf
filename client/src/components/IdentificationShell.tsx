import { type PropsWithChildren } from "react";
import {
  Bell,
  BookOpen,
  Camera,
  Compass,
  Cpu,
  Leaf,
  Map,
  Search,
  Store,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import "@/styles/identification.css";
import "@/styles/identification-motion.css";
import "@/styles/reference-global.css";

export function IdentificationShell({ children }: PropsWithChildren) {
  const [location] = useLocation();
  const aiPage = location.startsWith("/assistant");
  const explorePage = location === "/explore" || location.startsWith("/world/");
  const mapPage = location.startsWith("/map");
  const capturePage = location.startsWith("/flow/");
  const database = location === "/knowledge" || location.startsWith("/knowledge/");
  const feedPage = location.startsWith("/community");
  const profilePage = location.startsWith("/profile");
  return (
    <div className="identification-shell">
      <header className="identification-header">
        <Link
          href="/"
          className="identification-brand"
          aria-label="Blackwaterleaf Startseite"
        >
          <span className="identification-brand__mark">
            <Leaf size={25} strokeWidth={1.4} />
          </span>
          <span>
            <strong>Blackwaterleaf</strong>
            <small>
              KI-Assistent / Artenbestimmung{database ? " · Datenbank" : ""}
            </small>
          </span>
        </Link>
        <nav
          className="identification-header__actions"
          aria-label="Schnellzugriff"
        >
          <Link href="/explore" aria-label="Suche">
            <Search />
          </Link>
          <Link href="/marketplace" aria-label="Marktplatz">
            <Store />
          </Link>
          <Link href="/community" aria-label="Community öffnen">
            <Bell />
          </Link>
          <Link href="/profile" aria-label="Profil">
            <UserRound />
          </Link>
        </nav>
      </header>
      <main className="identification-content">{children}</main>
      <nav className="identification-navigation" aria-label="Hauptnavigation">
        <Link href="/explore" className={explorePage ? "active" : ""} aria-current={explorePage ? "page" : undefined}>
          <Compass />
          <span>Entdecken</span>
        </Link>
        <Link href="/map" className={mapPage ? "active" : ""} aria-current={mapPage ? "page" : undefined}>
          <Map />
          <span>Karte</span>
        </Link>
        <Link href="/flow/foto" className={capturePage ? "active" : ""} aria-current={capturePage ? "page" : undefined}>
          <Camera />
          <span>Erfassen</span>
        </Link>
        <Link
          href="/assistant"
          className={`identification-navigation__core ${aiPage ? "active" : ""}`}
          aria-current={aiPage ? "page" : undefined}
        >
          <span className="identification-navigation__orb">
            <Cpu />
          </span>
          <span>KI</span>
        </Link>
        <Link
          href="/knowledge"
          className={database ? "active" : ""}
          aria-current={database ? "page" : undefined}
        >
          <BookOpen />
          <span>Datenbank</span>
        </Link>
        <Link href="/community" className={feedPage ? "active" : ""} aria-current={feedPage ? "page" : undefined}>
          <UsersRound />
          <span>Feed</span>
        </Link>
        <Link href="/profile" className={profilePage ? "active" : ""} aria-current={profilePage ? "page" : undefined}>
          <UserRound />
          <span>Profil</span>
        </Link>
      </nav>
    </div>
  );
}
