import type { Message } from "./_core/llm";

/**
 * Transport from blackwaterleaf.com (nature app) to BlackWaterLeaf Studio.
 * Requests are authenticated with a Studio API token (scope ai:chat) and are answered by the
 * IONOS AI Model Hub (Frankfurt). Images require Kimi on the Studio side.
 *
 * Configuration (server env, never in the repository):
 *   BWL_AI_STUDIO_URL=https://blackwaterleaf-studio.com
 *   BWL_AI_TOKEN=bwl_live_...
 *   BWL_AI_ENABLED=true        (release switch; the assistant stays hidden while this is not "true")
 *   BWL_AI_MODEL=...           (optional, must be on the Studio allowlist)
 */

export type StudioAiTask = "chat" | "plant" | "aquarium" | "feedback";

export type StudioAiConfig = { url: string; token: string; model: string | null };

const TOKEN_PATTERN = /^bwl_live_[A-Za-z0-9_-]{43}$/;
const REQUEST_TIMEOUT_MS = 60_000;

export function getStudioAiConfig(): StudioAiConfig | null {
  const url = (process.env.BWL_AI_STUDIO_URL ?? "").trim().replace(/\/+$/, "");
  const token = (process.env.BWL_AI_TOKEN ?? "").trim();
  if (!url || !TOKEN_PATTERN.test(token)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  } catch {
    return null;
  }
  const model = (process.env.BWL_AI_MODEL ?? "").trim() || null;
  return { url, token, model };
}

export function isStudioAiConfigured() {
  return getStudioAiConfig() !== null;
}

/** The assistant is only released to visitors after an explicit go from the owner. */
export function isStudioAiLiveEnabled() {
  return process.env.BWL_AI_ENABLED === "true";
}

type StudioPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

function toStudioMessages(messages: Message[]) {
  return messages.map(message => {
    if (message.role !== "system" && message.role !== "user" && message.role !== "assistant") {
      throw new Error("STUDIO_AI_UNSUPPORTED_ROLE");
    }
    if (typeof message.content === "string") return { role: message.role, content: message.content };
    const parts: StudioPart[] = [];
    for (const part of Array.isArray(message.content) ? message.content : [message.content]) {
      if (typeof part === "string") { parts.push({ type: "text", text: part }); continue; }
      if (part.type === "text") parts.push({ type: "text", text: part.text });
      else if (part.type === "image_url") parts.push({ type: "image_url", image_url: { url: part.image_url.url } });
      else throw new Error("STUDIO_AI_UNSUPPORTED_CONTENT");
    }
    return { role: message.role, content: parts };
  });
}

export type StudioAiResult = { text: string; model: string; provider: string };

export async function callStudioAi(params: {
  task: StudioAiTask;
  messages: Message[];
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
}): Promise<StudioAiResult> {
  const config = getStudioAiConfig();
  if (!config) throw new Error("STUDIO_AI_NOT_CONFIGURED");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("STUDIO_AI_TIMEOUT")), REQUEST_TIMEOUT_MS);
  const signal = params.signal ? AbortSignal.any([params.signal, controller.signal]) : controller.signal;
  try {
    const response = await fetch(`${config.url}/api/v1/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.token}` },
      body: JSON.stringify({
        task: params.task,
        messages: toStudioMessages(params.messages),
        ...(params.maxTokens ? { maxTokens: params.maxTokens } : {}),
        ...(params.jsonMode ? { responseFormat: "json_object" } : {}),
        ...(config.model ? { model: config.model } : {}),
      }),
      signal,
    });
    if (!response.ok) throw new Error(`STUDIO_AI_HTTP_${response.status}`);
    const body = (await response.json()) as { data?: { text?: unknown; model?: unknown; provider?: unknown } };
    const text = typeof body.data?.text === "string" ? body.data.text.trim() : "";
    if (!text) throw new Error("STUDIO_AI_EMPTY_RESPONSE");
    return {
      text,
      model: typeof body.data?.model === "string" ? body.data.model : "studio-ai",
      provider: typeof body.data?.provider === "string" ? body.data.provider : "studio",
    };
  } finally {
    clearTimeout(timeout);
  }
}
