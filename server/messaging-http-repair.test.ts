import express from "express";
import request from "supertest";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

// No real database, credentials or production server are used by these tests.
vi.mock("./db", async importOriginal => ({
  ...(await importOriginal<typeof import("./db")>()),
  getDb: vi.fn(async () => null),
}));
import { appRouter } from "./routers";

const now = new Date("2026-12-21T00:00:00Z");
const fixtureUser = {
  id: 700001, openId: "isolated-http-fixture", name: "HTTP fixture", username: "fixture",
  email: null, loginMethod: "local", role: "user", status: "active", locale: "de",
  unitSystem: "metric", profileVisibility: "private", avatarUrl: null, avatarStorageKey: null,
  bio: null, location: null, socialInstagram: null, socialTiktok: null, socialYoutube: null,
  socialFacebook: null, socialWebsite: null, createdAt: now, updatedAt: now, lastSignedIn: now,
} satisfies NonNullable<TrpcContext["user"]>;

const cases = [
  { path: "notifications.unreadCount", method: "get", input: null },
  { path: "notifications.feed", method: "get", input: null },
  { path: "notifications.feedPage", method: "get", input: { limit: 20 } },
  { path: "notifications.markRead", method: "post", input: {} },
  { path: "messages.unreadCount", method: "get", input: null },
  { path: "messages.conversations", method: "get", input: null },
  { path: "messages.messages", method: "get", input: { conversationId: 1, limit: 20 } },
  { path: "messages.start", method: "post", input: { recipientId: 700002, content: "Hallo" } },
  { path: "messages.send", method: "post", input: { conversationId: 1, content: "Hallo" } },
  { path: "messages.markRead", method: "post", input: { conversationId: 1 } },
] as const;

function testApp(user: TrpcContext["user"]) {
  const app = express();
  app.use(express.json());
  app.use("/api/trpc", createExpressMiddleware({
    router: appRouter,
    createContext: ({ req, res }) => ({ req, res, user }),
  }));
  return app;
}

async function callHttp(user: TrpcContext["user"], item: typeof cases[number]) {
  const app = testApp(user);
  const endpoint = `/api/trpc/${item.path}`;
  return item.method === "get"
    ? request(app).get(endpoint).query(item.input === null ? {} : { input: JSON.stringify({ json: item.input }) })
    : request(app).post(endpoint).send({ json: item.input });
}

beforeEach(() => vi.clearAllMocks());

describe("restored messaging HTTP routes", () => {
  it.each(cases)("$path exists and rejects anonymous access with 401, not 404", async item => {
    const response = await callHttp(null, item);
    expect(response.status).toBe(401);
    expect(response.body.error.json.data.code).toBe("UNAUTHORIZED");
    expect(response.body.error.json.data.path).toBe(item.path);
  });

  it.each(cases)("$path rejects suspended accounts before data access", async item => {
    const response = await callHttp({ ...fixtureUser, status: "suspended" }, item);
    expect(response.status).toBe(403);
    expect(response.body.error.json.data.code).toBe("FORBIDDEN");
  });

  it.each(cases)("$path reports unavailable database instead of fabricated success", async item => {
    const response = await callHttp(fixtureUser, item);
    expect(response.status).toBe(503);
    expect(response.body.error.json.data.code).toBe("SERVICE_UNAVAILABLE");
    expect(response.body.error.json.message).toBe("database_unavailable");
  });

  it("rejects invalid notification pagination input with 400", async () => {
    const response = await request(testApp(fixtureUser)).get("/api/trpc/notifications.feedPage")
      .query({ input: JSON.stringify({ json: { limit: 0 } }) });
    expect(response.status).toBe(400);
    expect(response.body.error.json.data.code).toBe("BAD_REQUEST");
  });

  it("keeps the normal not-found response for genuinely unknown routes", async () => {
    const response = await request(testApp(null)).get("/api/trpc/notARealRouter.notARealProcedure");
    expect(response.status).toBe(404);
  });
});
