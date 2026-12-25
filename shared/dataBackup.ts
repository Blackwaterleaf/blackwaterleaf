/**
 * BlackWaterLeaf – Nutzer-Datenexport und -Wiederherstellung.
 *
 * Das Format ist bewusst versioniert und wird beim Import strikt über
 * Whitelists geprüft. Es werden nur die Daten des angemeldeten Nutzers
 * exportiert, und beim Import werden Feld-für-Feld nur bekannte Felder
 * übernommen. IDs, Rollen, Zeitstempel der Serverbuchung und Account-Felder
 * können nie aus einer Backup-Datei gesetzt werden.
 */

export const DATA_BACKUP_FORMAT = "bwl-user-backup" as const;
export const DATA_BACKUP_VERSION = 1 as const;
export const DATA_BACKUP_IMPORT_LIMIT = 2000;

export type BackupRealm = "botany" | "aquarium" | "terrarium";
export type BackupVisibility = "private" | "unlisted" | "public";
export type BackupHabitatKind = "aquarium" | "plant" | "terrarium";

export type BackupObservation = {
  clientId: string;
  realm: BackupRealm;
  subject: string | null;
  scientificName: string | null;
  note: string | null;
  metrics: Record<string, unknown>;
  evidenceState: "confirmed" | "contextual" | "unverified" | "conflicting" | "insufficient";
  visibility: BackupVisibility;
  createdAt: string | null;
};

export type BackupHabitat = {
  sourceId: number;
  kind: BackupHabitatKind;
  name: string;
  details: Record<string, unknown>;
  createdAt: string | null;
};

export type BackupCommunityPost = {
  sourceId: number;
  content: string;
  realm: BackupRealm | null;
  visibility: "private" | "unlisted" | "public";
  createdAt: string | null;
};

export type BackupComment = {
  sourcePostId: number;
  content: string;
  status: "visible" | "hidden";
  createdAt: string | null;
};

export type BackupLike = {
  sourcePostId: number;
};

export type BackupCounts = {
  observations: number;
  privateHabitats: number;
  communityPosts: number;
  postComments: number;
  postLikes: number;
  smartDeviceConnections: number;
  smartDeviceMeasurements: number;
  assistantUsage: number;
  speciesIdentificationFeedback: number;
  xpEvents: number;
};

export const BACKUP_COUNT_KEYS: (keyof BackupCounts)[] = [
  "observations",
  "privateHabitats",
  "communityPosts",
  "postComments",
  "postLikes",
  "smartDeviceConnections",
  "smartDeviceMeasurements",
  "assistantUsage",
  "speciesIdentificationFeedback",
  "xpEvents",
];

export type BackupDocument = {
  format: typeof DATA_BACKUP_FORMAT;
  version: typeof DATA_BACKUP_VERSION;
  exportedAt: string;
  profile: Record<string, unknown> | null;
  consents: Record<string, unknown>[];
  data: {
    observations: Record<string, unknown>[];
    privateHabitats: Record<string, unknown>[];
    communityPosts: Record<string, unknown>[];
    postComments: Record<string, unknown>[];
    postLikes: Record<string, unknown>[];
    smartDeviceConnections: Record<string, unknown>[];
    smartDeviceMeasurements: Record<string, unknown>[];
    assistantUsage: Record<string, unknown>[];
    speciesIdentificationFeedback: Record<string, unknown>[];
    xpEvents: Record<string, unknown>[];
  };
  counts: BackupCounts;
};

const REALMS: readonly BackupRealm[] = ["botany", "aquarium", "terrarium"];
const HABITAT_KINDS: readonly BackupHabitatKind[] = ["aquarium", "plant", "terrarium"];
const EVIDENCE_STATES: readonly BackupObservation["evidenceState"][] = [
  "confirmed",
  "contextual",
  "unverified",
  "conflicting",
  "insufficient",
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function isoDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  // Zeitstempel nur aus einem plausiblen Zeitraum übernehmen.
  const min = Date.UTC(2015, 0, 1);
  const max = Date.now() + 24 * 60 * 60 * 1000;
  return parsed.getTime() >= min && parsed.getTime() <= max ? parsed : null;
}

function boundedJson(value: unknown, maxBytes: number): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return null;
  }
  if (serialized.length > maxBytes) return null;
  return JSON.parse(serialized) as Record<string, unknown>;
}

export function sanitizeObservation(raw: unknown): BackupObservation | null {
  if (!isRecord(raw)) return null;
  const clientId = text(raw.clientId, 128);
  const realm = REALMS.find(value => value === raw.realm);
  if (!clientId || !realm) return null;
  return {
    clientId,
    realm,
    subject: text(raw.subject, 128),
    scientificName: text(raw.scientificName, 160),
    note: text(raw.note, 5000),
    metrics: boundedJson(raw.metrics, 16_384) ?? {},
    evidenceState: EVIDENCE_STATES.find(value => value === raw.evidenceState) ?? "unverified",
    visibility: raw.visibility === "unlisted" || raw.visibility === "public" ? raw.visibility : "private",
    createdAt: isoDate(raw.createdAt)?.toISOString() ?? null,
  };
}

