import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isKnownSpaRoute, KNOWN_SPA_PATTERNS } from "./_core/vite";
import { getActiveNavKey } from "../client/src/lib/activeNavKey";

const root = resolve(import.meta.dirname, "..");
const appSource = readFileSync(resolve(root, "client/src/App.tsx"), "utf8");
const shellSource = readFileSync(resolve(root, "client/src/components/IdentificationShell.tsx"), "utf8");
const platformSource = readFileSync(resolve(root, "server/routers/platform.ts"), "utf8");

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
});
