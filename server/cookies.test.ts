import { describe, expect, it } from "vitest";
import type { Request } from "express";
import { getSessionCookieOptions } from "./_core/cookies";

const req = (protocol: string, headers: Record<string, string> = {}) => ({ protocol, headers } as unknown as Request);

describe("session cookie options", () => {
  it("uses SameSite=Lax with Secure behind the reverse proxy even without x-forwarded-proto", () => {
    expect(getSessionCookieOptions(req("http"))).toEqual({ httpOnly: true, path: "/", sameSite: "lax", secure: false });
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect(getSessionCookieOptions(req("http")).secure).toBe(true);
    } finally {
      process.env.NODE_ENV = previous;
    }
    expect(getSessionCookieOptions(req("http", { "x-forwarded-proto": "https" })).secure).toBe(true);
  });
});
