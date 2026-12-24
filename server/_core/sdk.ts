import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";
import { isSessionPayloadBoundToApp } from "../security";

/**
 * BlackWaterLeaf session handling.
 * Only two login providers are supported: "local" (e-mail + password) and
 * "google" (Google Sign-In directly against Google, see server/googleAuth.ts).
 * Legacy Manus portal sessions ("manus" / no provider) are rejected on purpose.
 */
export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
  provider?: "manus" | "local" | "google";
};

type SessionProvider = "manus" | "local" | "google";

class SDKServer {
  private parseCookies(cookieHeader: string | undefined) {
    if (!cookieHeader) {
      return new Map<string, string>();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }

  private getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }

  /** Creates a BlackWaterLeaf-local account session (e-mail + password). */
  async createLocalSessionToken(
    openId: string,
    options: { expiresInMs?: number; name?: string } = {},
  ): Promise<string> {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || "",
        provider: "local",
      },
      options,
    );
  }

  /** Creates a session for a BlackWaterLeaf account signed in with Google directly. */
  async createGoogleSessionToken(
    openId: string,
    options: { expiresInMs?: number; name?: string } = {},
  ): Promise<string> {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || "",
        provider: "google",
      },
      options,
    );
  }

  async signSession(
    payload: SessionPayload,
    options: { expiresInMs?: number } = {},
  ): Promise<string> {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      // verifySession requires a non-empty name; accounts without a display name
      // (Google without name, anonymised profiles) still need a valid session.
      name: payload.name?.trim() || "Mitglied",
      provider: payload.provider ?? "manus",
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt()
      .setExpirationTime(expirationSeconds)
      .sign(secretKey);
  }

  async verifySession(
    cookieValue: string | undefined | null,
  ): Promise<{ openId: string; appId: string; name: string; provider: SessionProvider; issuedAt: number | null } | null> {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"],
      });
      const { openId, appId, name, provider, iat } = payload as Record<string, unknown>;
      const sessionPayload = { openId, appId, name };
      if (!isSessionPayloadBoundToApp(sessionPayload, ENV.appId)) {
        console.warn("[Auth] Session payload is incomplete or belongs to a different application");
        return null;
      }
      const resolvedProvider: SessionProvider =
        provider === "local" ? "local" : provider === "google" ? "google" : "manus";
      if (resolvedProvider === "manus") {
        // Legacy Manus portal sessions are no longer accepted; users sign in again.
        console.warn("[Auth] Legacy Manus session rejected");
        return null;
      }
      return {
        openId: sessionPayload.openId,
        appId: sessionPayload.appId,
        name: sessionPayload.name,
        provider: resolvedProvider,
        issuedAt: typeof iat === "number" ? iat * 1_000 : null,
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }

  async authenticateRequest(req: Request): Promise<AuthenticatedUser> {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }

    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }

    const user = await db.getUserByOpenId(session.openId);
    if (!user) {
      throw ForbiddenError("Session user not found");
    }

    // Deleted, suspended and banned accounts end on every device immediately,
    // regardless of when the session token was issued.
    if (user.status !== "active") {
      throw ForbiddenError("Account is not active");
    }

    if (session.provider === "local") {
      if (user.loginMethod !== "local") throw ForbiddenError("Local session not permitted for this account");
      const credential = await db.getLocalCredentialByUserId(user.id);
      if (!credential?.emailVerifiedAt || (session.issuedAt !== null && session.issuedAt < credential.passwordChangedAt.getTime())) {
        throw ForbiddenError("Local session expired");
      }
    }

    if (session.provider === "google") {
      if (user.loginMethod !== "google") throw ForbiddenError("Google session not permitted for this account");
    }

    await db.upsertUser({
      openId: user.openId,
      lastSignedIn: new Date(),
    });

    return user;
  }
}

export type AuthenticatedUser = User;

export const sdk = new SDKServer();
