import express from "express";
import request from "supertest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const root = resolve(import.meta.dirname, "..");

const state = vi.hoisted(() => {
  process.env.GOOGLE_OAUTH_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_OAUTH_REDIRECT_URI = "https://blackwaterleaf.com/api/oauth/google/callback";
  return {
    rows: [] as unknown[][],
    updates: [] as { set: Record<string, unknown>; id: number }[],
    inserts: [] as Record<string, unknown>[],
    createToken: vi.fn(async () => "session-token"),
  };
});

vi.mock("./db", () => ({
  getDb: async () => ({
    select: () => {
      const chain: Record<string, unknown> = {};
      chain.from = () => chain;
      chain.where = () => chain;
      chain.limit = async () => state.rows.shift() ?? [];
      return chain;
    },
    update: () => ({
      set: (set: Record<string, unknown>) => ({
        where: async (condition: { id: number }) => {
          state.updates.push({ set, id: condition.id });
        },
      }),
    }),
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        state.inserts.push(values);
      },
    }),
  }),
}));

vi.mock("./_core/sdk", () => ({
  sdk: { createGoogleSessionToken: state.createToken },
}));

// drizzle eq() conditions carry the bound value; expose it as `id`.
vi.mock("drizzle-orm", async importOriginal => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (column: { name?: string }, value: unknown) => ({ id: Number(value) ?? 0, column }),
  };
});

let app: express.Express;

beforeAll(async () => {
  const { registerGoogleAuthRoutes } = await import("./googleAuth");
  app = express();
  registerGoogleAuthRoutes(app);
});

beforeEach(() => {
  state.rows.length = 0;
  state.updates.length = 0;
  state.inserts.length = 0;
  state.createToken.mockClear();
  vi.unstubAllGlobals();
});

function mockGoogle(userinfo: Record<string, unknown>) {
  vi.stubGlobal("fetch", async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      String(url).includes("token")
        ? { access_token: "at", id_token: "it" }
        : userinfo,
  }));
}

describe("Google login without Manus", () => {
  it("starts the consent redirect with a one-time state cookie", async () => {
    const res = await request(app).get("/api/oauth/google/start");
    expect(res.status).toBe(302);
    const location = new URL(res.headers.location);
    expect(location.host).toBe("accounts.google.com");
    expect(location.searchParams.get("client_id")).toBe("test-client-id");
    expect(location.searchParams.get("redirect_uri")).toBe("https://blackwaterleaf.com/api/oauth/google/callback");
    expect(location.searchParams.get("scope")).toBe("openid email profile");
    const cookie = (res.headers["set-cookie"] as unknown as string[]).find(c => c.startsWith("__Host-oauth_state="));
    expect(cookie).toBeDefined();
    expect(location.searchParams.get("state")).toBe(cookie!.split(";")[0].split("=")[1]);
  });

  it("rejects a callback whose state does not match the cookie", async () => {
    const res = await request(app)
      .get("/api/oauth/google/callback?code=c&state=forged")
      .set("Cookie", "__Host-oauth_state=real");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/login?google_error=state");
  });

  it("links an existing account by e-mail and issues a session", async () => {
    mockGoogle({ sub: "1234", email: "Tim@Example.com", email_verified: true, name: "Tim" });
    state.rows.push([]); // no account with google_<sub> yet
    state.rows.push([{ id: 42, openId: "manus_old", email: "tim@example.com", name: "Tim", status: "active", loginMethod: "google" }]);
    const res = await request(app)
      .get("/api/oauth/google/callback?code=c&state=n1")
      .set("Cookie", "__Host-oauth_state=n1");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/profile");
    expect(state.updates[0]).toEqual({ set: expect.objectContaining({ openId: "google_1234", loginMethod: "google" }), id: 42 });
    expect(state.createToken).toHaveBeenCalledWith("google_1234", expect.objectContaining({ name: "Tim" }));
    const cookies = res.headers["set-cookie"] as unknown as string[];
    expect(cookies.some(c => c.startsWith("app_session_id=session-token"))).toBe(true);
    expect(cookies.some(c => c.startsWith("__Host-oauth_state=;") || c.includes("__Host-oauth_state=;"))).toBe(true);
  });

  it("refuses unverified Google e-mail addresses", async () => {
    mockGoogle({ sub: "1234", email: "x@example.com", email_verified: false });
    const res = await request(app)
      .get("/api/oauth/google/callback?code=c&state=n1")
      .set("Cookie", "__Host-oauth_state=n1");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/login?google_error=email");
    expect(state.createToken).not.toHaveBeenCalled();
  });
});

describe("Manus login removed", () => {
  it("does not use the Manus portal or callback anymore", () => {
    const index = readFileSync(resolve(root, "server/_core/index.ts"), "utf8");
    const helper = readFileSync(resolve(root, "client/src/const.ts"), "utf8");
    const accountAccess = readFileSync(resolve(root, "client/src/pages/AccountAccess.tsx"), "utf8");
    expect(index).toContain("registerGoogleAuthRoutes(app)");
    expect(index).not.toMatch(/registerOAuthRoutes\(app\);/);
    expect(index).toContain('app.all("/api/oauth/callback"');
    expect(index).toContain("status(410)");
    expect(helper).not.toContain("VITE_OAUTH_PORTAL_URL");
    expect(helper).toContain("export const startLogin");
    expect(helper).toContain('"/login"');
    expect(helper).toContain("/api/oauth/google/start");
    expect(helper).toContain("safeReturnTo");
    expect(accountAccess).toContain("Mit Google anmelden");
    expect(accountAccess).toContain("googleStartUrl(returnTo)");
    expect(accountAccess).not.toMatch(/mit manus anmelden/i);
  });
});
