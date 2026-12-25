import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";

export type AppLocale = "de" | "en";
export type UnitSystem = "metric" | "imperial";

export const APP_LOCALES = [
  { value: "de", nativeLabel: "Deutsch" },
  { value: "en", nativeLabel: "English" },
] as const satisfies readonly { value: AppLocale; nativeLabel: string }[];

const de = {
  "tabs.home": "Home",
  "tabs.explore": "Entdecken",
  "tabs.knowledge": "Wissen",
  "tabs.marketplace": "Marktplatz",
  "tabs.community": "Community",
  "tabs.assistant": "KI",
  "tabs.profile": "Profil",
  "common.offline": "Offline",
  "common.notConnected": "Nicht verbunden",
  "common.loading": "Verbindung wird geprüft",
  "common.error": "Verbindungsfehler",
  "common.empty": "Keine echten Daten vorhanden",
  "common.open": "Öffnen",
  "common.signIn": "Sicher anmelden",
  "common.retry": "Erneut prüfen",
  "common.language": "Sprache",
  "common.units": "Einheiten",
  "common.metric": "Metrisch",
  "common.imperial": "Imperial",
  "home.sensors.title": "MESSWERTE",
  "home.sensors.water": "WASSER",
  "home.sensors.air": "LUFT",
  "home.sensors.ph": "pH-WERT",
  "home.sensors.deviceTime": "GERÄTEZEIT",
  "home.sensors.note": "SENSOREN NICHT VERBUNDEN · LICHTSTIMMUNG FOLGT DEINER GERÄTEZEIT",
  "home.atmosphere.morning": "MORGENLICHT",
  "home.atmosphere.day": "TAGESLICHT",
  "home.atmosphere.evening": "ABENDLICHT",
  "home.atmosphere.night": "NACHTMODUS",
  "home.hero.eyebrow": "Wissen für Schwarzwasser, Pflanzen & Terrarien",
  "home.hero.title": "Wissen, das wächst.",
  "home.hero.body": "Arten bestimmen, Aquarien und Terrarien verstehen, Pflanzen richtig pflegen. Mit Quellen, eigenen Beobachtungen und einer Community für lebendige Welten.",
  "home.hero.action": "Wissen entdecken",
  "home.hero.signup": "Kostenlos mitmachen",
  "home.feed.eyebrow": "BlackWaterLeaf Momente",
  "home.feed.title": "Natur, die weiterfließt.",
  "home.feed.pending": "Verbindung ausstehend",
  "home.feed.emptyTitle": "Echte Momente erscheinen hier nach der Kontoverknüpfung.",
  "home.feed.emptyBody": "Bis dahin zeigt BlackWaterLeaf bewusst keine erfundenen Beiträge, Personen oder Interaktionen.",
  "home.worlds.title": "Deine Bereiche",
  "home.worlds.meta": "In Bewegung",
  "home.truth.eyebrow": "Ehrliche Verbindung",
  "home.truth.title": "Deine Welt wächst mit echten Daten.",
  "home.truth.body": "Konto, Sensoren und Community werden erst nach einer echten Freigabe verbunden. Bis dahin bleiben Status und Inhalte transparent.",
  "welcome.eyebrow": "Ein Herzensprojekt von uns",
  "welcome.title": "Schön, dass du ein Stück mit uns gehst",
  "welcome.greeting": "Hallo und herzlich willkommen bei BlackWaterLeaf.",
  "welcome.intro": "BlackWaterLeaf ist für uns mehr als eine Website. Es ist ein Herzensprojekt, das wir als Paar mit viel Zeit, Liebe und persönlicher Verantwortung aufbauen.",
  "welcome.project": "Ich bin Tim Höfges, Entwickler und Gründer. An meiner Seite ist Elisa, die mich begleitet, unterstützt und diesem Projekt ebenso viel Herz gibt. Entstanden ist BlackWaterLeaf aus unserer gemeinsamen Begeisterung für Botanik, Aquaristik und Terraristik – und aus dem Wunsch, diese Begeisterung mit anderen Menschen zu teilen.",
  "welcome.closing": "Wir entwickeln diesen Ort Schritt für Schritt und mit dem Anspruch, ehrlich, nachvollziehbar und nahbar zu bleiben. Vielleicht ist noch nicht alles fertig. Aber hinter BlackWaterLeaf stehen wir – mit unserer Zeit, unserer Geschichte und unserer echten Freude an lebendigen Welten. Schön, dass du hier bist.",
  "welcome.action": "Jetzt mitmachen",
  "welcome.story": "Unsere Geschichte",
  "home.founder.eyebrow": "Wer hinter BlackWaterLeaf steht",
  "home.community.eyebrow": "Aus der Community",
  "home.community.title": "Echte Themen, echte Menschen.",
  "home.community.link": "Zur Community",
  "world.botany.title": "Botanik",
  "world.botany.subtitle": "Pflegen & entdecken",
  "world.aquarium.title": "Aquaristik",
  "world.aquarium.subtitle": "Schwarzwasser erleben",
  "world.terrarium.title": "Terraristik",
  "world.terrarium.subtitle": "Regenwald bewahren",
  "world.assistant.title": "KI-Assistent",
  "world.assistant.subtitle": "Artenbestimmung & KI-Chat",
  "world.assistant.unavailable": "Vorübergehend nicht verfügbar",
  "leaf.open": "BLATTKERN ÖFFNEN",
  "leaf.close": "BLATTKERN SCHLIESSEN",
  "leaf.photo": "Foto",
  "leaf.observe": "Beobachtung",
  "leaf.post": "Beitrag",
  "leaf.plant": "Pflanze",
  "leaf.aquarium": "Aquarium",
  "leaf.ask": "KI fragen",
  "explore.eyebrow": "Deine Welten",
  "explore.title": "Entdecke das Leben.",
  "explore.body": "Vier intensive Naturbereiche, eine gemeinsame BlackWaterLeaf-Atmosphäre.",
  "community.eyebrow": "Gemeinsam wachsen",
  "community.title": "Community in Bewegung.",
  "community.emptyTitle": "Noch keine freigegebenen Naturmomente.",
  "community.emptyBody": "Der Feed zeigt ausschließlich echte öffentliche Beiträge aktiver Konten. Es werden keine Personen, Likes oder Kommentare erfunden.",
  "assistant.eyebrow": "BlackWaterLeaf KI",
  "assistant.title": "Echte KI-Hilfe. Keine Scheinantwort.",
  "assistant.body": "Anbieter, Modell, Kosten und Datenschutz sind noch nicht freigegeben. Deshalb erzeugt dieser Bereich keine Antwort.",
  "assistant.rule": "Keine Freigabe · Kein Datenabruf · Keine KI-Antwort",
  "profile.eyebrow": "Dein Konto",
  "profile.title": "Dein Bereich bleibt geschützt.",
  "profile.signedOut": "Melde dich sicher an, um Profil, private Beobachtungen und Freigaben serverseitig zu verwalten.",
  "profile.role": "Rolle",
  "profile.status": "Status",
  "profile.privacy": "Profilsichtbarkeit",
  "profile.logout": "Abmelden",
  "realm.eyebrow": "Dein Bereich",
  "realm.title": "Echte Funktionen, klarer Status.",
  "realm.empty": "Noch keine privaten Beobachtungen in diesem Bereich.",
  "realm.signedOut": "Melde dich an, um deine privaten Beobachtungen sicher zu laden.",
  "knowledge.eyebrow": "Wissen & Evidenz",
  "knowledge.title": "Wissen braucht Quellen.",
  "knowledge.empty": "Noch keine veröffentlichten, quellenbelegten Wissenseinträge verfügbar.",
  "system.code": "Systemstatus",
} as const;

