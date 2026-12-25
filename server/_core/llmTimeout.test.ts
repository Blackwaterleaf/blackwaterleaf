import { describe, expect, it, vi } from "vitest";
import { LlmTimeoutError, LLM_REQUEST_TIMEOUT_MS, withLlmRequestTimeout } from "./llm";

describe("withLlmRequestTimeout", () => {
  it("uses a 60 second hard deadline by default", () => {
    expect(LLM_REQUEST_TIMEOUT_MS).toBe(60_000);
  });

  it("returns the result when the request finishes in time", async () => {
    let aborted = false;
    const result = await withLlmRequestTimeout(async signal => {
      signal.addEventListener("abort", () => {
        aborted = true;
      });
      return "ok";
    }, 1_000);
    expect(result).toBe("ok");
    expect(aborted).toBe(false);
  });

  it("rejects with LlmTimeoutError and aborts the signal when the deadline passes", async () => {
    const pending = withLlmRequestTimeout(
      signal =>
        new Promise<never>((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
      20
    );
    await expect(pending).rejects.toBeInstanceOf(LlmTimeoutError);
  });

  it("passes non-timeout errors through unchanged", async () => {
    const failure = new Error("upstream 500");
    await expect(
      withLlmRequestTimeout(async () => {
        throw failure;
      }, 1_000)
    ).rejects.toBe(failure);
  });

  it("aborts a hanging fetch-style request through the provided signal", async () => {
    const hangingFetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })
    );
    const run = withLlmRequestTimeout(signal => hangingFetch("/v1/chat/completions", { signal }), 20);
    await expect(run).rejects.toBeInstanceOf(LlmTimeoutError);
    expect(hangingFetch).toHaveBeenCalledTimes(1);
    expect(hangingFetch.mock.calls[0][1].signal?.aborted).toBe(true);
  });
});
