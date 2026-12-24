import { getTableName, type Table } from "drizzle-orm";
import { mkdir, mkdtemp, rm, writeFile, access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anonymizeAccountRow, hasAccountRecords, purgeAccountData, type AccountDatabase } from "./accountDeletion";
import { deleteCachedVariants, getOrRenderVariant } from "./imageOptimizer";
import { storageDelete } from "./storage";

const dbMock = vi.hoisted(() => {
  process.env.JWT_SECRET ||= "ci-only-blackwaterleaf-test-key-2026-not-production";
  return { getUserByOpenId: vi.fn(),
  getLocalCredentialByUserId: vi.fn(),
  upsertUser: vi.fn(async () => undefined),
  };
});

vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  return { ...actual, ...dbMock };
});

const { ENV } = await import("./_core/env");
(ENV as { cookieSecret: string }).cookieSecret = "ci-only-blackwaterleaf-test-key-2026-not-production";
(ENV as { appId: string }).appId ||= "blackwaterleaf-qa";
const { sdk } = await import("./_core/sdk");

type Row = Record<string, unknown>;

/** Minimal drizzle-like double that records the table names of every statement. */
function fakeDb(options: { selects?: Record<string, Row[]>; tables?: string[] | Error } = {}) {
  const log: string[] = [];
  const selects = options.selects ?? {};
  const db = {
    async execute() {
      if (options.tables instanceof Error) throw options.tables;
      if (!options.tables) return [[]];
      return [options.tables.map(name => ({ name }))];
    },
    select() {
      return {
        from(table: Table) {
          const name = getTableName(table);
          return {
            where() {
              const result = Promise.resolve(selects[name] ?? []);
              return Object.assign(result, { limit: async () => (selects[name] ?? []).slice(0, 1) });
            },
          };
        },
      };
    },
    delete(table: Table) {
      const name = getTableName(table);
      return { where: async () => { log.push(`delete:${name}`); } };
    },
    update(table: Table) {
      const name = getTableName(table);
      return {
        set: (values: Row) => ({
          where: async () => { log.push(`update:${name}:${JSON.stringify(values)}`); },
        }),
      };
    },
    async transaction<T>(callback: (tx: unknown) => Promise<T>) {
      log.push("begin");
      const value = await callback(db);
      log.push("commit");
      return value;
    },
  };
  return { db: db as unknown as AccountDatabase, log };
}

describe("account deletion: purgeAccountData", () => {
  it("deletes all personal data of the account, the users row last, inside one transaction", async () => {
    const { db, log } = fakeDb({
      selects: {
        community_posts: [{ id: 11 }, { id: 12 }],
        assistant_usage: [{ id: 7 }],
        direct_conversations: [{ id: 3 }],
        media_assets: [{ storageKey: "users/5/community/a.jpg" }, { storageKey: "users/5/community/b.jpg" }],
        users: [{ avatarStorageKey: "users/5/avatars/avatar.png" }],
      },
    });
    const result = await purgeAccountData(db, 5, false);

    expect(result.mode).toBe("deleted");
    expect(result.storageKeys).toEqual(["users/5/community/a.jpg", "users/5/community/b.jpg", "users/5/avatars/avatar.png"]);

    expect(log[0]).toBe("begin");
    expect(log.at(-2)).toBe("delete:users");
    expect(log.at(-1)).toBe("commit");
    for (const table of [
      "species_identification_feedback", "assistant_usage", "direct_messages", "direct_conversations",
      "notifications", "notification_preferences", "user_blocks", "post_likes", "post_comments",
      "media_assets", "community_posts", "observations", "xp_events", "smart_device_measurements",
      "smart_device_connections", "private_habitats", "user_consents", "user_consent_current",
      "user_consent_events", "local_auth_tokens", "local_credentials",
    ]) {
      expect(log).toContain(`delete:${table}`);
    }
    // Likes and comments of the own posts are removed before the posts themselves.
    expect(log.indexOf("delete:post_likes")).toBeLessThan(log.indexOf("delete:community_posts"));
    expect(log.indexOf("delete:post_comments")).toBeLessThan(log.indexOf("delete:community_posts"));
    expect(log.indexOf("delete:media_assets")).toBeLessThan(log.indexOf("delete:community_posts"));
  });

  it("keeps the account row for team members with moderation/audit records", async () => {
    const { db, log } = fakeDb();
    const result = await purgeAccountData(db, 9, true);
    expect(result.mode).toBe("anonymized");
    expect(log).not.toContain("delete:users");
    expect(log).not.toContain("delete:moderation_logs");
    expect(log).not.toContain("delete:audit_ledger_entries");
  });

  it("never touches moderation logs, the audit ledger or partner data", async () => {
    const { db, log } = fakeDb();
    await purgeAccountData(db, 1, false);
    for (const protectedTable of ["moderation_logs", "audit_ledger_entries", "audit_ledger_heads", "partner_profiles", "partner_products", "partner_placements", "partner_authorizations"]) {
      expect(log).not.toContain(`delete:${protectedTable}`);
    }
  });
});

