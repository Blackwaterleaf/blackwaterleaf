export type NavKey = "explore" | "map" | "capture" | "ai" | "database" | "feed" | "profile";

/**
 * Liefert hoechstens einen aktiven Menuepunkt. Startseite, Entdecken und
 * Welten gehoeren zu Entdecken; Seiten ohne Menuepunkt (z. B. Marktplatz)
 * markieren keinen Punkt.
 */
export function getActiveNavKey(location: string): NavKey | null {
  if (location === "/" || location === "/explore" || location.startsWith("/explore/") || location.startsWith("/world/")) return "explore";
  if (location === "/map" || location.startsWith("/map/")) return "map";
  if (location.startsWith("/flow/")) return "capture";
  if (location.startsWith("/assistant")) return "ai";
  if (location === "/knowledge" || location.startsWith("/knowledge/")) return "database";
  if (location.startsWith("/community")) return "feed";
  if (location.startsWith("/profile")) return "profile";
  return null;
}

/**
 * Passender Untertitel neben dem Logo in der gemeinsamen Kopfzeile,
 * damit nicht jede Seite faelschlich als KI-Assistent beschriftet wird.
 */
export function getHeaderSubtitle(location: string): string {
  if (location.startsWith("/assistant")) return "KI-Assistent / Artenbestimmung";
  if (location === "/map" || location.startsWith("/map/")) return "Naturorte & Karte";
  if (location.startsWith("/flow/")) return "Beobachtung erfassen";
  if (location === "/knowledge" || location.startsWith("/knowledge/")) return "Naturwissen & Quellen";
  if (location.startsWith("/community")) return "Feed";
  if (location.startsWith("/profile/settings")) return "Einstellungen";
  if (location.startsWith("/profile")) return "Profil";
  if (location.startsWith("/marketplace")) return "Partnerangebote";
  if (location.startsWith("/world/botany")) return "Botanik · Pflanzen & Pflege";
  if (location.startsWith("/world/aquarium")) return "Aquaristik · Fische & Becken";
  if (location.startsWith("/world/terrarium")) return "Terraristik · Lebensräume";
  if (location.startsWith("/impressum") || location.startsWith("/datenschutz")) return "Rechtliches & Transparenz";
  return "Botanik · Aquaristik · Terraristik";
}
