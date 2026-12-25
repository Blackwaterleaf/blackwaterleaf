import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { localCredentials, users } from "../drizzle/schema";
import { getDb } from "./db";
import { normalizeEmail, verifyPassword } from "./localAuth";
import { sdk } from "./_core/sdk";

const inputSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(256),
});

/** Native login for the self-hosted BlackWaterLeaf account system. */
export async function handleLocalMobileLogin(req: Request, res: Response) {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_email_or_password" });

  try {
    const db = await getDb();
    if (!db) return res.status(503).json({ error: "database_unavailable" });

    const rows = await db
      .select({ credential: localCredentials, user: users })
      .from(localCredentials)
      .innerJoin(users, eq(localCredentials.userId, users.id))
      .where(eq(localCredentials.normalizedEmail, normalizeEmail(parsed.data.email)))
      .limit(1);
    const record = rows[0];
    if (!record || !(await verifyPassword(parsed.data.password, record.credential.passwordHash))) {
      return res.status(401).json({ error: "invalid_email_or_password" });
    }
    if (!record.credential.emailVerifiedAt) return res.status(403).json({ error: "email_not_verified" });
    if (record.user.status !== "active") return res.status(403).json({ error: "account_not_active" });

    const now = new Date();
    await db.update(localCredentials).set({ lastSignedInAt: now }).where(eq(localCredentials.id, record.credential.id));
    await db.update(users).set({ lastSignedIn: now, loginMethod: "local" }).where(eq(users.id, record.user.id));
    const sessionToken = await sdk.createLocalSessionToken(record.user.openId, {
      name: record.user.name?.trim() || parsed.data.email.trim(),
      expiresInMs: 30 * 24 * 60 * 60 * 1_000,
    });
    return res.status(200).json({ sessionToken });
  } catch {
    return res.status(500).json({ error: "login_failed" });
  }
}