type TranslationKey = keyof typeof de;

const en: Record<TranslationKey, string> = {
  "tabs.home": "Home",
  "tabs.explore": "Explore",
  "tabs.knowledge": "Knowledge",
  "tabs.marketplace": "Marketplace",
  "tabs.community": "Community",
  "tabs.assistant": "AI",
  "tabs.profile": "Profile",
  "common.offline": "Offline",
  "common.notConnected": "Not connected",
  "common.loading": "Checking connection",
  "common.error": "Connection error",
  "common.empty": "No real data available",
  "common.open": "Open",
  "common.signIn": "Sign in securely",
  "common.retry": "Check again",
  "common.language": "Language",
  "common.units": "Units",
  "common.metric": "Metric",
  "common.imperial": "Imperial",
  "home.sensors.title": "MEASUREMENTS",
  "home.sensors.water": "WATER",
  "home.sensors.air": "AIR",
  "home.sensors.ph": "pH VALUE",
  "home.sensors.deviceTime": "DEVICE TIME",
  "home.sensors.note": "SENSORS NOT CONNECTED · LIGHTING FOLLOWS YOUR DEVICE TIME",
  "home.atmosphere.morning": "MORNING LIGHT",
  "home.atmosphere.day": "DAYLIGHT",
  "home.atmosphere.evening": "EVENING LIGHT",
  "home.atmosphere.night": "NIGHT MODE",
  "home.hero.eyebrow": "Knowledge for blackwater, plants & terrariums",
  "home.hero.title": "Knowledge that grows.",
  "home.hero.body": "Identify species, understand aquariums and terrariums and care for plants properly – with sources, your own observations and a community for living worlds.",
  "home.hero.action": "Explore knowledge",
  "home.hero.signup": "Join for free",
  "home.feed.eyebrow": "BlackWaterLeaf moments",
  "home.feed.title": "Nature that keeps flowing.",
  "home.feed.pending": "Connection pending",
  "home.feed.emptyTitle": "Real moments appear here after your account is connected.",
  "home.feed.emptyBody": "Until then, BlackWaterLeaf deliberately shows no invented posts, people or interactions.",
  "home.worlds.title": "Your areas",
  "home.worlds.meta": "In motion",
  "home.truth.eyebrow": "Honest connection",
  "home.truth.title": "Your world grows with real data.",
  "home.truth.body": "Account, sensors and community connect only after a real authorization. Until then, status and content remain transparent.",
  "welcome.eyebrow": "A heartfelt project by us",
  "welcome.title": "We are glad you are here",
  "welcome.greeting": "Hello and a warm welcome to BlackWaterLeaf.",
  "welcome.intro": "BlackWaterLeaf is more than a website to us. It is a heartfelt project we are building as a couple with time, care and personal responsibility.",
  "welcome.project": "I am Tim Höfges, developer and founder. Beside me is Elisa, who accompanies and supports me and gives this project just as much heart. BlackWaterLeaf grew from our shared passion for botany, aquatics and terrariums – and from the wish to share that passion with other people.",
  "welcome.closing": "We are building this place step by step, with the aim of staying honest, understandable and personal. It may not all be finished yet. But we are truly behind BlackWaterLeaf – with our time, our story and our genuine joy in living worlds. We are glad you are here.",
  "welcome.action": "Join the community",
  "welcome.story": "Our story",
  "home.founder.eyebrow": "Who is behind BlackWaterLeaf",
  "home.community.eyebrow": "From the community",
  "home.community.title": "Real topics, real people.",
  "home.community.link": "To the community",
  "world.botany.title": "Botany",
  "world.botany.subtitle": "Care & discover",
  "world.aquarium.title": "Aquatics",
  "world.aquarium.subtitle": "Experience blackwater",
  "world.terrarium.title": "Terrariums",
  "world.terrarium.subtitle": "Protect the rainforest",
  "world.assistant.title": "AI Assistant",
  "world.assistant.subtitle": "Identification & AI chat",
  "world.assistant.unavailable": "Temporarily unavailable",
  "leaf.open": "OPEN LEAF CORE",
  "leaf.close": "CLOSE LEAF CORE",
  "leaf.photo": "Photo",
  "leaf.observe": "Observation",
  "leaf.post": "Post",
  "leaf.plant": "Plant",
  "leaf.aquarium": "Aquarium",
  "leaf.ask": "Ask AI",
  "explore.eyebrow": "Your worlds",
  "explore.title": "Discover life.",
  "explore.body": "Four intense natural worlds, one shared BlackWaterLeaf atmosphere.",
  "community.eyebrow": "Grow together",
  "community.title": "Community in motion.",
  "community.emptyTitle": "No approved nature moments yet.",
  "community.emptyBody": "The feed only shows real public posts from active accounts. No people, likes or comments are invented.",
  "assistant.eyebrow": "BlackWaterLeaf AI",
  "assistant.title": "Real AI help. No pretend answers.",
  "assistant.body": "Provider, model, costs and data protection have not been approved. This area therefore generates no response.",
  "assistant.rule": "No approval · No data access · No AI response",
  "profile.eyebrow": "Your account",
  "profile.title": "Your space stays protected.",
  "profile.signedOut": "Sign in securely to manage your profile, private observations and permissions on the server.",
  "profile.role": "Role",
  "profile.status": "Status",
  "profile.privacy": "Profile visibility",
  "profile.logout": "Sign out",
  "realm.eyebrow": "Your area",
  "realm.title": "Real features, clear status.",
  "realm.empty": "No private observations in this area yet.",
  "realm.signedOut": "Sign in to load your private observations securely.",
  "knowledge.eyebrow": "Knowledge & evidence",
  "knowledge.title": "Knowledge needs sources.",
  "knowledge.empty": "No published, source-backed knowledge entries are available yet.",
  "system.code": "System status",
};