describe("account deletion: production schema drift", () => {
  it("skips tables that do not exist in the database instead of aborting the whole deletion", async () => {
    const { db, log } = fakeDb({ tables: ["users", "community_posts", "media_assets", "local_credentials"] });
    const result = await purgeAccountData(db, 5, false);
    expect(result.mode).toBe("deleted");
    expect(log).toContain("delete:community_posts");
    expect(log).toContain("delete:local_credentials");
    expect(log.at(-2)).toBe("delete:users");
    expect(log).not.toContain("delete:species_identification_feedback");
    expect(log).not.toContain("delete:smart_device_measurements");
  });

  it("falls back to the full table list when the table list cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { db, log } = fakeDb({ tables: new Error("information_schema unavailable") });
    await purgeAccountData(db, 5, false);
    expect(log).toContain("delete:species_identification_feedback");
    expect(log).toContain("delete:users");
    warn.mockRestore();
  });

  it("ignores record tables that do not exist yet", async () => {
    const existingOnlyUsers = fakeDb({ tables: ["users"], selects: { moderation_logs: [{ id: 1 }] } });
    expect(await hasAccountRecords(existingOnlyUsers.db, 1)).toBe(false);
    const withPartner = fakeDb({ tables: ["users", "partner_profiles"], selects: { partner_profiles: [{ id: 2 }] } });
    expect(await hasAccountRecords(withPartner.db, 1)).toBe(true);
  });
});

describe("account deletion: records check and anonymization", () => {
  it("detects accounts that own moderation, audit or partner records", async () => {
    expect(await hasAccountRecords(fakeDb().db, 1)).toBe(false);
    expect(await hasAccountRecords(fakeDb({ selects: { moderation_logs: [{ id: 1 }] } }).db, 1)).toBe(true);
    expect(await hasAccountRecords(fakeDb({ selects: { partner_profiles: [{ id: 2 }] } }).db, 1)).toBe(true);
  });

  it("removes every profile field and randomizes the Google identity", async () => {
    const { db, log } = fakeDb();
    await anonymizeAccountRow(db, 4);
    const entry = log.find(line => line.startsWith("update:users:"))!;
    const values = JSON.parse(entry.slice("update:users:".length));
    expect(values).toMatchObject({ name: "Gelöschtes Konto", email: null, username: null, avatarStorageKey: null, avatarUrl: null, status: "banned" });
    expect(values.openId).toMatch(/^deleted_[0-9a-f-]{36}$/);
  });
});

