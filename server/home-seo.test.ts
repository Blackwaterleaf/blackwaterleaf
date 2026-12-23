import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { getSeoMeta, HOME_SEO_KEYWORDS, HOME_SEO_TITLES } from "../client/src/lib/seo";

const projectRoot = resolve(import.meta.dirname, "..");
const indexHtml = readFileSync(resolve(projectRoot, "client/index.html"), "utf8");
const homePage = readFileSync(resolve(projectRoot, "client/src/pages/Home.tsx"), "utf8");
const appShell = readFileSync(resolve(projectRoot, "client/src/components/AppShell.tsx"), "utf8");
const robotsTxt = readFileSync(resolve(projectRoot, "client/public/robots.txt"), "utf8");
const sitemapFiles = readdirSync(resolve(projectRoot, "client/public")).filter(file => /^sitemap.*\.xml$/.test(file));

describe("Startseite: SEO- und Zugänglichkeitsgrundlagen", () => {
  it("enthält zwischen drei und acht fokussierten Meta-Keywords", () => {
    const keywordTag = indexHtml.match(/<meta name="keywords" content="([^"]+)"\s*\/>/);
    expect(keywordTag?.[1].split(",").map(keyword => keyword.trim()).filter(Boolean)).toEqual([...HOME_SEO_KEYWORDS]);
    expect(HOME_SEO_KEYWORDS).toHaveLength(5);
  });

  it("setzt den Startseitentitel per document.title innerhalb der Zeichenobergrenze", () => {
    expect(homePage).toContain("document.title = pageTitle");
    Object.values(HOME_SEO_TITLES).forEach(title => expect(Array.from(title).length).toBeGreaterThanOrEqual(30));
    Object.values(HOME_SEO_TITLES).forEach(title => expect(Array.from(title).length).toBeLessThanOrEqual(60));
  });

  it("gibt den drei Bildportalen eindeutige sichtbare Fachbezeichnungen und Beschreibungen", () => {
    expect(homePage).toContain('aria-label={locale === "de" ? "BlackWaterLeaf Portale"');
    for (const token of ["Botanik", "Aquaristik", "Terraristik", "Wasserpflanzen & Wissen", "Fische & Wirbellose", "Terrarien & Lebensräume"]) expect(homePage).toContain(token);
    expect(homePage).toContain("home-portal-row");
  });

  it("gibt dem einzigen Startseiten-Logo einen beschreibenden Alternativtext", () => {
    expect(appShell).toContain('alt="BlackWaterLeaf Logo"');
  });

  it("verwendet für wichtige deutsche und englische Routen eigenständige Beschreibungen", () => {
    const routes = ["/explore", "/knowledge", "/world/botany", "/world/aquarium", "/world/terrarium", "/marketplace", "/support"];
    for (const locale of ["de", "en"] as const) {
      const descriptions = routes.map(route => getSeoMeta(route, locale).description);
      expect(new Set(descriptions).size).toBe(routes.length);
      descriptions.forEach(description => {
        expect(description.length).toBeGreaterThanOrEqual(50);
        expect(description.length).toBeLessThanOrEqual(160);
      });
    }
  });

  it("hält Canonical, robots und alle Sitemaps auf der Apex-Domain konsistent", () => {
    expect(indexHtml).toContain('<link rel="canonical" href="https://blackwaterleaf.com/"');
    expect(appShell).toContain('const SEO_ORIGIN = "https://blackwaterleaf.com"');
    expect(appShell).toContain('setMeta(\'meta[property="og:url"]\', "property", canonicalUrl)');
    expect(robotsTxt).toContain("Sitemap: https://blackwaterleaf.com/sitemap.xml");
    expect(sitemapFiles.length).toBeGreaterThan(1);
    for (const file of sitemapFiles) {
      const sitemap = readFileSync(resolve(projectRoot, "client/public", file), "utf8");
      expect(sitemap).toContain("https://blackwaterleaf.com");
      expect(sitemap).not.toContain("https://www.blackwaterleaf.com");
    }
  });

  it("lädt das Startseitenvideo erst nach einer Nutzeraktion und erlaubt mobile Zooms", () => {
    expect(homePage).toContain('preload="none"');
    expect(homePage).not.toContain("autoPlay");
    expect(homePage).toContain("!introVideoPlaying && !introVideoError");
    expect(indexHtml).not.toContain("maximum-scale=1");
  });
});