export function resolveLocale(stored: string | null, _browserLanguage: string): AppLocale {
  if (stored === "de" || stored === "en") return stored;
  return "de";
}

export function resolveAccountLocale(current: AppLocale, accountLocale: AppLocale | null | undefined): AppLocale {
  return accountLocale ?? current;
}

export function resolveUnitSystem(stored: string | null): UnitSystem {
  return stored === "imperial" ? "imperial" : "metric";
}

export function translate(locale: AppLocale, key: TranslationKey): string {
  return locale === "de" ? de[key] : en[key];
}

type HabitatKindI18n = "aquarium" | "plant" | "terrarium";
type HabitatFieldCopy = { label: string; hint?: string };
export type HabitatCopy = {
  sectionTitle: string;
  sectionMeta: string;
  intro: string;
  loading: string;
  empty: string;
  noValues: string;
  addHabitat: string;
  privateSetup: string;
  privateEdit: string;
  createTitle: string;
  editSuffix: string;
  cancel: string;
  save: string;
  update: string;
  saving: string;
  saved: string;
  updated: string;
  saveFailed: string;
  count: (value: number) => string;
  relativeHumidity: string;
  kinds: Record<HabitatKindI18n, { label: string; plural: string }>;
  fields: Record<HabitatKindI18n, Record<string, HabitatFieldCopy>>;
};

