import { boolean, index, int, mysqlEnum, mysqlTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { communityPosts, observations, users } from "./schema";

/**
 * Query mappings for existing production tables: notifications,
 * notification_preferences, direct_conversations, direct_messages and user_blocks.
 * These tables and the named indexes already exist; this module is not a migration
 * and must not be used to generate or execute DDL as part of this repair.
 * IDs for observation responses, feedback and partner inquiries deliberately stay
 * plain nullable integers: their table modules are not part of this backend.
 */
export const notifications = mysqlTable(
  "notifications",
  {
    id: int("id").autoincrement().primaryKey(),
    recipientId: int("recipientId").notNull().references(() => users.id),
    actorId: int("actorId").notNull().references(() => users.id),
    type: mysqlEnum("type", ["comment", "like", "report", "moderation", "feedback", "partner_inquiry", "system", "message"]).notNull(),
    postId: int("postId").references(() => communityPosts.id),
    commentId: int("commentId"),
    observationId: int("observationId").references(() => observations.id, { onDelete: "cascade" }),
    observationResponseId: int("observationResponseId"),
    feedbackId: int("feedbackId"),
    partnerInquiryId: int("partnerInquiryId"),
    message: varchar("message", { length: 255 }).notNull(),
    readAt: timestamp("readAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("notifications_recipient_created_idx").on(table.recipientId, table.createdAt),
    index("notifications_recipient_read_idx").on(table.recipientId, table.readAt),
  ],
);

export const notificationPreferences = mysqlTable(
  "notification_preferences",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id),
    community: boolean("community").default(true).notNull(),
    messages: boolean("messages").default(true).notNull(),
    moderation: boolean("moderation").default(true).notNull(),
    system: boolean("system").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [uniqueIndex("notification_preferences_user_unique").on(table.userId)],
);

/** Private two-member conversation; participant ordering is normalized by the router. */
export const directConversations = mysqlTable(
  "direct_conversations",
  {
    id: int("id").autoincrement().primaryKey(),
    participantOneId: int("participantOneId").notNull().references(() => users.id),
    participantTwoId: int("participantTwoId").notNull().references(() => users.id),
    lastMessageAt: timestamp("lastMessageAt").defaultNow().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("direct_conversations_participants_unique").on(table.participantOneId, table.participantTwoId),
    index("direct_conversations_participant_one_updated_idx").on(table.participantOneId, table.updatedAt),
    index("direct_conversations_participant_two_updated_idx").on(table.participantTwoId, table.updatedAt),
  ],
);

/** Private messages; visibility and read state are server-controlled. */
export const directMessages = mysqlTable(
  "direct_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversationId").notNull().references(() => directConversations.id, { onDelete: "cascade" }),
    senderId: int("senderId").notNull().references(() => users.id),
    content: varchar("content", { length: 2_000 }).notNull(),
    status: mysqlEnum("status", ["visible", "removed"]).default("visible").notNull(),
    readAt: timestamp("readAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("direct_messages_conversation_created_idx").on(table.conversationId, table.createdAt),
    index("direct_messages_conversation_read_idx").on(table.conversationId, table.readAt),
    index("direct_messages_sender_created_idx").on(table.senderId, table.createdAt),
  ],
);

export const userBlocks = mysqlTable(
  "user_blocks",
  {
    id: int("id").autoincrement().primaryKey(),
    blockerId: int("blockerId").notNull().references(() => users.id),
    blockedId: int("blockedId").notNull().references(() => users.id),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    uniqueIndex("user_blocks_pair_unique").on(table.blockerId, table.blockedId),
    index("user_blocks_blocked_idx").on(table.blockedId, table.createdAt),
  ],
);
