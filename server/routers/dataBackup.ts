import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  assistantUsage,
  communityPosts,
  observations,
  postComments,
  postLikes,
  privateHabitats,
  smartDeviceConnections,
  smartDeviceMeasurements,
  speciesIdentificationFeedback,
  userConsentCurrent,
  users,
  xpEvents,
} from "../../drizzle/schema";
import {
  DATA_BACKUP_FORMAT,
  DATA_BACKUP_VERSION,
  parseImportableBackup,
  type BackupCounts,
  type BackupDocument,
} from "../../shared/dataBackup";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";

const MEASUREMENT_EXPORT_LIMIT = 20_000;
const HISTORY_EXPORT_LIMIT = 5_000;

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "database_unavailable" });
  return db;
}

async function hasPublishingConsent(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, userId: number, purpose: "observation_publishing" | "community_publishing") {
  const rows = await db
    .select({ granted: userConsentCurrent.granted })
    .from(userConsentCurrent)
    .where(and(eq(userConsentCurrent.userId, userId), eq(userConsentCurrent.purpose, purpose)))
    .limit(1);
  return Boolean(rows[0]?.granted);
}

export const dataBackupRouter = router({
  /** Vollständiger Export der eigenen Daten als versioniertes JSON-Backup. */
  export: protectedProcedure.query(async ({ ctx }): Promise<BackupDocument> => {
    const db = await requireDb();
    const userId = ctx.user.id;

    const [profileRows, consents, userObservations, habitats, posts, comments, likes, devices, measurements, usage, feedback, xp] = await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(userConsentCurrent).where(eq(userConsentCurrent.userId, userId)),
      db.select().from(observations).where(eq(observations.userId, userId)).orderBy(desc(observations.updatedAt)),
      db.select().from(privateHabitats).where(eq(privateHabitats.userId, userId)).orderBy(desc(privateHabitats.updatedAt)),
      db.select().from(communityPosts).where(eq(communityPosts.userId, userId)).orderBy(desc(communityPosts.updatedAt)),
      db.select().from(postComments).where(eq(postComments.userId, userId)).orderBy(desc(postComments.updatedAt)),
      db.select().from(postLikes).where(eq(postLikes.userId, userId)),
      db.select().from(smartDeviceConnections).where(eq(smartDeviceConnections.userId, userId)),
      db.select().from(smartDeviceMeasurements).where(eq(smartDeviceMeasurements.userId, userId)).orderBy(desc(smartDeviceMeasurements.observedAt)).limit(MEASUREMENT_EXPORT_LIMIT),
      // KI-Nutzung wird nur als Metadaten exportiert; Prompt-Inhalte speichert der Server nicht.
      db.select().from(assistantUsage).where(eq(assistantUsage.userId, userId)).orderBy(desc(assistantUsage.createdAt)).limit(HISTORY_EXPORT_LIMIT),
      db.select().from(speciesIdentificationFeedback).where(eq(speciesIdentificationFeedback.userId, userId)).limit(HISTORY_EXPORT_LIMIT),
      db.select().from(xpEvents).where(eq(xpEvents.userId, userId)).orderBy(desc(xpEvents.createdAt)).limit(HISTORY_EXPORT_LIMIT),
    ]);

    const user = profileRows[0];
    const counts: BackupCounts = {
      observations: userObservations.length,
      privateHabitats: habitats.length,
      communityPosts: posts.length,
      postComments: comments.length,
      postLikes: likes.length,
      smartDeviceConnections: devices.length,
      smartDeviceMeasurements: measurements.length,
      assistantUsage: usage.length,
      speciesIdentificationFeedback: feedback.length,
      xpEvents: xp.length,
    };

    const withoutOwner = <T extends { userId: number }>(rows: T[]) => rows.map(({ userId: _ignored, ...rest }) => rest);

    return {
      format: DATA_BACKUP_FORMAT,
      version: DATA_BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      profile: user
        ? {
            name: user.name,
            username: user.username,
            email: user.email,
            bio: user.bio,
            location: user.location,
            locale: user.locale,
            unitSystem: user.unitSystem,
            profileVisibility: user.profileVisibility,
            avatarUrl: user.avatarUrl,
            socialLinks: {
              website: user.socialWebsite,
              instagram: user.socialInstagram,
              tiktok: user.socialTiktok,
              youtube: user.socialYoutube,
              facebook: user.socialFacebook,
            },
            createdAt: user.createdAt,
          }
        : null,
      consents: consents.map(({ userId: _ignored, ...rest }) => rest),
      data: {
        observations: withoutOwner(userObservations),
        privateHabitats: withoutOwner(habitats),
        communityPosts: withoutOwner(posts),
        postComments: withoutOwner(comments),
        postLikes: withoutOwner(likes),
        smartDeviceConnections: withoutOwner(devices),
        smartDeviceMeasurements: withoutOwner(measurements),
        assistantUsage: withoutOwner(usage),
        speciesIdentificationFeedback: withoutOwner(feedback),
        xpEvents: withoutOwner(xp),
      },
      counts,
    };
  }),

  /**
   * Stellt eigene Inhalte aus einem Backup wieder her. Es werden nie
   * vorhandene Inhalte überschrieben oder gelöscht – nur fehlende ergänzt.
   */
  import: protectedProcedure
    .input(z.object({ backup: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const userId = ctx.user.id;
      const parsed = parseImportableBackup(input.backup);
      if ("error" in parsed) throw new TRPCError({ code: "BAD_REQUEST", message: parsed.error });

      const [mayPublishObservations, mayPublishCommunity] = await Promise.all([
        hasPublishingConsent(db, userId, "observation_publishing"),
        hasPublishingConsent(db, userId, "community_publishing"),
      ]);

      const result = {
        skipped: parsed.skipped,
        observations: { created: 0, existing: 0 },
        privateHabitats: { created: 0, existing: 0 },
        communityPosts: { created: 0, existing: 0 },
        postComments: { created: 0, skipped: 0 },
        postLikes: { created: 0, skipped: 0 },
      };

      // Beobachtungen: Duplikatschutz über clientId.
      if (parsed.observations.length) {
        const existing = await db
          .select({ clientId: observations.clientId })
          .from(observations)
          .where(eq(observations.userId, userId));
        const known = new Set(existing.map(row => row.clientId));
        for (const item of parsed.observations) {
          if (known.has(item.clientId)) {
            result.observations.existing++;
            continue;
          }
          await db.insert(observations).values({
            userId,
            clientId: item.clientId,
            realm: item.realm,
            subject: item.subject,
            scientificName: item.scientificName,
            note: item.note,
            metrics: item.metrics,
            evidenceState: item.evidenceState,
            visibility: item.visibility === "public" && !mayPublishObservations ? "private" : item.visibility,
            syncState: "synced",
            ...(item.createdAt ? { createdAt: new Date(item.createdAt) } : {}),
          });
          known.add(item.clientId);
          result.observations.created++;
        }
      }

      // Private Habitate: Duplikatschutz über Art + Name.
      if (parsed.habitats.length) {
        const existing = await db
          .select({ kind: privateHabitats.kind, name: privateHabitats.name })
          .from(privateHabitats)
          .where(eq(privateHabitats.userId, userId));
        const known = new Set(existing.map(row => `${row.kind}:${row.name}`));
        for (const item of parsed.habitats) {
          const key = `${item.kind}:${item.name}`;
          if (known.has(key)) {
            result.privateHabitats.existing++;
            continue;
          }
          await db.insert(privateHabitats).values({ userId, kind: item.kind, name: item.name, details: item.details });
          known.add(key);
          result.privateHabitats.created++;
        }
      }

      // Community-Beiträge: Duplikatschutz über Inhalt. Wiederhergestellte
      // Beiträge landen immer als Entwurf und folgen der normalen Moderation.
      const postIdMap = new Map<number, number>();
      if (parsed.posts.length) {
        const existing = await db
          .select({ id: communityPosts.id, content: communityPosts.content })
          .from(communityPosts)
          .where(eq(communityPosts.userId, userId));
        const known = new Set(existing.map(row => row.content));
        for (const item of parsed.posts) {
          if (known.has(item.content)) {
            result.communityPosts.existing++;
            if (item.sourceId) {
              const match = existing.find(row => row.content === item.content);
              if (match) postIdMap.set(item.sourceId, match.id);
            }
            continue;
          }
          const visibility = item.visibility === "public" && !mayPublishCommunity ? "private" : item.visibility;
          const inserted = await db.insert(communityPosts).values({ userId, content: item.content, realm: item.realm, visibility, status: "draft" }).$returningId();
          const newId = inserted[0]?.id;
          if (newId && item.sourceId) postIdMap.set(item.sourceId, newId);
          known.add(item.content);
          result.communityPosts.created++;
        }
      }

      // Kommentare und Likes nur zu eigenen, bekannten Beiträgen.
      const targetPostIds = Array.from(new Set([...parsed.comments.map(c => c.sourcePostId), ...parsed.likes.map(l => l.sourcePostId)]));
      const mappedPosts = targetPostIds.filter(id => postIdMap.has(id));
      if (mappedPosts.length) {
        const newPostIds = mappedPosts.map(id => postIdMap.get(id)!);
        const ownPosts = await db
          .select({ id: communityPosts.id })
          .from(communityPosts)
          .where(and(eq(communityPosts.userId, userId), inArray(communityPosts.id, newPostIds)));
        const ownSet = new Set(ownPosts.map(row => row.id));

        const existingComments = newPostIds.length
          ? await db
              .select({ postId: postComments.postId, content: postComments.content })
              .from(postComments)
              .where(and(eq(postComments.userId, userId), inArray(postComments.postId, newPostIds)))
          : [];
        const knownComments = new Set(existingComments.map(row => `${row.postId}:${row.content}`));
        for (const item of parsed.comments) {
          const newId = postIdMap.get(item.sourcePostId);
          if (!newId || !ownSet.has(newId) || knownComments.has(`${newId}:${item.content}`)) {
            result.postComments.skipped++;
            continue;
          }
          await db.insert(postComments).values({ userId, postId: newId, content: item.content, status: item.status });
          knownComments.add(`${newId}:${item.content}`);
          result.postComments.created++;
        }

        const existingLikes = await db
          .select({ postId: postLikes.postId })
          .from(postLikes)
          .where(and(eq(postLikes.userId, userId), inArray(postLikes.postId, newPostIds)));
        const knownLikes = new Set(existingLikes.map(row => row.postId));
        for (const item of parsed.likes) {
          const newId = postIdMap.get(item.sourcePostId);
          if (!newId || !ownSet.has(newId) || knownLikes.has(newId)) {
            result.postLikes.skipped++;
            continue;
          }
          await db.insert(postLikes).values({ userId, postId: newId });
          await db.update(communityPosts).set({ likesCount: (await db.select({ n: count() }).from(postLikes).where(eq(postLikes.postId, newId)))[0]?.n ?? 0 }).where(eq(communityPosts.id, newId));
          knownLikes.add(newId);
          result.postLikes.created++;
        }
      } else {
        result.postComments.skipped += parsed.comments.length;
        result.postLikes.skipped += parsed.likes.length;
      }

      return result;
    }),

  /** Admin: Größenübersicht der Datenbank als Sicherungsstand. */
  adminSummary: adminProcedure.query(async () => {
    const db = await requireDb();
    const [userRows, observationRows, habitatRows, postRows, commentRows, measurementRows, usageRows] = await Promise.all([
      db.select({ n: count() }).from(users),
      db.select({ n: count() }).from(observations),
      db.select({ n: count() }).from(privateHabitats),
      db.select({ n: count() }).from(communityPosts),
      db.select({ n: count() }).from(postComments),
      db.select({ n: count() }).from(smartDeviceMeasurements),
      db.select({ n: count() }).from(assistantUsage),
    ]);
    return {
      generatedAt: new Date().toISOString(),
      tables: {
        users: userRows[0]?.n ?? 0,
        observations: observationRows[0]?.n ?? 0,
        privateHabitats: habitatRows[0]?.n ?? 0,
        communityPosts: postRows[0]?.n ?? 0,
        postComments: commentRows[0]?.n ?? 0,
        smartDeviceMeasurements: measurementRows[0]?.n ?? 0,
        assistantUsage: usageRows[0]?.n ?? 0,
      },
    };
  }),

  /** Admin: Kontenübersicht ohne Login-Identität und Storage-Schlüssel. */
  adminExportUsers: adminProcedure.query(async () => {
    const db = await requireDb();
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        role: users.role,
        status: users.status,
        locale: users.locale,
        createdAt: users.createdAt,
        lastSignedIn: users.lastSignedIn,
      })
      .from(users)
      .orderBy(users.id);
    return { generatedAt: new Date().toISOString(), format: "bwl-admin-users", version: 1, users: rows };
  }),
});
