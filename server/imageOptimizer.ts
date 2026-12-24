import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * On-demand image variants for project storage files (/manus-storage/...).
 *
 * Originals are never modified or deleted: a variant is rendered once from the
 * original, cached, and then served with a long-lived immutable cache header.
 * The variant is selected by URL parameters (`w` = pixel width, `f` = format),
 * so the same URL always returns the same bytes.
 */

export const OPTIMIZABLE_WIDTHS = [96, 192, 320, 480, 640, 960, 1280, 1600, 1920, 2048] as const;
export const OPTIMIZABLE_FORMATS = ["webp", "jpeg"] as const;
export type OptimizableFormat = (typeof OPTIMIZABLE_FORMATS)[number];

const OPTIMIZABLE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const WEBP_QUALITY = 72;
const JPEG_QUALITY = 78;

export type ImageVariantRequest = {
  key: string;
  width: number;
  format: OptimizableFormat;
};

function firstValue(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

/** Returns true only for storage keys of raster images that may be resized. */
export function isOptimizableImageKey(key: string): boolean {
  const segments = key.split("/");
  if (segments.some(segment => segment === "" || segment === "." || segment === "..")) return false;
  const extension = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return OPTIMIZABLE_EXTENSIONS.has(extension);
}

/** Parses `?w=480&f=webp`. Returns null when the request is not a variant request. */
export function parseImageVariantQuery(key: string, query: Record<string, unknown>): ImageVariantRequest | null {
  const rawWidth = firstValue(query.w);
  if (!rawWidth || !isOptimizableImageKey(key)) return null;
  if (!/^[1-9]\d{0,3}$/.test(rawWidth)) return null;
  const width = Number.parseInt(rawWidth, 10);
  if (!(OPTIMIZABLE_WIDTHS as readonly number[]).includes(width)) return null;
  const rawFormat = (firstValue(query.f) ?? "webp").toLowerCase();
  if (!(OPTIMIZABLE_FORMATS as readonly OptimizableFormat[]).includes(rawFormat as OptimizableFormat)) return null;
  return { key, width, format: rawFormat as OptimizableFormat };
}

/** Renders a resized, compressed variant from the original image bytes. */
export async function renderImageVariant(source: Buffer, variant: ImageVariantRequest): Promise<Buffer> {
  const pipeline = sharp(source, { failOn: "none", limitInputPixels: 100_000_000 })
    .rotate()
    .resize({ width: variant.width, withoutEnlargement: true, fit: "inside" });
  if (variant.format === "webp") {
    return pipeline.webp({ quality: WEBP_QUALITY, effort: 4 }).toBuffer();
  }
  return pipeline.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).flatten({ background: "#06130c" }).toBuffer();
}

export function variantContentType(format: OptimizableFormat): string {
  return format === "webp" ? "image/webp" : "image/jpeg";
}

function cacheFileName(variant: ImageVariantRequest): string {
  const hash = createHash("sha256").update(`${variant.key}|${variant.width}|${variant.format}`).digest("hex");
  return `${hash}.${variant.format}`;
}

// ---------------------------------------------------------------------------
// Memory cache (used for the remote storage backend and as first-level cache)
// ---------------------------------------------------------------------------
const MEMORY_CACHE_LIMIT_BYTES = 64 * 1024 * 1024;
const memoryCache = new Map<string, Buffer>();
let memoryCacheBytes = 0;

export function readMemoryVariant(variant: ImageVariantRequest): Buffer | null {
  const name = cacheFileName(variant);
  const hit = memoryCache.get(name);
  if (!hit) return null;
  memoryCache.delete(name);
  memoryCache.set(name, hit);
  return hit;
}

export function writeMemoryVariant(variant: ImageVariantRequest, data: Buffer): void {
  const name = cacheFileName(variant);
  if (memoryCache.has(name)) memoryCacheBytes -= memoryCache.get(name)!.length;
  memoryCache.set(name, data);
  memoryCacheBytes += data.length;
  while (memoryCacheBytes > MEMORY_CACHE_LIMIT_BYTES && memoryCache.size > 1) {
    const oldest = memoryCache.keys().next().value as string;
    memoryCacheBytes -= memoryCache.get(oldest)!.length;
    memoryCache.delete(oldest);
  }
}

export function resetMemoryImageCacheForTests(): void {
  memoryCache.clear();
  memoryCacheBytes = 0;
}

// ---------------------------------------------------------------------------
// Disk cache (local storage root only, kept outside the public key space)
// ---------------------------------------------------------------------------
export const VARIANT_CACHE_DIR = ".image-variants";

export async function readDiskVariant(localRoot: string, variant: ImageVariantRequest): Promise<Buffer | null> {
  try {
    return await readFile(path.join(path.resolve(localRoot), VARIANT_CACHE_DIR, cacheFileName(variant)));
  } catch {
    return null;
  }
}

export async function writeDiskVariant(localRoot: string, variant: ImageVariantRequest, data: Buffer): Promise<void> {
  try {
    const directory = path.join(path.resolve(localRoot), VARIANT_CACHE_DIR);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, cacheFileName(variant)), data);
  } catch (error) {
    console.error("[ImageOptimizer] disk cache write failed:", error);
  }
}

export function assertSourceSize(source: Buffer): Buffer {
  if (source.length > MAX_SOURCE_BYTES) throw new Error("image_source_too_large");
  return source;
}

/**
 * Resolves a variant: cache first, otherwise render from the original and cache it.
 */
export async function getOrRenderVariant(
  variant: ImageVariantRequest,
  loadSource: () => Promise<Buffer>,
  localRoot?: string,
): Promise<Buffer> {
  const memoryHit = readMemoryVariant(variant);
  if (memoryHit) return memoryHit;
  if (localRoot) {
    const diskHit = await readDiskVariant(localRoot, variant);
    if (diskHit) {
      writeMemoryVariant(variant, diskHit);
      return diskHit;
    }
  }
  const source = assertSourceSize(await loadSource());
  const rendered = await renderImageVariant(source, variant);
  writeMemoryVariant(variant, rendered);
  if (localRoot) await writeDiskVariant(localRoot, variant, rendered);
  return rendered;
}

/**
 * Removes every cached variant of an original key (all widths and formats)
 * from the disk and memory cache. Used when the original image is deleted,
 * so no resized copy of deleted content stays available.
 */
export async function deleteCachedVariants(localRoot: string | undefined, key: string): Promise<void> {
  const directory = localRoot ? path.join(path.resolve(localRoot), VARIANT_CACHE_DIR) : null;
  for (const width of OPTIMIZABLE_WIDTHS) {
    for (const format of OPTIMIZABLE_FORMATS) {
      const variant = { key, width, format };
      const name = cacheFileName(variant);
      memoryCache.delete(name);
      if (directory) await rm(path.join(directory, name), { force: true }).catch(() => undefined);
    }
  }
}
