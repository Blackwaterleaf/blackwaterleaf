/**
 * BlackWaterLeaf login with Google (direct, without the Manus OAuth portal).
 *
 * Flow:
 *   GET /api/oauth/google/start    -> redirect to Google consent (state = one-time nonce cookie)
 *   GET /api/oauth/google/callback -> exchange code, read verified e-mail, link or create account
 *
 * Existing accounts (e.g. created earlier through the Manus login) are matched
 * by e-mail address so that observations, collections and favourites stay with
 * the user. Only Google accounts with a verified e-mail address are accepted.
 */
import { COOKIE_NAME, OAUTH_STATE_COOKIE } from "@shared/const";
import { safeReturnTo } from "../shared/returnTo";
import { parse as parseCookieHeader } from "cookie";
import { randomBytes } from "crypto";
import { eq, sql } from "drizzle-orm";
import type { Express, Request, Response } from "express";
import { users } from "../drizzle/schema";
import { getDb } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { sdk } from "./_core/sdk";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const SESSION_MS = 30 * 24 * 60 * 60 * 1_000;
const STATE_MS = 10 * 60 * 1_000;

export function isGoogleLoginConfigured(): boolean {
  return Boolean(ENV.googleClientId && ENV.googleClientSecret && ENV.googleRedirectUri);
}

function queryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function fail(res: Response, reason: string) {
  res.redirect(302, `/login?google_error=${encodeURIComponent(reason)}`);
}

type GoogleUserInfo = {
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
};

async function fetchJson(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  return (await response.json()) as Record<string, unknown>;
}

export function registerGoogleAuthRoutes(app: Express) {
  app.get("/api/oauth/google/start", (req: Request, res: Response) => {
    if (!isGoogleLoginConfigured()) {
      res.status(503).type("text/plain").send("Google-Anmeldung ist noch nicht eingerichtet.");
      return;
    }
    const nonce = randomBytes(32).toString("hex");
    const returnTo = safeReturnTo(queryParam(req, "returnTo"));
    // "<nonce>|<encoded return path>"; the nonce part stays unchanged.
    res.cookie(OAUTH_STATE_COOKIE, returnTo ? `${nonce}|${encodeURIComponent(returnTo)}` : nonce, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: STATE_MS,
    });
    const url = new URL(GOOGLE_AUTH_URL);
    url.searchParams.set("client_id", ENV.googleClientId);
    url.searchParams.set("redirect_uri", ENV.googleRedirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", nonce);
    url.searchParams.set("prompt", "select_account");
    res.redirect(302, url.toString());
  });

  app.get("/api/oauth/google/callback", async (req: Request, res: Response) => {
    if (!isGoogleLoginConfigured()) {
      res.status(503).type("text/plain").send("Google-Anmeldung ist noch nicht eingerichtet.");
      return;
    }
    if (queryParam(req, "error")) {
      fail(res, "cancelled");
      return;
    }
    const code = queryParam(req, "code");
    const state = queryParam(req, "state");
    const stateCookie = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    const [expectedNonce, encodedReturnTo] = (stateCookie ?? "").split("|");
    if (!code || !state || !expectedNonce || state !== expectedNonce) {
      fail(res, "state");
      return;
    }
    const returnTo = encodedReturnTo ? safeReturnTo(decodeURIComponent(encodedReturnTo)) : null;
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "lax" });

    try {
      const tokens = await fetchJson(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: ENV.googleClientId,
          client_secret: ENV.googleClientSecret,
          redirect_uri: ENV.googleRedirectUri,
          grant_type: "authorization_code",
        }).toString(),
      });
      const accessToken = typeof tokens.access_token === "string" ? tokens.access_token : "";
      if (!accessToken) throw new Error("access token missing");

      const info = (await fetchJson(GOOGLE_USERINFO_URL, {
        headers: { authorization: `Bearer ${accessToken}` },
      })) as GoogleUserInfo;

      const verified = info.email_verified === true || info.email_verified === "true";
      if (!info.sub || !info.email || !verified) {
        fail(res, "email");
        return;
      }

      const db = await getDb();
      if (!db) {
        fail(res, "database");
        return;
      }

      const openId = `google_${info.sub}`.slice(0, 64);
      const email = info.email.trim();
      let user = (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0];

      if (!user) {
        const matching = await db
          .select()
          .from(users)
          .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
          .limit(2);
        if (matching.length > 1) {
          fail(res, "conflict");
          return;
        }
        if (matching[0]) {
          // Existing account (e.g. from the former Manus login): keep all data.
          await db
            .update(users)
            .set({ openId, loginMethod: "google", lastSignedIn: new Date() })
            .where(eq(users.id, matching[0].id));
          user = { ...matching[0], openId, loginMethod: "google" };
        } else {
          await db.insert(users).values({ openId, name: info.name ?? null, email, loginMethod: "google" });
          user = (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0];
        }
      }

      if (!user || user.status !== "active") {
        fail(res, "inactive");
        return;
      }

      const now = new Date();
      await db.update(users).set({ lastSignedIn: now, loginMethod: "google" }).where(eq(users.id, user.id));
      const sessionToken = await sdk.createGoogleSessionToken(user.openId, {
        name: user.name ?? "",
        expiresInMs: SESSION_MS,
      });
      res.cookie(COOKIE_NAME, sessionToken, { ...getSessionCookieOptions(req), maxAge: SESSION_MS });
      res.redirect(302, returnTo ?? "/profile");
    } catch (error) {
      console.error("[GoogleAuth] Callback failed", String(error));
      fail(res, "failed");
    }
  });
}
