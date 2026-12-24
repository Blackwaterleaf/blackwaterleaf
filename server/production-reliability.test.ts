import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkDatabase } from "./db";

const root = join(import.meta.dirname, "..");
const source = (path: string) => readFileSync(join(root, path), "utf8");

describe("production database reliability (incident 23.12.2026)", () => {
  const originalUrl = process.env.DATABASE_URL;
  afterEach(() => {
    vi.useRealTimers();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it("readyz checks real database credentials, not only the process", () => {
    const index = source("server/_core/index.ts");
    expect(index).toContain("import { checkDatabase } from \"../db\";");
    expect(index).toMatch(/app\.get\("\/readyz", async/);
    expect(index).toContain("databaseReady ? 200 : 503");
    expect(index).toContain("status: databaseReady ? \"ok\" : \"degraded\"");
  });

  it("reports the database as unavailable without DATABASE_URL", async () => {
    delete process.env.DATABASE_URL;
    await expect(checkDatabase(50)).resolves.toBe(false);
  });

  it("compose fails closed when the production env file is not loaded", () => {
    const compose = source("deploy/ionos/docker-compose.yml");
    expect(compose).toContain("${BWL_DB_PASSWORD:?");
    expect(compose).toContain("${RELEASE_ID:?");
    expect(compose).not.toContain("${RELEASE_ID:-development}");
  });

  it("provides a compose wrapper that always loads the production env file", () => {
    const script = join(root, "deploy/ionos/compose.sh");
    expect(existsSync(script)).toBe(true);
    const body = source("deploy/ionos/compose.sh");
    expect(body).toContain("/etc/blackwaterleaf/production.conf");
    expect(body).toContain("--env-file");
    expect(body).toContain("RELEASE_ID");
    expect(body).toContain("readlink -f");
  });

  it("deployment fails without rollback when the database is unreachable", () => {
    const workflow = source(".github/workflows/deploy-ionos.yml");
    expect(workflow).toContain("/readyz");
    expect(workflow).toContain("READYZ FAILED");
    expect(workflow).toContain("no rollback");
  });
});
