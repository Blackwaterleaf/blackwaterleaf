import { describe, expect, it } from "vitest";
import type { TrpcContext } from "./context";
import { assistantProcedure, localAuthProcedure, router } from "./trpc";

function anonymousContext(ip: string): TrpcContext {
  return {
    user: null,
    req: { ip, headers: {}, socket: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function userContext(id: number): TrpcContext {
  return {
    user: {
      id,
      openId: `u_${id}`,
      name: "Test",
      email: `u${id}@example.test`,
      role: "user",
      status: "active",
    } as NonNullable<TrpcContext["user"]>,
    req: { ip: "198.51.100.41", headers: {}, socket: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("tRPC procedure rate limits", () => {
  it("enforces a local-auth allowance for every operation, including direct callers", async () => {
    const limitedRouter = router({
      attempt: localAuthProcedure.query(() => "ok"),
    });
    const caller = limitedRouter.createCaller(anonymousContext("198.51.100.40"));

    for (let attempt = 0; attempt < 12; attempt += 1) {
      await expect(caller.attempt()).resolves.toBe("ok");
    }

    await expect(caller.attempt()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "local_auth_rate_limit_exceeded",
    });
  });

  it("enforces per-user assistant limits independent of HTTP batching", async () => {
    const limitedRouter = router({
      ask: assistantProcedure.query(() => "ok"),
    });
    const callerA = limitedRouter.createCaller(userContext(990001));
    const callerB = limitedRouter.createCaller(userContext(990002));

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await expect(callerA.ask()).resolves.toBe("ok");
    }

    await expect(callerA.ask()).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "assistant_rate_limit_exceeded",
    });
    await expect(callerB.ask()).resolves.toBe("ok");
  });
});
