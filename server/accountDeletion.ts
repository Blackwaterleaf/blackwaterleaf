import { eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  assistantUsage,
  communityPosts,
  localAuthTokens,
  localCredentials,
  mediaAssets,
  moderationLogs,
  auditLedgerEntries,
  observations,
  partnerAuthorizations,
  partnerPlacements,
  partnerProducts,
  partnerProfiles,
  postComments,
  postLikes,
  privateHabitats,
  smartDeviceConnections,
  smartDeviceMeasurements,
  speciesIdentificationFeedback,
  userConsentCurrent,
  userConsentEvents,
  userConsents,
  users,
  xpEvents,
} from "../drizzle/schema";
import {
  directConversations,
  directMessages,
  notificationPreferences,
  notifications,
  userBlocks,
} from "../drizzle/messaging";
import type { getDb } from "./db";

export type AccountDatabase = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export type AccountDeletionResult = {
  /** "deleted": the account row is gone. "anonymized": profile data removed, account row kept for records. */
  mode: "deleted" | "anonymized";
  /** Storage keys (images) that belonged to the account and must be removed after the transaction. */
  storageKeys: string[];
};

/**
 * Tables that hold an immutable record of moderation/safety actions or partner
 * business data. They reference users.id but contain no profile data. If such
 * rows exist (team members, admins, partner contacts), the account row is kept
 * anonymized instead of deleting it, so the hash-chained audit ledger stays
 * intact (Art. 17(3) lit. b/e GDPR). Regular accounts are deleted completely.
 */
const RECORD_TABLES = [
  { table: moderationLogs, column: moderationLogs.actorId },
  { table: auditLedgerEntries, column: auditLedgerEntries.actorId },
  { table: partnerProfiles, column: partnerProfiles.createdByUserId },
  { table: partnerProducts, column: partnerProducts.createdByUserId },
  { table: partnerPlacements, column: partnerPlacements.createdByUserId },
  { table: partnerAuthorizations, column: partnerAuthorizations.confirmedByUserId },
] as const;

/**
 * Names of the tables that actually exist in the connected database. Production
 * databases can lag behind the Drizzle schema (a migration was never applied);
 * deleting from a missing table would abort the whole transaction. Returns null
 * if the lookup itself fails, so callers fall back to the full schema list.
 */
export async function listExistingTables(db: AccountDatabase): Promise<Set<string> | null> {
  try {
    const result = (await db.execute(
      sql`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`,
    )) as unknown;
    const rows: Array<Record<string, unknown>> = Array.isArray(result) ? (result[0] as Array<Record<string, unknown>>) ?? [] : [];
    const names = rows.map(row => String(row.name ?? row.TABLE_NAME ?? "")).filter(Boolean);
    if (names.length === 0) return null;
    return new Set(names.map(name => name.toLowerCase()));
  } catch (error) {
    console.warn("[AccountDeletion] could not list tables", String((error as Error)?.message ?? error));
    return null;
  }
}

/** Physical table name as registered by Drizzle (mysqlTable's first argument). */
function drizzleTableName(table: unknown): string | null {
  const name = (table as { [key: symbol]: unknown })[Symbol.for("drizzle:Name")];
  return typeof name === "string" ? name : null;
}

function tableExists(existing: Set<string> | null, table: unknown): boolean {
  if (!existing) return true;
  const name = drizzleTableName(table);
  return name === null || existing.has(name.toLowerCase());
}

export async function hasAccountRecords(db: AccountDatabase, userId: number): Promise<boolean> {
  const existing = await listExistingTables(db);
  for (const { table, column } of RECORD_TABLES) {
    if (!tableExists(existing, table)) continue;
    const rows = await db.select({ id: table.id }).from(table).where(eq(column, userId)).limit(1);
    if (rows.length > 0) return true;
  }
  return false;
}

function inList<T>(column: Parameters<typeof inArray>[0], values: T[]): SQL | undefined {
  if (values.length === 0) return undefined;
  return inArray(column as never, values as never);
}

function orUndefined(...conditions: Array<SQL | undefined>): SQL | undefined {
  const present = conditions.filter((condition): condition is SQL => Boolean(condition));
  if (present.length === 0) return undefined;
  return present.length === 1 ? present[0] : or(...present);
}

/**
 * Removes every personal data row of an account inside one transaction.
 * Community content (posts, comments, likes, images) is removed together with
 * the account; reactions of other members on that content are removed as well.
 */
