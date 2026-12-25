import { describe, expect, it } from "vitest";
import {
  DATA_BACKUP_FORMAT,
  DATA_BACKUP_IMPORT_LIMIT,
  DATA_BACKUP_VERSION,
  parseImportableBackup,
  sanitizeComment,
  sanitizeCommunityPost,
  sanitizeHabitat,
  sanitizeLike,
  sanitizeObservation,
} from "../shared/dataBackup";

const doc = (data: Record<string, unknown>) => ({ format: DATA_BACKUP_FORMAT, version: DATA_BACKUP_VERSION, exportedAt: new Date().toISOString(), profile: null, consents: [], data, counts: {} });

describe("data backup sanitizers", () => {
  it("keeps only whitelisted observation fields and drops injected ids/owner", () => {
    const result = sanitizeObservation({
      id: 999,
      userId: 42,
      clientId: "obs-1",
      realm: "botany",
      subject: " Moos ",
      scientificName: "Vesicularia",
      note: "Notiz",
      metrics: { ph: 6.4 },
      evidenceState: "confirmed",
      visibility: "public",
      syncState: "conflict",
      createdAt: "2026-01-02T10:00:00.000Z",
      role: "admin",
    });
    expect(result).toEqual({
      clientId: "obs-1",
      realm: "botany",
      subject: "Moos",
      scientificName: "Vesicularia",
      note: "Notiz",
      metrics: { ph: 6.4 },
      evidenceState: "confirmed",
      visibility: "public",
      createdAt: "2026-01-02T10:00:00.000Z",
    });
    expect(result).not.toHaveProperty("id");
    expect(result).not.toHaveProperty("userId");
    expect(result).not.toHaveProperty("role");
    expect(result).not.toHaveProperty("syncState");
  });

  it("rejects observations without clientId or with unknown realm", () => {
    expect(sanitizeObservation({ realm: "botany" })).toBeNull();
    expect(sanitizeObservation({ clientId: "x", realm: "space" })).toBeNull();
    expect(sanitizeObservation("nope")).toBeNull();
  });

  it("limits text lengths and rejects oversized json payloads", () => {
    const long = sanitizeObservation({ clientId: "a".repeat(500), realm: "aquarium", note: "n".repeat(9000), metrics: { blob: "x".repeat(20000) } });
    expect(long?.clientId).toHaveLength(128);
    expect(long?.note).toHaveLength(5000);
    expect(long?.metrics).toEqual({});
  });

  it("rejects implausible timestamps", () => {
    expect(sanitizeObservation({ clientId: "t", realm: "terrarium", createdAt: "not-a-date" })?.createdAt).toBeNull();
    expect(sanitizeHabitat({ kind: "plant", name: "Farn", createdAt: "1999-01-01T00:00:00Z" })?.createdAt).toBeNull();
  });

  it("sanitizes habitats, posts, comments and likes", () => {
    expect(sanitizeHabitat({ id: "7", kind: "aquarium", name: "Becken", details: { volume: 120 }, secret: true })).toEqual({ sourceId: 7, kind: "aquarium", name: "Becken", details: { volume: 120 }, createdAt: null });
    expect(sanitizeHabitat({ kind: "house", name: "x" })).toBeNull();
    expect(sanitizeCommunityPost({ id: 3, content: "Hallo", status: "published", realm: "botany", visibility: "unlisted" })).toEqual({ sourceId: 3, content: "Hallo", realm: "botany", visibility: "unlisted", createdAt: null });
    expect(sanitizeCommunityPost({ content: "   " })).toBeNull();
    expect(sanitizeComment({ postId: "3", content: "Kommentar", status: "removed" })).toEqual({ sourcePostId: 3, content: "Kommentar", status: "hidden", createdAt: null });
    expect(sanitizeComment({ postId: -1, content: "x" })).toBeNull();
    expect(sanitizeLike({ postId: 5 })).toEqual({ sourcePostId: 5 });
    expect(sanitizeLike({ postId: "abc" })).toBeNull();
  });
});

describe("parseImportableBackup", () => {
  it("rejects foreign or newer formats", () => {
    expect(parseImportableBackup(null)).toEqual({ error: "invalid_backup" });
    expect(parseImportableBackup({ format: "other", version: 1, data: {} })).toEqual({ error: "unsupported_format" });
    expect(parseImportableBackup({ format: DATA_BACKUP_FORMAT, version: 2, data: {} })).toEqual({ error: "unsupported_version" });
    expect(parseImportableBackup({ format: DATA_BACKUP_FORMAT, version: DATA_BACKUP_VERSION })).toEqual({ error: "missing_data" });
  });

  it("never imports profile, consents, xp or ai usage", () => {
    const parsed = parseImportableBackup(doc({
      observations: [{ clientId: "o1", realm: "botany" }],
      xpEvents: [{ points: 999999 }],
      assistantUsage: [{ model: "x" }],
      smartDeviceMeasurements: [{ metric: "ph" }],
    }));
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(Object.keys(parsed).sort()).toEqual(["comments", "habitats", "likes", "observations", "posts", "skipped"]);
    expect(parsed.observations).toHaveLength(1);
  });

  it("counts invalid entries as skipped and dedupes by clientId", () => {
    const parsed = parseImportableBackup(doc({
      observations: [
        { clientId: "o1", realm: "botany" },
        { clientId: "o1", realm: "aquarium" },
        { realm: "botany" },
      ],
    }));
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.observations).toHaveLength(1);
    expect(parsed.observations[0].realm).toBe("botany");
    expect(parsed.skipped).toBe(1);
  });

  it("refuses non-array sections and oversized backups", () => {
    expect(parseImportableBackup(doc({ observations: "nope" }))).toEqual({ error: "invalid_observations" });
    const tooMany = Array.from({ length: DATA_BACKUP_IMPORT_LIMIT + 1 }, (_, i) => ({ postId: i + 1 }));
    expect(parseImportableBackup(doc({ postLikes: tooMany }))).toEqual({ error: "backup_too_large" });
  });
});
