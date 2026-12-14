export const HOME_SEO_TITLES = {
  de: "BlackWaterLeaf – Botanik, Aquaristik & Terraristik",
  en: "BlackWaterLeaf – Botany, Aquarium & Terrarium",
} as const;

export const HOME_SEO_DESCRIPTIONS = {
  de: "BlackWaterLeaf verbindet Botanik, Aquaristik und Terraristik mit Artenwissen, Naturbeobachtung und einer Community für Pflanzen- und Tierfreunde.",
  en: "BlackWaterLeaf connects botany, aquatics and terrariums with species knowledge, nature observation and a community for plant and animal lovers.",
} as const;

export const HOME_SEO_KEYWORDS = [
  "Botanik",
  "Aquaristik",
  "Terraristik",
  "Tierwelt",
  "Naturbeobachtung",
] as const;

export const HOME_WORLD_IMAGE_ALTS = {
  de: {
    botany: "Regenwaldpflanzen und Wasserfall für die Botanik-Welt",
    aquarium: "Bepflanztes Süßwasseraquarium für die Aquaristik-Welt",
    terrarium: "Moosbedecktes Terrarium für die Terraristik-Welt",
    assistant: "Regenwaldmotiv für den BlackWaterLeaf KI-Assistenten",
  },
  en: {
    botany: "Rainforest plants and waterfall for the botany world",
    aquarium: "Planted freshwater aquarium for the aquatics world",
    terrarium: "Moss-covered terrarium for the terrarium world",
    assistant: "Rainforest image for the BlackWaterLeaf AI assistant",
  },
} as const;

const PAGE_LABELS = {
  "/explore": { de: "Natur entdecken", en: "Explore nature" },
  "/knowledge": { de: "Naturwissen", en: "Nature knowledge" },
  "/marketplace": { de: "Marktplatz", en: "Marketplace" },
  "/community": { de: "Community", en: "Community" },
} as const;

export function getSeoMeta(pathname: string, locale: "de" | "en") {
  const path = pathname === "/wissen" ? "/knowledge" : pathname;
  const title = path === "/"
    ? HOME_SEO_TITLES[locale]
    : `BlackWaterLeaf – ${PAGE_LABELS[path as keyof typeof PAGE_LABELS]?.[locale] ?? (locale === "de" ? "Naturplattform" : "Nature platform")}`;
  return {
    title,
    description: HOME_SEO_DESCRIPTIONS[locale],
    keywords: HOME_SEO_KEYWORDS.join(", "),
  };
}
