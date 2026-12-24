import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { createConnection } from "mysql2/promise";
import { InsertUser, localCredentials, users } from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;
let readinessCache: { at: number; ok: boolean } | null = null;

/**
 * Real database reachability for /readyz. Kept separate from the drizzle pool
 * because a process-only health check cannot detect missing credentials.
 */
export async function checkDatabase(timeoutMs = 3000): Promise<boolean> {
  const now = Date.now();
  if (readinessCache && now - readinessCache.at < (readinessCache.ok ? 10_000 : 3_000)) {
    return readinessCache.ok;
  }
  const url = process.env.DATABASE_URL;
  let ok = false;
  if (url) {
    let connection: Awaited<ReturnType<typeof createConnection>> | undefined;
    let timer: NodeJS.Timeout | undefined;
    try {
      connection = await Promise.race([
        createConnection({ uri: url, connectTimeout: timeoutMs }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("database readiness timeout")), timeoutMs + 500);
        }),
      ]);
      const [rows] = await connection.query("SELECT 1 AS ok");
      ok = Array.isArray(rows) && (rows[0] as { ok?: number })?.ok === 1;
    } catch (error) {
      console.warn(
        "[Database] readiness check failed:",
        error instanceof Error ? `${(error as { code?: string }).code ?? "error"} ${error.message.slice(0, 160)}` : "unknown"
      );
      ok = false;
    } finally {
      if (timer) clearTimeout(timer);
      await connection?.end().catch(() => undefined);
    }
  }
  readinessCache = { at: Date.now(), ok };
  return ok;
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    // Roles and account status are security-sensitive database state. OAuth
    // profile synchronization must never create or elevate them implicitly.

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getLocalCredentialByUserId(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(localCredentials).where(eq(localCredentials.userId, userId)).limit(1);
  return result[0];
}

// TODO: add feature queries here as your schema grows.
