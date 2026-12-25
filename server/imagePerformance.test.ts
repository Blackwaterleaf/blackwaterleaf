import express from "express";
import { mkdtemp, rm, writeFile, stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerStorageProxy } from "./_core/storageProxy";
import {
  OPTIMIZABLE_WIDTHS,
  getOrRenderVariant,
  isOptimizableImageKey,
  parseImageVariantQuery,
  renderImageVariant,
  resetMemoryImageCacheForTests,
} from "./imageOptimizer";
import { securityHeaders } from "./security";
import { imageVariantSrcSet, imageVariantUrl, isOptimizableImage } from "../client/src/components/SmartImage";

function listen(app: express.Express): Promise<{ server: Server; base: string }> {
  return new Promise(resolve => {
    const server = createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

describe("imageOptimizer: request parsing", () => {
  it("accepts only allow-listed widths, formats and raster keys", () => {
    expect(parseImageVariantQuery("partners/1/a.jpg", { w: "480", f: "webp" })).toEqual({ key: "partners/1/a.jpg", width: 480, format: "webp" });
    expect(parseImageVariantQuery("partners/1/a.png", { w: ["640"] })).toEqual({ key: "partners/1/a.png", width: 640, format: "webp" });
    expect(parseImageVariantQuery("a.jpg", { w: "9999" })).toBeNull();
    expect(parseImageVariantQuery("a.jpg", { w: "480", f: "png" })).toBeNull();
    expect(parseImageVariantQuery("a.jpg", { w: "0480" })).toBeNull();
    expect(parseImageVariantQuery("a.jpg", {})).toBeNull();
    expect(parseImageVariantQuery("icon.svg", { w: "480" })).toBeNull();
    expect(parseImageVariantQuery("../etc/passwd.jpg", { w: "480" })).toBeNull();
    expect(parseImageVariantQuery("a/b..c.jpg", { w: "480" })).not.toBeNull();
    expect(isOptimizableImageKey("a/b..c.jpg")).toBe(true);
    expect(OPTIMIZABLE_WIDTHS).toContain(320);
  });
});

describe("imageOptimizer: rendering", () => {
  it("renders a smaller WebP that never exceeds the requested width", async () => {
    const source = await sharp({ create: { width: 2400, height: 3200, channels: 3, background: { r: 30, g: 90, b: 60 } } })
      .jpeg({ quality: 95 }).toBuffer();
    const variant = await renderImageVariant(source, { key: "x.jpg", width: 640, format: "webp" });
    const meta = await sharp(variant).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(640);
    expect(meta.height).toBe(Math.round(640 * (3200 / 2400)));
    expect(variant.length).toBeLessThan(source.length);
  });

  it("does not enlarge small originals and flattens transparency for JPEG", async () => {
    const source = await sharp({ create: { width: 500, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.4 } } }).png().toBuffer();
    const webp = await renderImageVariant(source, { key: "x.png", width: 1600, format: "webp" });
    expect((await sharp(webp).metadata()).width).toBe(500);
    const jpeg = await renderImageVariant(source, { key: "x.png", width: 320, format: "jpeg" });
    const jpegMeta = await sharp(jpeg).metadata();
    expect(jpegMeta.format).toBe("jpeg");
    expect(jpegMeta.channels).toBe(3);
  });

  it("caches rendered variants by key, width and format", async () => {
    resetMemoryImageCacheForTests();
    let loads = 0;
    const source = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 1, g: 2, b: 3 } } }).jpeg().toBuffer();
    const variant = { key: "cache/test.jpg", width: 320, format: "webp" as const };
    await getOrRenderVariant(variant, async () => { loads += 1; return source; });
    await getOrRenderVariant(variant, async () => { loads += 1; return source; });
    expect(loads).toBe(1);
  });
});

describe("SmartImage helpers", () => {
  it("builds variant URLs and srcSets only for storage raster images", () => {
    expect(isOptimizableImage("/manus-storage/partners/1/a.jpg")).toBe(true);
    expect(isOptimizableImage("https://partner.example/a.jpg")).toBe(false);
    expect(imageVariantUrl("/manus-storage/a.webp", 320)).toBe("/manus-storage/a.webp?w=320&f=webp");
    expect(imageVariantUrl("https://cdn.example/a.jpg", 320)).toBe("https://cdn.example/a.jpg");
    expect(imageVariantSrcSet("/manus-storage/a.png", [320, 640])).toBe("/manus-storage/a.png?w=320&f=webp 320w, /manus-storage/a.png?w=640&f=webp 640w");
    expect(imageVariantSrcSet("https://cdn.example/a.jpg")).toBeUndefined();
  });
});

