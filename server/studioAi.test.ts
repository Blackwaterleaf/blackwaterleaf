import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callStudioAi, getStudioAiConfig, isStudioAiLiveEnabled } from "./studioAi";
import { getAssistantReadiness } from "./assistantReadiness";

const db = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock("./db", () => ({ getDb: vi.fn(async () => db) }));

const TOKEN = `bwl_live_${"C".repeat(43)}`;

beforeEach(() => {
  vi.stubEnv("BWL_AI_STUDIO_URL", "https://blackwaterleaf-studio.com/");
  vi.stubEnv("BWL_AI_TOKEN", TOKEN);
  vi.stubEnv("BWL_AI_ENABLED", "");
  vi.stubEnv("BWL_AI_MODEL", "");
  db.select.mockReturnValue({ from: () => ({ limit: async () => [] }) });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("studioAi config", () => {
  it("accepts only https URLs and well-formed Studio tokens", () => {
    expect(getStudioAiConfig()).toEqual({ url: "https://blackwaterleaf-studio.com", token: TOKEN, model: null });
    vi.stubEnv("BWL_AI_STUDIO_URL", "http://blackwaterleaf-studio.com");
    expect(getStudioAiConfig()).toBeNull();
    vi.stubEnv("BWL_AI_STUDIO_URL", "https://blackwaterleaf-studio.com");
    vi.stubEnv("BWL_AI_TOKEN", "short");
    expect(getStudioAiConfig()).toBeNull();
  });

  it("keeps the live switch off until BWL_AI_ENABLED is true", () => {
    expect(isStudioAiLiveEnabled()).toBe(false);
    vi.stubEnv("BWL_AI_ENABLED", "true");
    expect(isStudioAiLiveEnabled()).toBe(true);
  });
});

describe("callStudioAi", () => {
  it("posts OpenAI-style messages with the bearer token and returns the answer", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { text: "Antwort", model: "Qwen/Qwen3.5-9B", provider: "ionos-model-hub" } }), { status: 200 }));
    const result = await callStudioAi({ task: "chat", maxTokens: 700, messages: [{ role: "user", content: "Hallo" }] });
    expect(result).toEqual({ text: "Antwort", model: "Qwen/Qwen3.5-9B", provider: "ionos-model-hub" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blackwaterleaf-studio.com/api/v1/ai/chat");
    expect((init as RequestInit).headers).toMatchObject({ authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ task: "chat", messages: [{ role: "user", content: "Hallo" }], maxTokens: 700 });
  });

  it("converts image parts without leaking unsupported fields", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { text: "{\"candidates\":[]}" } }), { status: 200 }));
    await callStudioAi({ task: "plant", jsonMode: true, messages: [{ role: "user", content: [{ type: "text", text: "Welche Pflanze?" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA", detail: "high" } }] }] });
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body.responseFormat).toBe("json_object");
    expect(body.messages[0].content[1]).toEqual({ type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } });
  });

  it("fails closed on upstream errors and empty answers", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));
    await expect(callStudioAi({ task: "chat", messages: [{ role: "user", content: "Hi" }] })).rejects.toThrow("STUDIO_AI_HTTP_503");
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { text: "   " } }), { status: 200 }));
    await expect(callStudioAi({ task: "chat", messages: [{ role: "user", content: "Hi" }] })).rejects.toThrow("STUDIO_AI_EMPTY_RESPONSE");
  });
});

describe("assistant readiness with Studio provider", () => {
  it("stays hidden for visitors while the release switch is off", async () => {
    await expect(getAssistantReadiness()).resolves.toEqual({ state: "disabled_by_policy", reason: "pending_provider_approval" });
  });

  it("becomes available after the owner release once the audit tables exist", async () => {
    vi.stubEnv("BWL_AI_ENABLED", "true");
    await expect(getAssistantReadiness()).resolves.toEqual({ state: "available", reason: "available" });
  });
});
