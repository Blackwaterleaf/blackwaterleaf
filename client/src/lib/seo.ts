import type { AppLocale } from "@/i18n";

export const SEO_LOCALES: readonly AppLocale[] = ["de", "en"];

export const HOME_SEO_TITLES: Record<AppLocale, string> = {
  de: "BlackWaterLeaf – Botanik, Aquaristik & Terraristik",
  en: "BlackWaterLeaf – Botany, Aquarium & Terrarium",
};

export const HOME_SEO_DESCRIPTIONS: Record<AppLocale, string> = {
  de: "BlackWaterLeaf verbindet Botanik, Aquaristik und Terraristik mit Artenwissen, Naturbeobachtung und einer Community für Pflanzen- und Tierfreunde.",
  en: "BlackWaterLeaf connects botany, aquatics and terrariums with species knowledge, nature observation and a community for plant and animal lovers.",
};

export const HOME_SEO_KEYWORDS = ["Botanik", "Aquaristik", "Terraristik", "Pflanzenpflege", "Naturbeobachtung"] as const;

export const HOME_WORLD_IMAGE_ALTS: Record<AppLocale, { botany: string; aquarium: string; terrarium: string; assistant: string }> = {
  de: { botany: "Regenwaldpflanzen und Wasserfall für die Botanik-Welt", aquarium: "Bepflanztes Süßwasseraquarium für die Aquaristik-Welt", terrarium: "Moosbedecktes Terrarium für die Terraristik-Welt", assistant: "Regenwaldmotiv für den BlackWaterLeaf KI-Assistenten" },
  en: { botany: "Rainforest plants and waterfall for the botany world", aquarium: "Planted freshwater aquarium for the aquatics world", terrarium: "Moss-covered terrarium for the terrarium world", assistant: "Rainforest image for the BlackWaterLeaf AI assistant" },
};

const PAGE_COPY: Record<string, Record<AppLocale, { title: string; description: string }>> = {
  "/explore": { de: { title: "Natur entdecken", description: "Entdecke Pflanzen, Tiere und Lebensräume anhand echter Naturbeobachtungen, Orte und quellenbasierten Wissens." }, en: { title: "Explore nature", description: "Explore plants, animals and habitats through real nature observations, places and source-backed knowledge." } },
  "/knowledge": { de: { title: "Naturwissen", description: "Finde quellengebundenes Wissen zu Botanik, Aquaristik, Terraristik und vielen heimischen sowie tropischen Arten." }, en: { title: "Nature knowledge", description: "Find source-backed knowledge about botany, aquatics, terrariums and native or tropical species." } },
  "/world/botany": { de: { title: "Botanik", description: "Entdecke Wasserpflanzen, botanisches Artenwissen und geprüfte Pflegehinweise für gesunde Lebensräume." }, en: { title: "Botany", description: "Explore aquatic plants, botanical species information and reviewed care guidance for healthy habitats." } },
  "/world/aquarium": { de: { title: "Aquaristik", description: "Finde Artenwissen, Pflegehinweise und Naturbeobachtungen rund um verantwortungsvoll gepflegte Süßwasseraquarien." }, en: { title: "Aquatics", description: "Find species information, care guidance and nature observations for responsibly maintained freshwater aquariums." } },
  "/world/terrarium": { de: { title: "Terraristik", description: "Entdecke Terrarien, Artenwissen und Pflegehinweise für naturnahe und verantwortungsvoll geplante Lebensräume." }, en: { title: "Terrariums", description: "Explore terrariums, species information and care guidance for nature-inspired, responsibly planned habitats." } },
  "/marketplace": { de: { title: "Marktplatz", description: "Entdecke Natur- und Aquaristikprodukte mit transparent gekennzeichneten Partnerangeboten und nachvollziehbaren Informationen." }, en: { title: "Marketplace", description: "Discover nature and aquatics products alongside clearly disclosed partner offers and transparent information." } },
  "/support": { de: { title: "Naturprojekt unterstützen", description: "Unterstütze BlackWaterLeaf und hilf, quellenbasiertes Naturwissen und geschützte Beobachtungen dauerhaft zu fördern." }, en: { title: "Support the nature project", description: "Support BlackWaterLeaf and help grow source-backed nature knowledge and privacy-protected observations." } },
};

export function getSeoMeta(pathname: string, locale: AppLocale) {
  const path = pathname === "/wissen" ? "/knowledge" : pathname;
  if (path === "/") return { title: HOME_SEO_TITLES[locale], description: HOME_SEO_DESCRIPTIONS[locale], keywords: HOME_SEO_KEYWORDS.join(", ") };
  const copy = PAGE_COPY[path]?.[locale] ?? { title: locale === "de" ? "Naturplattform" : "Nature platform", description: HOME_SEO_DESCRIPTIONS[locale] };
  return { title: `BlackWaterLeaf – ${copy.title}`, description: copy.description, keywords: HOME_SEO_KEYWORDS.join(", ") };
}