const habitatDe: HabitatCopy = {
  sectionTitle: "Meine Anlagen & Werte",
  sectionMeta: "Privat · Aquarien, Pflanzen & Terrarien",
  intro: "Lege deine Anlagen strukturiert an. Diese Angaben bleiben nur in deinem Konto und erscheinen nicht in deinem öffentlichen Profil oder der Community.",
  loading: "Anlagen werden geladen …",
  empty: "Noch keine Anlage angelegt. Wähle oben einen Bereich aus.",
  noValues: "Noch keine Werte hinterlegt",
  addHabitat: "Anlage hinzufügen",
  privateSetup: "PRIVATE EINRICHTUNG",
  privateEdit: "PRIVATE BEARBEITUNG",
  createTitle: "anlegen",
  editSuffix: "bearbeiten",
  cancel: "Abbrechen",
  save: "ANLAGE PRIVAT SPEICHERN",
  update: "ANLAGE AKTUALISIEREN",
  saving: "SPEICHERE …",
  saved: "Anlage privat gespeichert.",
  updated: "Anlage aktualisiert.",
  saveFailed: "Anlage konnte nicht gespeichert werden.",
  count: value => `${value} angelegt`,
  relativeHumidity: "% LF",
  kinds: {
    aquarium: { label: "Aquarium", plural: "Aquarien" },
    plant: { label: "Pflanze", plural: "Pflanzen" },
    terrarium: { label: "Terrarium", plural: "Terrarien" },
  },
  fields: {
    aquarium: {
      name: { label: "Name des Aquariums" }, volumeLiters: { label: "Volumen", hint: "Liter" }, dimensions: { label: "Maße", hint: "L × B × H in cm" },
      temperatureC: { label: "Temperatur", hint: "°C" }, ph: { label: "pH" }, gh: { label: "GH", hint: "°dGH" }, kh: { label: "KH", hint: "°dKH" },
      nitriteMgL: { label: "Nitrit", hint: "mg/l" }, nitrateMgL: { label: "Nitrat", hint: "mg/l" }, conductivityUs: { label: "Leitwert", hint: "µS/cm" },
      occupants: { label: "Besatz", hint: "Tiere, Anzahl, Varianten" }, plants: { label: "Pflanzen", hint: "Arten oder Gruppen" }, equipment: { label: "Technik", hint: "Filter, Licht, Heizer, CO₂ …" }, notes: { label: "Notizen" },
    },
    plant: {
      name: { label: "Name der Pflanze" }, scientificName: { label: "Botanischer Name" }, quantity: { label: "Anzahl" }, location: { label: "Standort", hint: "z. B. Fenster Ost" },
      substrate: { label: "Substrat" }, potSizeCm: { label: "Topfgröße", hint: "cm" }, light: { label: "Licht", hint: "hell, indirekt …" }, watering: { label: "Gießen" },
      humidityPercent: { label: "Luftfeuchte", hint: "%" }, temperatureC: { label: "Temperatur", hint: "°C" }, fertilizer: { label: "Düngung" }, notes: { label: "Notizen" },
    },
    terrarium: {
      name: { label: "Name des Terrariums" }, volumeLiters: { label: "Volumen", hint: "Liter" }, dimensions: { label: "Maße", hint: "L × B × H in cm" },
      dayTemperatureC: { label: "Tagtemperatur", hint: "°C" }, nightTemperatureC: { label: "Nachttemperatur", hint: "°C" }, humidityPercent: { label: "Luftfeuchte", hint: "%" },
      occupants: { label: "Bewohner", hint: "Art, Anzahl, Geschlecht" }, plants: { label: "Pflanzen" }, substrate: { label: "Substrat" }, equipment: { label: "Technik", hint: "Licht, Beregnung, Heizung …" }, notes: { label: "Notizen" },
    },
  },
};

