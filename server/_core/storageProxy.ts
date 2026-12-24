import type { Express } from "express";
import { ENV } from "./env";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  VARIANT_CACHE_DIR,
  getOrRenderVariant,
  parseImageVariantQuery,
  variantContentType,
  type ImageVariantRequest,
} from "../imageOptimizer";

function resolveLocalFile(localRoot: string, key: string): string | null {
  const resolvedRoot = path.resolve(localRoot);
  const resolvedPath = path.resolve(resolvedRoot, key);
  if (resolvedPath === resolvedRoot || !resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) return null;
  return resolvedPath;
}

async function fetchRemoteStorageFile(key: string): Promise<Buffer> {
  if (!ENV.forgeApiUrl || !ENV.forgeApiKey) throw new Error("storage backend not configured");
  const forgeUrl = new URL("v1/storage/presign/get", ENV.forgeApiUrl.replace(/\/+$/, "") + "/");
  forgeUrl.searchParams.set("path", key);
  const presign = await fetch(forgeUrl, { headers: { Authorization: `Bearer ${ENV.forgeApiKey}` } });
  if (!presign.ok) throw new Error(`presign failed: ${presign.status}`);
  const { url } = (await presign.json()) as { url: string };
  if (!url) throw new Error("empty signed url");
  const file = await fetch(url);
  if (!file.ok) throw new Error(`storage download failed: ${file.status}`);
  return Buffer.from(await file.arrayBuffer());
}

/**
 * Serves a cached, resized WebP/JPEG variant for `?w=`&`?f=` requests.
 * Returns false when no variant was served so the caller keeps the original
 * behaviour (unchanged files are always available).
 */
async function tryServeImageVariant(
  req: { query: Record<string, unknown> },
  res: import("express").Response,
  key: string,
  localRoot: string,
): Promise<boolean> {
  const variant: ImageVariantRequest | null = parseImageVariantQuery(key, req.query);
  if (!variant) return false;
  try {
    const data = await getOrRenderVariant(
      variant,
      () => localRoot
        ? readFile(resolveLocalFile(localRoot, key)!).then(buffer => buffer)
        : fetchRemoteStorageFile(key),
      localRoot || undefined,
    );
    res.set("Content-Type", variantContentType(variant.format));
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("X-Content-Type-Options", "nosniff");
    res.send(data);
    return true;
  } catch (error) {
    console.error("[StorageProxy] image variant failed, serving original:", error);
    return false;
  }
}

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    // The variant cache lives inside the storage root but is never public.
    if (key.startsWith(`${VARIANT_CACHE_DIR}/`)) {
      res.status(404).send("Storage file unavailable");
      return;
    }

    const localRoot = process.env.BWL_STORAGE_ROOT?.trim() || "";
    if (localRoot) {
      const resolvedRoot = path.resolve(localRoot);
      const resolvedPath = resolveLocalFile(localRoot, key);
      if (!resolvedPath) {
        res.status(400).send("Invalid storage key");
        return;
      }
      if (await tryServeImageVariant(req, res, key, localRoot)) return;
      res.set("Cache-Control", "public, max-age=86400, immutable");
      res.sendFile(resolvedPath, err => {
        const statusCode = err ? (err as { statusCode?: number }).statusCode : undefined;
        if (err && !res.headersSent) res.status(statusCode === 404 ? 404 : 500).send("Storage file unavailable");
      });
      return;
    }

    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    if (await tryServeImageVariant(req, res, key, "")) return;

    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/",
      );
      forgeUrl.searchParams.set("path", key);

      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` },
      });

      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }

      const { url } = (await forgeResp.json()) as { url: string };
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }

      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
