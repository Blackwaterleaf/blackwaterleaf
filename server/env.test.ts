import { describe, expect, it } from "vitest";
import {
  assertProductionRuntimeConfiguration,
  ENV,
  getConfiguredLlmProvider,
} from "./_core/env";

describe("production runtime configuration", () => {
  it("prefers the explicitly configured Studio provider", () => {
    const provider = getConfiguredLlmProvider({
      ...ENV,
      studioApiUrl: "https://studio.example.test",
      studioApiKey: "studio-key",
      studioModel: "mistral-large",
      forgeApiUrl: "https://forge.example.test",
      forgeApiKey: "forge-key",
    });
    expect(provider).toEqual({
      provider: "studio",
      apiUrl: "https://studio.example.test",
      apiKey: "studio-key",
      model: "mistral-large",
    });
  });

  it("keeps Forge as an explicit compatibility fallback", () => {
    const provider = getConfiguredLlmProvider({
      ...ENV,
      studioApiUrl: "",
      studioApiKey: "",
      forgeApiUrl: "https://forge.example.test",
      forgeApiKey: "forge-key",
    });
    expect(provider?.provider).toBe("forge");
  });

  it("does not require production secrets during development", () => {
    expect(() => assertProductionRuntimeConfiguration({ NODE_ENV: "development" })).not.toThrow();
  });

  it("rejects missing production identity and session secrets", () => {
    expect(() => assertProductionRuntimeConfiguration({ NODE_ENV: "production" })).toThrow(
      "Production runtime requires: VITE_APP_ID, JWT_SECRET",
    );
  });

  it("rejects short production session secrets", () => {
    expect(() => assertProductionRuntimeConfiguration({ NODE_ENV: "production", VITE_APP_ID: "bwl", JWT_SECRET: "too-short" })).toThrow(
      "JWT_SECRET must be at least 32 characters",
    );
  });

  it("accepts a complete production configuration", () => {
    expect(() => assertProductionRuntimeConfiguration({ NODE_ENV: "production", VITE_APP_ID: "bwl", JWT_SECRET: "a".repeat(32) })).not.toThrow();
  });

  it("rejects IONOS self-hosted auth without Google sign-in credentials", () => {
    expect(() => assertProductionRuntimeConfiguration({
      NODE_ENV: "production",
      BWL_SELF_HOSTED_AUTH_ONLY: "true",
      JWT_SECRET: "a".repeat(32),
    })).toThrow("GOOGLE_OAUTH_CLIENT_ID");
  });

  it("accepts IONOS self-hosted auth without Manus app identity when Google sign-in is configured", () => {
    expect(() => assertProductionRuntimeConfiguration({
      NODE_ENV: "production",
      BWL_SELF_HOSTED_AUTH_ONLY: "true",
      JWT_SECRET: "a".repeat(32),
      GOOGLE_OAUTH_CLIENT_ID: "client-id.apps.googleusercontent.com",
      GOOGLE_OAUTH_CLIENT_SECRET: "secret",
      GOOGLE_OAUTH_REDIRECT_URI: "https://blackwaterleaf.com/api/oauth/google/callback",
    })).not.toThrow();
  });
});
