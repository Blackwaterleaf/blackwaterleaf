import { describe, expect, it } from "vitest";
import { setStaticCacheHeaders } from "./_core/vite";

describe("IONOS-Web-Performance", () => {
  it("caches fingerprinted build assets immutably for one year", () => {
    const headers = new Map<string, string>();
    setStaticCacheHeaders({ setHeader: (name, value) => headers.set(name, String(value)) } as never, "/srv/app/public/assets/index-DxEWWZUQ.js");
    expect(headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  it("does not give mutable HTML an immutable cache lifetime", () => {
    const headers = new Map<string, string>();
    setStaticCacheHeaders({ setHeader: (name, value) => headers.set(name, String(value)) } as never, "/srv/app/public/index.html");
    expect(headers.get("Cache-Control")).toBe("no-cache");
  });

  it("enables gzip for public static text assets in the IONOS proxy without compressing JSON APIs", async () => {
    const { readFile } = await import("node:fs/promises");
    const { resolve } = await import("node:path");
    const config = await readFile(resolve(import.meta.dirname, "../deploy/ionos/nginx.conf"), "utf8");
    expect(config).toContain("gzip on;");
    expect(config).toContain("gzip_proxied any;");
    expect(config).toContain("application/javascript");
    expect(config).toContain("text/css");
    expect(config).not.toContain("application/json;");
  });

  it("keeps the Manus editor runtime out of self-hosted production HTML", async () => {
    const { readFile } = await import("node:fs/promises");
    const { resolve } = await import("node:path");
    const config = await readFile(resolve(import.meta.dirname, "../vite.config.ts"), "utf8");
    expect(config).toContain('...(process.env.NODE_ENV === "production" ? [] : [vitePluginManusRuntime()])');
  });
});
