import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { directConversations, directMessages, notificationPreferences, notifications, userBlocks } from "../drizzle/messaging";

// Column and index names checked read-only on the existing Production database
// on 2026-12-21. These tests never connect to a database or generate migrations.
const tables = [
  { table: notifications, name: "notifications", columns: ["id", "recipientId", "actorId", "type", "postId", "commentId", "observationId", "observationResponseId", "feedbackId", "partnerInquiryId", "message", "readAt", "createdAt"] },
  { table: notificationPreferences, name: "notification_preferences", columns: ["id", "userId", "community", "messages", "moderation", "system", "createdAt", "updatedAt"] },
  { table: directConversations, name: "direct_conversations", columns: ["id", "participantOneId", "participantTwoId", "lastMessageAt", "createdAt", "updatedAt"] },
  { table: directMessages, name: "direct_messages", columns: ["id", "conversationId", "senderId", "content", "status", "readAt", "createdAt", "updatedAt"] },
  { table: userBlocks, name: "user_blocks", columns: ["id", "blockerId", "blockedId", "createdAt"] },
];

describe("existing messaging schema mapping", () => {
  it.each(tables)("maps $name to its existing SQL columns", ({ table, name, columns }) => {
    const config = getTableConfig(table);
    expect(config.name).toBe(name);
    expect(config.columns.map(column => column.name).sort()).toEqual([...columns].sort());
  });

  it("uses exactly the existing notification and message enum values", () => {
    expect(notifications.type.enumValues).toEqual(["comment", "like", "report", "moderation", "feedback", "partner_inquiry", "system", "message"]);
    expect(directMessages.status.enumValues).toEqual(["visible", "removed"]);
  });

  it("preserves the unique normalized conversation participant pair", () => {
    const index = getTableConfig(directConversations).indexes.find(item => item.config.name === "direct_conversations_participants_unique");
    expect(index?.config.unique).toBe(true);
    expect(index?.config.columns.map(column => "name" in column ? column.name : null)).toEqual(["participantOneId", "participantTwoId"]);
  });

  it("preserves private unread and block lookup indices", () => {
    expect(getTableConfig(notifications).indexes.map(item => item.config.name)).toContain("notifications_recipient_read_idx");
    expect(getTableConfig(directMessages).indexes.map(item => item.config.name)).toContain("direct_messages_conversation_read_idx");
    expect(getTableConfig(userBlocks).indexes.map(item => item.config.name)).toContain("user_blocks_pair_unique");
  });
});
