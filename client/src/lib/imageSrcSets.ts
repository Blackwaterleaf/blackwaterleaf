// Runde 1 V5: verkleinerte WebP-Varianten der Welt-/Referenzbilder (Originale bleiben im Medienordner)
export const IMAGE_SRCSETS: Record<string, Array<{ src: string; w: number }>> = {
  "/manus-storage/botany-rainforest_def7888b.jpg": [{ src: "/manus-storage/botany-rainforest-w640_def7888b.webp", w: 640 }, { src: "/manus-storage/botany-rainforest-w1280_def7888b.webp", w: 1280 }, { src: "/manus-storage/botany-rainforest-w1920_def7888b.webp", w: 1920 }],
  "/manus-storage/aquarium-planted_42d3639b.jpg": [{ src: "/manus-storage/aquarium-planted-w640_42d3639b.webp", w: 640 }, { src: "/manus-storage/aquarium-planted-w1280_42d3639b.webp", w: 1280 }, { src: "/manus-storage/aquarium-planted-w1920_42d3639b.webp", w: 1920 }],
  "/manus-storage/terrarium-moss_9eba1fa1.jpg": [{ src: "/manus-storage/terrarium-moss-w640_9eba1fa1.webp", w: 640 }, { src: "/manus-storage/terrarium-moss-w1280_9eba1fa1.webp", w: 1280 }, { src: "/manus-storage/terrarium-moss-w1920_9eba1fa1.webp", w: 1920 }],
  "/manus-storage/botany-reference_c192e480.jpg": [{ src: "/manus-storage/botany-reference-w640_c192e480.webp", w: 640 }, { src: "/manus-storage/botany-reference-w1280_c192e480.webp", w: 1280 }],
  "/manus-storage/aquarium-reference_2e42963b.jpg": [{ src: "/manus-storage/aquarium-reference-w640_2e42963b.webp", w: 640 }, { src: "/manus-storage/aquarium-reference-w1280_2e42963b.webp", w: 1280 }],
  "/manus-storage/terrarium-reference_c4e109d3.jpg": [{ src: "/manus-storage/terrarium-reference-w640_c4e109d3.webp", w: 640 }, { src: "/manus-storage/terrarium-reference-w1280_c4e109d3.webp", w: 1280 }],
  "/manus-storage/assistant-reference_4510581b.jpg": [{ src: "/manus-storage/assistant-reference-w640_4510581b.webp", w: 640 }, { src: "/manus-storage/assistant-reference-w1280_4510581b.webp", w: 1280 }],
};

export function srcSetFor(image: string): string | undefined {
  const set = IMAGE_SRCSETS[image];
  return set ? set.map(s => s.src + " " + s.w + "w").join(", ") : undefined;
}

// Mittlere Variante als src-Fallback
export function midImage(image: string): string {
  const set = IMAGE_SRCSETS[image];
  if (!set || set.length === 0) return image;
  return set[set.length >= 2 ? set.length - 2 : 0].src;
}