export function sanitizeHabitat(raw: unknown): BackupHabitat | null {
  if (!isRecord(raw)) return null;
  const kind = HABITAT_KINDS.find(value => value === raw.kind);
  const name = text(raw.name, 128);
  if (!kind || !name) return null;
  return {
    sourceId: typeof raw.id === "number" ? raw.id : Number(raw.id) || 0,
    kind,
    name,
    details: boundedJson(raw.details, 65_536) ?? {},
    createdAt: isoDate(raw.createdAt)?.toISOString() ?? null,
  };
}

export function sanitizeCommunityPost(raw: unknown): BackupCommunityPost | null {
  if (!isRecord(raw)) return null;
  const content = text(raw.content, 10_000);
  if (!content) return null;
  return {
    sourceId: typeof raw.id === "number" ? raw.id : Number(raw.id) || 0,
    content,
    realm: REALMS.find(value => value === raw.realm) ?? null,
    visibility: raw.visibility === "unlisted" || raw.visibility === "public" ? raw.visibility : "private",
    createdAt: isoDate(raw.createdAt)?.toISOString() ?? null,
  };
}

export function sanitizeComment(raw: unknown): BackupComment | null {
  if (!isRecord(raw)) return null;
  const content = text(raw.content, 5000);
  const sourcePostId = Number(raw.postId);
  if (!content || !Number.isInteger(sourcePostId) || sourcePostId <= 0) return null;
  return {
    sourcePostId,
    content,
    status: raw.status === "hidden" || raw.status === "removed" ? "hidden" : "visible",
    createdAt: isoDate(raw.createdAt)?.toISOString() ?? null,
  };
}

export function sanitizeLike(raw: unknown): BackupLike | null {
  if (!isRecord(raw)) return null;
  const sourcePostId = Number(raw.postId);
  if (!Number.isInteger(sourcePostId) || sourcePostId <= 0) return null;
  return { sourcePostId };
}

export type ParsedBackup = {
  observations: BackupObservation[];
  habitats: BackupHabitat[];
  posts: BackupCommunityPost[];
  comments: BackupComment[];
  likes: BackupLike[];
  skipped: number;
};

/**
 * Liest eine Backup-Datei und prüft nur die wiederherstellbaren Bereiche.
 * Wiederhergestellt werden bewusst nur eigene Inhalte: Beobachtungen,
 * private Habitate, eigene Community-Beiträge, Kommentare und Likes.
 * Profil, Rollen, Freigaben, XP und KI-Verbrauch werden nie überschrieben.
 */
export function parseImportableBackup(raw: unknown): ParsedBackup | { error: string } {
  if (!isRecord(raw)) return { error: "invalid_backup" };
  if (raw.format !== DATA_BACKUP_FORMAT) return { error: "unsupported_format" };
  if (raw.version !== DATA_BACKUP_VERSION) return { error: "unsupported_version" };
  if (!isRecord(raw.data)) return { error: "missing_data" };
  const data = raw.data;

  const collect = <T>(key: string, sanitize: (value: unknown) => T | null): T[] => {
    const source = data[key];
    if (source === undefined) return [];
    if (!Array.isArray(source)) throw new Error(`invalid_${key}`);
    return source.map(sanitize).filter((value): value is T => value !== null);
  };

  let observations: BackupObservation[];
  let habitats: BackupHabitat[];
  let posts: BackupCommunityPost[];
  let comments: BackupComment[];
  let likes: BackupLike[];
  try {
    observations = collect("observations", sanitizeObservation);
    habitats = collect("privateHabitats", sanitizeHabitat);
    posts = collect("communityPosts", sanitizeCommunityPost);
    comments = collect("postComments", sanitizeComment);
    likes = collect("postLikes", sanitizeLike);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "invalid_backup" };
  }

  // Die fünf wiederherstellbaren Bereiche sind nach collect() nachweislich Arrays.
  const candidateCount = (key: string) => (Array.isArray(data[key]) ? data[key].length : 0);
  const candidates = ["observations", "privateHabitats", "communityPosts", "postComments", "postLikes"].reduce((sum, key) => sum + candidateCount(key), 0);
  const skipped = candidates - (observations.length + habitats.length + posts.length + comments.length + likes.length);
  const total = observations.length + habitats.length + posts.length + comments.length + likes.length;
  if (total > DATA_BACKUP_IMPORT_LIMIT) return { error: "backup_too_large" };

  // Duplikate innerhalb der Datei entfernen (z. B. dieselbe Beobachtung zweimal).
  const seen = new Set<string>();
  const dedupe = <T>(items: T[], key: (item: T) => string) =>
    items.filter(item => {
      const id = key(item);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  observations = dedupe(observations, item => `o:${item.clientId}`);
  habitats = dedupe(habitats, item => `h:${item.sourceId || `${item.kind}:${item.name}`}`);
  posts = dedupe(posts, item => `p:${item.sourceId || item.content.slice(0, 200)}`);

  return { observations, habitats, posts, comments, likes, skipped };
}
