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
