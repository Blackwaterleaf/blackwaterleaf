import type { ImgHTMLAttributes } from "react";

/**
 * Renders project-storage images (/manus-storage/*.jpg|jpeg|png|webp) through
 * the on-demand variant route (`?w=…&f=webp`), so every page loads only a
 * right-sized WebP instead of the original upload. Any other URL (external
 * partner images, data URLs) is rendered unchanged.
 */

const STORAGE_IMAGE_PATTERN = /^\/manus-storage\/[^?#]+\.(?:jpe?g|png|webp)$/i;

export const MARKETPLACE_CARD_WIDTHS = [320, 480, 640] as const;
export const FEED_PHOTO_WIDTHS = [480, 960, 1280, 1600] as const;
export const DETAIL_IMAGE_WIDTHS = [480, 960, 1280, 1600] as const;
export const AVATAR_WIDTHS = [96, 192, 320] as const;
export const THUMBNAIL_WIDTHS = [96, 192, 320] as const;

export function isOptimizableImage(src: string | null | undefined): src is string {
  return Boolean(src && STORAGE_IMAGE_PATTERN.test(src));
}

export function imageVariantUrl(src: string, width: number): string {
  if (!isOptimizableImage(src)) return src;
  return `${src}?w=${width}&f=webp`;
}

export function imageVariantSrcSet(src: string, widths: readonly number[] = FEED_PHOTO_WIDTHS): string | undefined {
  if (!isOptimizableImage(src)) return undefined;
  return widths.map(width => `${imageVariantUrl(src, width)} ${width}w`).join(", ");
}

type SmartImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "sizes" | "loading" | "decoding" | "fetchPriority"> & {
  src: string | null | undefined;
  alt: string;
  widths?: readonly number[];
  sizes?: string;
  /** Above-the-fold images: load immediately with high fetch priority. */
  priority?: boolean;
};

export function SmartImage({ src, alt, widths = FEED_PHOTO_WIDTHS, sizes = "100vw", priority = false, ...rest }: SmartImageProps) {
  if (!src) return null;
  const srcSet = imageVariantSrcSet(src, widths);
  const fallbackWidth = srcSet ? widths[Math.min(2, widths.length - 1)] : null;
  return (
    <img
      {...rest}
      src={fallbackWidth ? imageVariantUrl(src, fallbackWidth) : src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "auto" : "async"}
      fetchPriority={priority ? "high" : undefined}
    />
  );
}
