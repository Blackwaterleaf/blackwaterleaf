import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isKnownSpaRoute, KNOWN_SPA_PATTERNS } from "./_core/vite";
import { getActiveNavKey, getHeaderSubtitle } from "../client/src/lib/activeNavKey";

const root = resolve(import.meta.dirname, "..");
const appSource = readFileSync(resolve(root, "client/src/App.tsx"), "utf8");
const shellSource = readFileSync(resolve(root, "client/src/components/IdentificationShell.tsx"), "utf8");
const platformSource = readFileSync(resolve(root, "server/routers/platform.ts"), "utf8");
const idCssSource = readFileSync(resolve(root, "client/src/styles/identification.css"), "utf8");
const worldCardSource = readFileSync(resolve(root, "client/src/components/WorldCard.tsx"), "utf8");
const statePanelSource = readFileSync(resolve(root, "client/src/components/StatePanel.tsx"), "utf8");
const homeSource = readFileSync(resolve(root, "client/src/pages/Home.tsx"), "utf8");

function staticRoutes(): string[] {
  const matches = [...appSource.matchAll(/path=\{"([^"]+)"\}/g)].map(m => m[1]);
  return [...new Set(matches)].filter(route => !route.endsWith("/:"));
}

describe("production navigation and routes", () => {
  it("serves every route declared in App.tsx as a known SPA route", () => {
    const routes = staticRoutes();
    expect(routes).toContain("/map");
    for (const route of routes) {
      const sample = route.replace(":section", "seite").replace(":scientificName", "betta").replace(":id", "1").replace(":flow", "foto").replace(":realm", "botany");
      expect(isKnownSpaRoute(sample), `${route} -> ${sample}`).toBe(true);
    }
  });

  it("still rejects unknown paths", () => {
    expect(isKnownSpaRoute("/gibtesnicht")).toBe(false);
    expect(KNOWN_SPA_PATTERNS.some(p => p.source === "^\\/map\\/?$")).toBe(true);
  });

  it("marks exactly one menu point per main page and none on pages without menu entry", () => {
    const active = getActiveNavKey;
    const expectations: Record<string, string | null> = {
      "/": "explore",
      "/explore": "explore",
      "/world/botany": "explore",
      "/map": "map",
      "/flow/foto": "capture",
      "/assistant": "ai",
      "/assistant/identify": "ai",
      "/knowledge": "database",
      "/knowledge/species/betta": "database",
      "/community": "feed",
      "/profile": "profile",
      "/profile/settings": "profile",
      "/marketplace": null,
      "/admin": null,
    };
    const menuHrefs = [...shellSource.matchAll(/<Link\s+href="([^"]+)"/g)].map(m => m[1]);
    const menuTarget: Record<string, string> = { explore: "/explore", map: "/map", capture: "/flow/foto", ai: "/assistant", database: "/knowledge", feed: "/community", profile: "/profile" };
    for (const [path, expected] of Object.entries(expectations)) {
      expect(active(path), path).toBe(expected);
      if (expected) expect(menuHrefs).toContain(menuTarget[expected]);
    }
  });

  it("detects local media storage instead of reporting not_connected", () => {
    expect(platformSource).toContain('process.env.BWL_STORAGE_ROOT?.trim()');
  });

  it("keeps readable dark text on bright green primary actions inside the identification shell", () => {
    expect(idCssSource).toContain(".identification-shell .primary-action");
    expect(idCssSource).toContain("color: #08200f;");
  });

  it("shows a page-appropriate header subtitle instead of hardcoding AI everywhere", () => {
    expect(getHeaderSubtitle("/assistant")).toBe("KI-Assistent / Artenbestimmung");
    expect(getHeaderSubtitle("/")).toBe("Botanik · Aquaristik · Terraristik");
    expect(getHeaderSubtitle("/map")).toBe("Naturorte & Karte");
    expect(getHeaderSubtitle("/knowledge")).toBe("Naturwissen & Quellen");
    expect(getHeaderSubtitle("/community")).toBe("Feed");
    expect(getHeaderSubtitle("/profile")).toBe("Profil");
    expect(getHeaderSubtitle("/profile/settings")).toBe("Einstellungen");
    expect(getHeaderSubtitle("/marketplace")).toBe("Partnerangebote");
    expect(shellSource).toContain("getHeaderSubtitle(location)");
  });

  it("removes bracketed numbers and bracketed status codes from cards and state panels", () => {
    expect(worldCardSource).not.toContain("[{number}]");
    expect(statePanelSource).not.toContain("[{code}]");
  });

  it("keeps partner products exclusively on the marketplace instead of the start page", () => {
    expect(homeSource).not.toContain("partners.homepage");
    expect(homeSource).not.toContain("partner-product-teaser");
    const marketplace = readFileSync(resolve(root, "client/src/pages/Marketplace.tsx"), "utf8");
    expect(marketplace).toContain("partners.marketplacePage.useQuery");
    expect(marketplace).toContain("marketplace-card");
  });
});
