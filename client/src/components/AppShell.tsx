import {
  Bell,
  BookOpenText,
  Compass,
  Home,
  Leaf,
  Search,
  ShoppingBag,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { resolveAccountLocale, useI18n, type AppLocale } from "@/i18n";
import { SEO_LOCALES, getSeoMeta } from "@/lib/seo";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { lazy, useEffect, type PropsWithChildren } from "react";
import { ConnectionStateBanner } from "./ConnectionStateBanner";

const IdentificationShell = lazy(() =>
  import("./IdentificationShell").then(module => ({ default: module.IdentificationShell })),
);

const SEO_ORIGIN = "https://blackwaterleaf.com";


export function AppShell({ children }: PropsWithChildren) {
  const [location] = useLocation();
  const auth = useAuth();
  const { locale, setLocale, t } = useI18n();
  const utils = trpc.useUtils();
  const profile = trpc.profile.me.useQuery(undefined, {
    enabled: auth.isAuthenticated,
    retry: false,
  });
  const experience = trpc.gamification.summary.useQuery(undefined, {
    enabled: auth.isAuthenticated,
    retry: false,
  });
  const dailyCheckIn = trpc.gamification.dailyCheckIn.useMutation({
    onSuccess: () => void utils.gamification.summary.invalidate(),
  });

  useEffect(() => {
    if (!profile.data?.locale) return;
    const accountLocale = resolveAccountLocale(locale, profile.data.locale);
    if (accountLocale !== locale) setLocale(accountLocale);
  }, [locale, profile.data?.locale, setLocale]);

  useEffect(() => {
    if (
      !auth.isAuthenticated ||
      experience.data?.status !== "ready" ||
      dailyCheckIn.isPending ||
      dailyCheckIn.isSuccess
    )
      return;
    dailyCheckIn.mutate();
  }, [auth.isAuthenticated, dailyCheckIn, experience.data?.status]);
  useEffect(() => {
    const pathname = location.split("?")[0] || "/";
    const noIndex = pathname.startsWith("/profile") || pathname.startsWith("/community") || pathname.startsWith("/admin") || pathname.startsWith("/flow/");
    const meta = getSeoMeta(pathname, locale);
    const setMeta = (selector: string, attribute: "name" | "property", value: string) => {
      let element = document.querySelector<HTMLMetaElement>(selector);
      if (!element) {
        element = document.createElement("meta");
        element.setAttribute(attribute, selector.match(/^[^=]+="([^"]+)"/)?.[1] ?? "");
        document.head.appendChild(element);
      }
      element.content = value;
    };
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", noIndex ? "noindex, nofollow, noarchive" : "index, follow");
    document.title = meta.title;
    document.documentElement.lang = locale;
    setMeta('meta[name="description"]', "name", meta.description);
    setMeta('meta[name="keywords"]', "name", meta.keywords);
    setMeta('meta[property="og:title"]', "property", meta.title);
    setMeta('meta[property="og:description"]', "property", meta.description);
    const localizedUrl = (targetLocale: AppLocale) => {
      const url = new URL(pathname, SEO_ORIGIN);
      if (targetLocale !== "de") url.searchParams.set("lang", targetLocale);
      return url.href;
    };
    const canonicalUrl = localizedUrl(locale);
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
    setMeta('meta[property="og:url"]', "property", canonicalUrl);
    document.querySelectorAll('link[data-seo-alternate="true"]').forEach(link => link.remove());
    if (!noIndex) for (const targetLocale of SEO_LOCALES) {
      const alternate = document.createElement("link");
      alternate.rel = "alternate";
      alternate.hreflang = targetLocale;
      alternate.href = localizedUrl(targetLocale);
      alternate.dataset.seoAlternate = "true";
      document.head.appendChild(alternate);
    }
  }, [locale, location]);

  const isAuthPage =
    location === "/login" ||
    location === "/register" ||
    location === "/forgot-password" ||
    location === "/verify-email" ||
    location === "/reset-password";
  if (!isAuthPage) {
    return <IdentificationShell>{children}</IdentificationShell>;
  }

  return (
    <div className="app-frame">
      <div className="ambient-grid" aria-hidden="true" />
      <div className="scanlines" aria-hidden="true" />
      <header className="top-shell">
        <Link
          href="/"
          className="brand-lockup"
          aria-label="BlackWaterLeaf Home"
        >
          <span className="brand-mark">
            <img src="/icons/blackwaterleaf-192.png" alt="BlackWaterLeaf Logo" />
          </span>
          <span className="brand-name">BLACKWATERLEAF</span>
        </Link>
        <div className="top-actions">
          <Link
            href="/explore"
            className="icon-button"
            aria-label={t("tabs.explore")}
          >
            <Search size={18} />
          </Link>
          <Link
            href="/marketplace"
            className="icon-button marketplace-header-button"
            aria-label="Marktplatz"
          >
            <ShoppingBag size={18} />
          </Link>
          <Link
            href="/community"
            className="icon-button notification-button"
            aria-label={t("tabs.community")}
          >
            <Bell size={18} />
          </Link>
          <details className="profile-quick-menu">
            <summary
              className="icon-button profile-button"
              aria-label={t("tabs.profile")}
            >
              <UserRound size={18} />
            </summary>
            <div className="profile-quick-menu__panel">
              <p className="profile-quick-menu__eyebrow">
                PROFIL · SCHNELLWAHL
              </p>
              <Link href="/profile" className="profile-quick-menu__item">
                Profil öffnen
              </Link>
              <Link
                href="/profile/settings#profile-edit"
                className="profile-quick-menu__item"
              >
                Profil verwalten
              </Link>
              <Link
                href="/profile/settings#profile-avatar"
                className="profile-quick-menu__item"
              >
                Profilbild bearbeiten
              </Link>
              <Link href="/world/botany" className="profile-quick-menu__item">
                Botanik
              </Link>
              <Link href="/world/aquarium" className="profile-quick-menu__item">
                Aquaristik
              </Link>
              <Link
                href="/world/terrarium"
                className="profile-quick-menu__item"
              >
                Terraristik
              </Link>
              <Link
                href="/profile/settings#profile-tools"
                className="profile-quick-menu__item"
              >
                Einstellungen &amp; Werkzeuge
              </Link>
              {profile.data?.role === "admin" ? (
                <Link
                  href="/admin"
                  className="profile-quick-menu__item profile-quick-menu__item--admin"
                >
                  Admin-Dashboard
                </Link>
              ) : null}
            </div>
          </details>
        </div>
      </header>
      <ConnectionStateBanner />
      <main className="app-content">{children}</main>
      <footer className="legal-footer">
        <span>© BlackWaterLeaf</span>
        <Link href="/impressum">Impressum</Link>
        <Link href="/datenschutz">Datenschutz</Link>
      </footer>
    </div>
  );
}