export async function purgeAccountData(
  db: AccountDatabase,
  userId: number,
  keepAccountRow: boolean,
): Promise<AccountDeletionResult> {
  const ownPosts = await db.select({ id: communityPosts.id }).from(communityPosts).where(eq(communityPosts.userId, userId));
  const ownPostIds = ownPosts.map(post => post.id);
  const ownUsage = await db.select({ id: assistantUsage.id }).from(assistantUsage).where(eq(assistantUsage.userId, userId));
  const ownUsageIds = ownUsage.map(usage => usage.id);
  const ownConversations = await db
    .select({ id: directConversations.id })
    .from(directConversations)
    .where(or(eq(directConversations.participantOneId, userId), eq(directConversations.participantTwoId, userId)));
  const ownConversationIds = ownConversations.map(conversation => conversation.id);
  const ownMedia = await db
    .select({ storageKey: mediaAssets.storageKey })
    .from(mediaAssets)
    .where(orUndefined(eq(mediaAssets.userId, userId), inList(mediaAssets.postId, ownPostIds))!);
  const [account] = await db.select({ avatarStorageKey: users.avatarStorageKey }).from(users).where(eq(users.id, userId)).limit(1);
  const storageKeys = [
    ...ownMedia.map(media => media.storageKey),
    ...(account?.avatarStorageKey ? [account.avatarStorageKey] : []),
  ].filter((key): key is string => Boolean(key));

  const existing = await listExistingTables(db);
  const skipped: string[] = [];
  await db.transaction(async tx => {
    const del = async (table: Parameters<typeof tx.delete>[0], where: SQL | undefined) => {
      if (!where) return;
      const name = drizzleTableName(table);
      if (existing && name && !existing.has(name.toLowerCase())) {
        skipped.push(name);
        return;
      }
      await tx.delete(table as never).where(where as never);
    };
    await del(speciesIdentificationFeedback, orUndefined(eq(speciesIdentificationFeedback.userId, userId), inList(speciesIdentificationFeedback.usageId, ownUsageIds))!);
    await del(assistantUsage, eq(assistantUsage.userId, userId));

    await del(directMessages, orUndefined(eq(directMessages.senderId, userId), inList(directMessages.conversationId, ownConversationIds))!);
    await del(directConversations, inList(directConversations.id, ownConversationIds)!);
    await del(notifications, or(eq(notifications.recipientId, userId), eq(notifications.actorId, userId)));
    await del(notificationPreferences, eq(notificationPreferences.userId, userId));
    await del(userBlocks, or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));

    await del(postLikes, orUndefined(eq(postLikes.userId, userId), inList(postLikes.postId, ownPostIds))!);
    await del(postComments, orUndefined(eq(postComments.userId, userId), inList(postComments.postId, ownPostIds))!);
    await del(mediaAssets, orUndefined(eq(mediaAssets.userId, userId), inList(mediaAssets.postId, ownPostIds))!);
    await del(communityPosts, eq(communityPosts.userId, userId));
    await del(observations, eq(observations.userId, userId));

    await del(xpEvents, eq(xpEvents.userId, userId));
    await del(smartDeviceMeasurements, eq(smartDeviceMeasurements.userId, userId));
    await del(smartDeviceConnections, eq(smartDeviceConnections.userId, userId));
    await del(privateHabitats, eq(privateHabitats.userId, userId));

    await del(userConsents, eq(userConsents.userId, userId));
    await del(userConsentCurrent, eq(userConsentCurrent.userId, userId));
    await del(userConsentEvents, eq(userConsentEvents.userId, userId));
    await del(localAuthTokens, eq(localAuthTokens.userId, userId));
    await del(localCredentials, eq(localCredentials.userId, userId));

    if (!keepAccountRow) {
      await del(users, eq(users.id, userId));
    }
  });

  if (skipped.length > 0) console.warn("[AccountDeletion] tables missing in database, skipped", skipped);
  return { mode: keepAccountRow ? "anonymized" : "deleted", storageKeys };
}

/**
 * Keeps only the account row required by immutable records: no name, e-mail,
 * links, image or login identity; the Google identity is replaced by a random
 * one so a later Google sign-in creates a new account instead of reviving it.
 */
export async function anonymizeAccountRow(db: AccountDatabase, userId: number): Promise<void> {
  await db
    .update(users)
    .set({
      name: "Gelöschtes Konto",
      username: null,
      email: null,
      bio: null,
      location: null,
      socialInstagram: null,
      socialTiktok: null,
      socialYoutube: null,
      socialFacebook: null,
      socialWebsite: null,
      avatarUrl: null,
      avatarStorageKey: null,
      profileVisibility: "private",
      openId: `deleted_${randomUUID()}`,
      status: "banned",
    })
    .where(eq(users.id, userId));
}
