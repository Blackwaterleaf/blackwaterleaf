import { eq, inArray, or, type SQL } from "drizzle-orm";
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

export async function hasAccountRecords(db: AccountDatabase, userId: number): Promise<boolean> {
  for (const { table, column } of RECORD_TABLES) {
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

  await db.transaction(async tx => {
    await tx.delete(speciesIdentificationFeedback).where(
      orUndefined(eq(speciesIdentificationFeedback.userId, userId), inList(speciesIdentificationFeedback.usageId, ownUsageIds))!,
    );
    await tx.delete(assistantUsage).where(eq(assistantUsage.userId, userId));

    await tx.delete(directMessages).where(
      orUndefined(eq(directMessages.senderId, userId), inList(directMessages.conversationId, ownConversationIds))!,
    );
    await tx.delete(directConversations).where(inList(directConversations.id, ownConversationIds)!);
    await tx.delete(notifications).where(or(eq(notifications.recipientId, userId), eq(notifications.actorId, userId)));
    await tx.delete(notificationPreferences).where(eq(notificationPreferences.userId, userId));
    await tx.delete(userBlocks).where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)));

    await tx.delete(postLikes).where(orUndefined(eq(postLikes.userId, userId), inList(postLikes.postId, ownPostIds))!);
    await tx.delete(postComments).where(orUndefined(eq(postComments.userId, userId), inList(postComments.postId, ownPostIds))!);
    await tx.delete(mediaAssets).where(orUndefined(eq(mediaAssets.userId, userId), inList(mediaAssets.postId, ownPostIds))!);
    await tx.delete(communityPosts).where(eq(communityPosts.userId, userId));
    await tx.delete(observations).where(eq(observations.userId, userId));

    await tx.delete(xpEvents).where(eq(xpEvents.userId, userId));
    await tx.delete(smartDeviceMeasurements).where(eq(smartDeviceMeasurements.userId, userId));
    await tx.delete(smartDeviceConnections).where(eq(smartDeviceConnections.userId, userId));
    await tx.delete(privateHabitats).where(eq(privateHabitats.userId, userId));

    await tx.delete(userConsents).where(eq(userConsents.userId, userId));
    await tx.delete(userConsentCurrent).where(eq(userConsentCurrent.userId, userId));
    await tx.delete(userConsentEvents).where(eq(userConsentEvents.userId, userId));
    await tx.delete(localAuthTokens).where(eq(localAuthTokens.userId, userId));
    await tx.delete(localCredentials).where(eq(localCredentials.userId, userId));

    if (!keepAccountRow) {
      await tx.delete(users).where(eq(users.id, userId));
    }
  });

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