describe("HTTP: security headers and storage variants", () => {
  let root = "";
  let server: Server;
  let base = "";
  const previousRoot = process.env.BWL_STORAGE_ROOT;

  beforeAll(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "bwl-storage-"));
    await writeFile(path.join(root, "photo.jpg"), await sharp({ create: { width: 2000, height: 1500, channels: 3, background: { r: 40, g: 80, b: 40 } } }).jpeg().toBuffer());
    process.env.BWL_STORAGE_ROOT = root;
    const app = express();
    app.use(securityHeaders);
    app.get("/health", (_req, res) => { res.send("ok"); });
    registerStorageProxy(app);
    ({ server, base } = await listen(app));
  });

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
    if (previousRoot === undefined) delete process.env.BWL_STORAGE_ROOT;
    else process.env.BWL_STORAGE_ROOT = previousRoot;
    await rm(root, { recursive: true, force: true });
  });

  it("allows only the OpenStreetMap map frame in the CSP (K1)", async () => {
    // Note: express' own 404 handler (finalhandler) adds its own default-src 'none' CSP,
    // so the app's header is asserted on a regular app route.
    const res = await fetch(`${base}/health`);
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-src 'self' https://www.openstreetmap.org");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    const notFound = await fetch(`${base}/nope`);
    expect(notFound.status).toBe(404);
  });

  it("serves resized WebP variants with a long cache and caches them on disk", async () => {
    const res = await fetch(`${base}/manus-storage/photo.jpg?w=320&f=webp`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toContain("immutable");
    const body = Buffer.from(await res.arrayBuffer());
    expect((await sharp(body).metadata()).width).toBe(320);
    expect((await stat(path.join(root, ".image-variants"))).isDirectory()).toBe(true);
  });

  it("falls back to the unchanged original for unknown widths and serves originals with immutable cache", async () => {
    const res = await fetch(`${base}/manus-storage/photo.jpg?w=9999&f=webp`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("never exposes the variant cache folder or files outside the storage root", async () => {
    const hidden = await fetch(`${base}/manus-storage/.image-variants/anything.webp`);
    expect(hidden.status).toBe(404);
    const traversal = await fetch(`${base}/manus-storage/..%2F..%2Fetc%2Fpasswd.jpg?w=320`);
    expect([400, 404]).toContain(traversal.status);
  });
});

describe("M4: start page and catalogue sources", async () => {
  const { readFile } = await import("node:fs/promises");
  it("preserves the bounded legacy preview endpoint but never loads its data on Home", async () => {
    const source = await readFile("server/routers/partners.ts", "utf8");
    expect(source).toContain("HOME_PREVIEW_PRODUCT_LIMIT = 6");
    expect(source).toContain("publicProducts.slice(0, HOME_PREVIEW_PRODUCT_LIMIT)");
    expect(source).toContain("productCount: publicProducts.length");
    const home = await readFile("client/src/pages/Home.tsx", "utf8");
    expect(home).not.toContain("partners.homepage");
    expect(home).not.toContain("card.products");
  });

  it("catalogue and feed render storage images through SmartImage with page size", async () => {
    const marketplace = await readFile("client/src/pages/Marketplace.tsx", "utf8");
    expect(marketplace).toContain("MARKETPLACE_PAGE_SIZE = 12");
    expect(marketplace).toContain("products.map");
    expect(marketplace).toContain("partners.marketplacePage.useQuery");
    expect(marketplace).toContain("<Pagination");
    expect(marketplace).not.toContain("setVisibleCount");
    expect(marketplace).not.toContain("<img src={product.imageUrl}");
    const community = await readFile("client/src/pages/Community.tsx", "utf8");
    expect(community).toContain('className="post-media"');
    expect(community).toContain("<Pagination");
    expect(community).not.toContain("post.media.map");
  });
});