const habitatEn: HabitatCopy = {
  sectionTitle: "My habitats & values",
  sectionMeta: "Private · aquariums, plants & terrariums",
  intro: "Create structured records for your habitats. These details remain in your account and never appear on your public profile or in the community.",
  loading: "Loading habitats …",
  empty: "No habitat has been created yet. Choose an area above.",
  noValues: "No values recorded yet",
  addHabitat: "Add habitat",
  privateSetup: "PRIVATE SETUP",
  privateEdit: "PRIVATE EDIT",
  createTitle: "create",
  editSuffix: "edit",
  cancel: "Cancel",
  save: "SAVE HABITAT PRIVATELY",
  update: "UPDATE HABITAT",
  saving: "SAVING …",
  saved: "Habitat saved privately.",
  updated: "Habitat updated.",
  saveFailed: "The habitat could not be saved.",
  count: value => `${value} created`,
  relativeHumidity: "% RH",
  kinds: {
    aquarium: { label: "Aquarium", plural: "Aquariums" },
    plant: { label: "Plant", plural: "Plants" },
    terrarium: { label: "Terrarium", plural: "Terrariums" },
  },
  fields: {
    aquarium: {
      name: { label: "Aquarium name" }, volumeLiters: { label: "Volume", hint: "litres" }, dimensions: { label: "Dimensions", hint: "L × W × H in cm" },
      temperatureC: { label: "Temperature", hint: "°C" }, ph: { label: "pH" }, gh: { label: "GH", hint: "°dGH" }, kh: { label: "KH", hint: "°dKH" },
      nitriteMgL: { label: "Nitrite", hint: "mg/l" }, nitrateMgL: { label: "Nitrate", hint: "mg/l" }, conductivityUs: { label: "Conductivity", hint: "µS/cm" },
      occupants: { label: "Occupants", hint: "animals, count, variants" }, plants: { label: "Plants", hint: "species or groups" }, equipment: { label: "Equipment", hint: "filter, lighting, heater, CO₂ …" }, notes: { label: "Notes" },
    },
    plant: {
      name: { label: "Plant name" }, scientificName: { label: "Botanical name" }, quantity: { label: "Quantity" }, location: { label: "Location", hint: "for example east-facing window" },
      substrate: { label: "Substrate" }, potSizeCm: { label: "Pot size", hint: "cm" }, light: { label: "Light", hint: "bright, indirect …" }, watering: { label: "Watering" },
      humidityPercent: { label: "Humidity", hint: "%" }, temperatureC: { label: "Temperature", hint: "°C" }, fertilizer: { label: "Fertiliser" }, notes: { label: "Notes" },
    },
    terrarium: {
      name: { label: "Terrarium name" }, volumeLiters: { label: "Volume", hint: "litres" }, dimensions: { label: "Dimensions", hint: "L × W × H in cm" },
      dayTemperatureC: { label: "Day temperature", hint: "°C" }, nightTemperatureC: { label: "Night temperature", hint: "°C" }, humidityPercent: { label: "Humidity", hint: "%" },
      occupants: { label: "Occupants", hint: "species, count, sex" }, plants: { label: "Plants" }, substrate: { label: "Substrate" }, equipment: { label: "Equipment", hint: "lighting, misting, heating …" }, notes: { label: "Notes" },
    },
  },
};