describe("account deletion: session ends on every device", () => {
  const activeUser = {
    id: 21, openId: "qa-session-user", name: "QA", username: null, email: "qa@example.com", loginMethod: "local",
    role: "user", status: "active", locale: "de", unitSystem: "metric", profileVisibility: "private", avatarUrl: null,
    avatarStorageKey: null, bio: null, location: null, socialInstagram: null, socialTiktok: null, socialYoutube: null,
    socialFacebook: null, socialWebsite: null, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
  };

  beforeEach(() => {
    dbMock.getUserByOpenId.mockReset();
    dbMock.getLocalCredentialByUserId.mockReset();
    dbMock.upsertUser.mockClear();
  });

  async function requestWith(token: string) {
    return sdk.authenticateRequest({ headers: { cookie: `app_session_id=${token}` }, protocol: "https" } as never);
  }

  it("accepts an active account", async () => {
    dbMock.getUserByOpenId.mockResolvedValue(activeUser);
    dbMock.getLocalCredentialByUserId.mockResolvedValue({ emailVerifiedAt: new Date(), passwordChangedAt: new Date(0) });
    const token = await sdk.createLocalSessionToken(activeUser.openId);
    await expect(requestWith(token)).resolves.toMatchObject({ id: 21 });
  });

  it("rejects a still-valid session token once the account was deleted", async () => {
    dbMock.getUserByOpenId.mockResolvedValue(null);
    const token = await sdk.createLocalSessionToken(activeUser.openId);
    await expect(requestWith(token)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("rejects sessions of suspended and banned accounts immediately", async () => {
    dbMock.getLocalCredentialByUserId.mockResolvedValue({ emailVerifiedAt: new Date(), passwordChangedAt: new Date(0) });
    const token = await sdk.createLocalSessionToken(activeUser.openId);
    for (const status of ["suspended", "banned"] as const) {
      dbMock.getUserByOpenId.mockResolvedValue({ ...activeUser, status });
      await expect(requestWith(token)).rejects.toMatchObject({ statusCode: 403 });
    }
    expect(dbMock.upsertUser).not.toHaveBeenCalled();
  });
});

describe("account deletion: stored images", () => {
  let root = "";
  const previousRoot = process.env.BWL_STORAGE_ROOT;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "bwl-delete-"));
    process.env.BWL_STORAGE_ROOT = root;
  });

  afterEach(async () => {
    if (previousRoot === undefined) delete process.env.BWL_STORAGE_ROOT;
    else process.env.BWL_STORAGE_ROOT = previousRoot;
    await rm(root, { recursive: true, force: true });
  });

  async function exists(file: string) {
    try { await access(file); return true; } catch { return false; }
  }

  it("removes the original file and every cached variant", async () => {
    const key = "users/21/community/photo.jpg";
    await mkdir(path.dirname(path.join(root, key)), { recursive: true });
    await writeFile(path.join(root, key), Buffer.from([0xff, 0xd8, 0xff, 0xd0]));
    const { readFile } = await import("node:fs/promises");
    const sharp = (await import("sharp")).default;
    await writeFile(path.join(root, key), await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 1, g: 2, b: 3 } } }).jpeg().toBuffer());
    await getOrRenderVariant({ key, width: 320, format: "webp" }, () => readFile(path.join(root, key)), root);
    const cacheFiles = await (await import("node:fs/promises")).readdir(path.join(root, ".image-variants"));
    expect(cacheFiles.length).toBe(1);

    expect(await storageDelete(key)).toBe(true);
    expect(await exists(path.join(root, key))).toBe(false);
    expect(await (await import("node:fs/promises")).readdir(path.join(root, ".image-variants"))).toEqual([]);
  });

  it("refuses to delete files outside the storage root", async () => {
    expect(await storageDelete("../outside.jpg")).toBe(false);
    // Leading slashes are stripped: "/etc/passwd" can only ever resolve inside the storage root.
    expect(await storageDelete("/etc/passwd")).toBe(true);
    expect(await exists("/etc/passwd")).toBe(true);
  });

  it("deleteCachedVariants is safe for unknown keys and missing folders", async () => {
    await expect(deleteCachedVariants(root, "users/999/none.jpg")).resolves.toBeUndefined();
    await expect(deleteCachedVariants(undefined, "a.jpg")).resolves.toBeUndefined();
  });
});
