export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  studioApiUrl: process.env.BWL_STUDIO_API_URL ?? "",
  studioApiKey: process.env.BWL_STUDIO_API_KEY ?? "",
  studioModel: process.env.BWL_STUDIO_MODEL ?? "",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_OAUTH_REDIRECT_URI ?? "",
};

export type LlmProvider = "studio" | "forge";

/** Studio is preferred; Forge remains an explicit compatibility fallback. */
export function getConfiguredLlmProvider(env: typeof ENV = ENV): {
  provider: LlmProvider;
  apiUrl: string;
  apiKey: string;
  model: string;
} | null {
  if (env.studioApiUrl.trim() && env.studioApiKey.trim()) {
    return {
      provider: "studio",
      apiUrl: env.studioApiUrl.trim(),
      apiKey: env.studioApiKey,
      model: env.studioModel.trim(),
    };
  }
  if (env.forgeApiKey.trim()) {
    return {
      provider: "forge",
      apiUrl: env.forgeApiUrl.trim(),
      apiKey: env.forgeApiKey,
      model: "",
    };
  }
  return null;
}

export function assertProductionRuntimeConfiguration(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") return;

  const selfHostedAuthOnly = env.BWL_SELF_HOSTED_AUTH_ONLY === "true";
  const requiredKeys = selfHostedAuthOnly
    ? ["JWT_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URI"]
    : ["VITE_APP_ID", "JWT_SECRET"];
  const missing = requiredKeys.filter(key => !env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Production runtime requires: ${missing.join(", ")}`);
  }

  if ((env.JWT_SECRET ?? "").length < 32) {
    throw new Error("Production runtime JWT_SECRET must be at least 32 characters");
  }
}