export function habitatText(locale: AppLocale): HabitatCopy {
  return locale === "de" ? habitatDe : habitatEn;
}

type I18nContextValue = {
  locale: AppLocale;
  unitSystem: UnitSystem;
  setLocale: (locale: AppLocale) => void;
  setUnitSystem: (unitSystem: UnitSystem) => void;
  t: (key: TranslationKey) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function detectLocale(): AppLocale {
  if (typeof window === "undefined") return "de";
  return resolveLocale(window.localStorage.getItem("blackwaterleaf.locale.v1"), window.navigator.language);
}

function detectUnits(): UnitSystem {
  if (typeof window === "undefined") return "metric";
  return resolveUnitSystem(window.localStorage.getItem("blackwaterleaf.unit-system.v1"));
}

export function I18nProvider({ children }: PropsWithChildren) {
  const [locale, setLocale] = useState<AppLocale>(detectLocale);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(detectUnits);

  useEffect(() => {
    window.localStorage.setItem("blackwaterleaf.locale.v1", locale);
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    window.localStorage.setItem("blackwaterleaf.unit-system.v1", unitSystem);
  }, [unitSystem]);

  const value = useMemo<I18nContextValue>(
    () => ({ locale, unitSystem, setLocale, setUnitSystem, t: key => translate(locale, key) }),
    [locale, unitSystem],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}
