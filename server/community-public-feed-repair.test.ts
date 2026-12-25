import express from "express";
import request from "supertest";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { getTableName, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  signedUrl: vi.fn(),
  forbidden: vi.fn(() => { throw new Error("Public feed test attempted an external connection or write"); }),
}));
vi.mock("./db", () => ({
  getDb: mocks.getDb, upsertUser: mocks.forbidden,
  getUserByOpenId: mocks.forbidden, getLocalCredentialByUserId: mocks.forbidden,
}));
vi.mock("./storage", () => ({ storageGetSignedUrl: mocks.signedUrl, storagePut: mocks.forbidden }));
vi.mock("mysql2", () => ({
  default: { createPool: mocks.forbidden, createConnection: mocks.forbidden },
  createPool: mocks.forbidden, createConnection: mocks.forbidden,
}));
vi.mock("mysql2/promise", () => ({
  default: { createPool: mocks.forbidden, createConnection: mocks.forbidden },
  createPool: mocks.forbidden, createConnection: mocks.forbidden,
}));
import { appRouter } from "./routers";

// Evaluate the router's actual Drizzle equality predicates over local fixtures.
// No real database, migrations, test accounts, production secrets or writes.
// Unknown predicates/projections fail closed; rows are not canned query results.
type Row = Record<string, unknown>;
type Environment = Record<string, Row>;
type Table = Parameters<typeof getTableName>[0];
const dialect = new MySqlDialect();
const now = new Date("2026-12-21T12:00:00.000Z");
let tables: Record<string, Row[]>;
let reads: Array<{ table: string; sql: string; params: unknown[]; limit: number }>;

function matches(expression: SQL | undefined, environment: Environment): boolean {
  if (!expression) return true;
  const query = dialect.sqlToQuery(expression);
  const pieces = query.sql.split(/\s+and\s+/i).map(piece => piece.replace(/[()]/g, "").trim());
  let parameter = 0;
  const comparisons = pieces.map(piece => {
    const match = /^`([^`]+)`\.`([^`]+)`\s*=\s*(\?|`([^`]+)`\.`([^`]+)`)$/.exec(piece);
    if (!match) throw new Error(`Unsupported isolated SQL: ${query.sql}`);
    const left = environment[match[1]!]?.[match[2]!];
    const right = match[3] === "?" ? query.params[parameter++] : environment[match[4]!]?.[match[5]!];
    return left != null && right != null && left === right;
  });
  if (parameter !== query.params.length) throw new Error("Unconsumed isolated SQL parameters");
  return comparisons.every(Boolean);
}

class MemorySelect implements PromiseLike<Row[]> {
  private table!: Table;
  private condition?: SQL;
  private join?: { table: Table; condition: SQL };
  private ordering: SQL[] = [];
  private maximum = Infinity;
  constructor(private fields?: Record<string, unknown>) {}
  from(table: Table) { this.table = table; return this; }
  innerJoin(table: Table, condition: SQL) { this.join = { table, condition }; return this; }
  where(condition: SQL) { this.condition = condition; return this; }
  orderBy(...ordering: SQL[]) { this.ordering = ordering; return this; }
  limit(maximum: number) { this.maximum = maximum; return this; }
  private execute(): Row[] {
    const tableName = getTableName(this.table);
    let environments: Environment[] = tables[tableName]!.map(row => ({ [tableName]: row }));
    if (this.join) {
      const join = this.join;
      const joinName = getTableName(join.table);
      environments = environments.flatMap(environment => tables[joinName]!.map(row => ({ ...environment, [joinName]: row }))
        .filter(environment => matches(join.condition, environment)));
    }
    environments = environments.filter(environment => matches(this.condition, environment));
    for (const expression of this.ordering) {
      const query = dialect.sqlToQuery(expression);
      const match = /^`([^`]+)`\.`([^`]+)` desc$/.exec(query.sql);
      if (!match) throw new Error(`Unsupported isolated ordering: ${query.sql}`);
      environments.sort((a, b) => Number(b[match[1]!]?.[match[2]!] as Date) - Number(a[match[1]!]?.[match[2]!] as Date));
    }
    const query = this.condition ? dialect.sqlToQuery(this.condition) : { sql: "", params: [] };
    reads.push({ table: tableName, sql: query.sql, params: query.params, limit: this.maximum });
    return environments.slice(0, this.maximum).map(environment => {
      if (!this.fields) return { ...environment[tableName] };
      if (!this.fields.post || !this.fields.author || Object.keys(this.fields).length !== 2) throw new Error("Unsupported isolated projection");
      return { post: environment[getTableName(this.fields.post as Table)], author: environment[getTableName(this.fields.author as Table)] };
    });
  }
  then<TResult1 = Row[], TResult2 = never>(
    fulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    rejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> { return Promise.resolve().then(() => this.execute()).then(fulfilled, rejected); }
}
const database = { select: (fields?: Record<string, unknown>) => new MemorySelect(fields) };
const context = { req: {} as TrpcContext["req"], res: {} as TrpcContext["res"], user: null } satisfies TrpcContext;
function caller() { return appRouter.createCaller(context); }
function httpApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext: ({ req, res }) => ({ req, res, user: null }) }));
  return app;
}
function post(overrides: Row = {}): Row {
  return { id: 101, userId: 1, status: "published", visibility: "public", content: "Öffentlicher Naturbeitrag", realm: "botany", likesCount: 2, commentsCount: 1, createdAt: now, updatedAt: now, ...overrides };
}
function user(overrides: Row = {}): Row {
  return { id: 1, name: " Naturfreund ", username: "naturfreund", status: "active", role: "user", avatarStorageKey: null, email: "private-fixture@example.invalid", openId: "private-fixture-open-id", ...overrides };
}
function media(overrides: Row = {}): Row {
  return { id: 201, userId: 1, postId: 101, visibility: "public", kind: "post_image", mimeType: "image/jpeg", byteSize: 1024, width: 640, height: 480, storageKey: "public-fixture.jpg", createdAt: now, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  tables = { community_posts: [post()], users: [user()], media_assets: [] };
  reads = [];
  mocks.getDb.mockResolvedValue(database);
  mocks.signedUrl.mockImplementation(async key => `https://storage.example.invalid/${key}`);
  vi.stubGlobal("fetch", mocks.forbidden);
});
afterEach(() => vi.unstubAllGlobals());

describe("native public community feed repair", () => {
  it("is registered as a query and works without a login", async () => {
    expect(appRouter._def.procedures["community.publicFeed"]?._def.type).toBe("query");
    const result = await caller().community.publicFeed({ limit: 12 });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: "101", content: "Öffentlicher Naturbeitrag", realm: "botany", visibility: "public", author: { id: "1", displayName: "Naturfreund", roleOrigin: "server_verified" }, likesCount: 2, commentsCount: 1, createdAt: now.toISOString(), updatedAt: now.toISOString(), media: [] });
    expect(JSON.stringify(result)).not.toContain("private-fixture");
    expect(mocks.forbidden).not.toHaveBeenCalled();
  });

  it.each(["publicFeed", "feed"] as const)("%s excludes draft, hidden, removed, private, suspended, deleted and orphaned posts", async path => {
    tables.community_posts = [post(), post({ id: 102, status: "draft" }), post({ id: 103, status: "hidden" }), post({ id: 104, status: "removed" }), post({ id: 105, visibility: "private" }), post({ id: 106, userId: 2 }), post({ id: 107, userId: 3 }), post({ id: 108, userId: 999 })];
    tables.users.push(user({ id: 2, status: "suspended" }), user({ id: 3, status: "deleted" }));
    const result = await caller().community[path]({ limit: 12 });
    expect(result.map(item => item.id)).toEqual(["101"]);
    expect(reads[0]?.params).toEqual(["published", "public", "active"]);
    expect(reads[0]?.sql).toContain("`community_posts`.`visibility`");
    expect(reads[0]?.sql).toContain("`users`.`status`");
  });

  it("returns only public media belonging to this post and its author", async () => {
    tables.media_assets = [media(), media({ id: 202, visibility: "private", storageKey: "private-fixture.jpg" }), media({ id: 203, userId: 2, storageKey: "foreign-author.jpg" }), media({ id: 204, postId: 999, storageKey: "other-post.jpg" }), media({ id: 205, postId: null, storageKey: "orphan.jpg" })];
    const result = await caller().community.publicFeed({ limit: 12 });
    expect(result[0]?.media.map(item => item.id)).toEqual(["201"]);
    expect(result[0]?.media[0]).toMatchObject({ ownerId: "1", accessUrl: "https://storage.example.invalid/public-fixture.jpg", kind: "post_image", mimeType: "image/jpeg", visibility: "public" });
    expect(mocks.signedUrl).toHaveBeenCalledTimes(1);
    expect(reads[1]?.params).toEqual([101, 1, "public"]);
  });

  it("preserves the existing web feed and matches its response for equal limits", async () => {
    const native = await caller().community.publicFeed({ limit: 12 });
    const web = await caller().community.feed({ limit: 12 });
    expect(native).toEqual(web);
  });

  it.each([1, 12, 20])("accepts the legacy native limit %s", async limit => {
    await caller().community.publicFeed({ limit });
    expect(reads[0]?.limit).toBe(limit);
  });

  it("defaults the native limit to 12 while the existing feed stays at 20", async () => {
    await caller().community.publicFeed({});
    await caller().community.feed({});
    expect(reads.filter(item => item.table === "community_posts").map(item => item.limit)).toEqual([12, 20]);
  });

  it.each([0, -1, 21, 51, 1.5, "12", null])("rejects invalid native limit %s before reading the database", async limit => {
    await expect(caller().community.publicFeed({ limit: limit as number })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("returns newest posts first and applies the database limit", async () => {
    tables.community_posts = [post({ id: 102, createdAt: new Date("2026-12-20T00:00:00Z") }), post({ id: 103, createdAt: new Date("2026-12-21T13:00:00Z") }), post()];
    expect((await caller().community.publicFeed({ limit: 2 })).map(item => item.id)).toEqual(["103", "101"]);
  });

  it("returns an empty array only when the query actually has no public posts", async () => {
    tables.community_posts = [post({ visibility: "private" })];
    expect(await caller().community.publicFeed({ limit: 12 })).toEqual([]);
    expect(reads).toHaveLength(1);
  });

  it("reports an unavailable database rather than pretending the feed is empty", async () => {
    mocks.getDb.mockResolvedValue(null);
    await expect(caller().community.publicFeed({ limit: 12 })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE", message: "database_unavailable" });
  });

  it("does not hide query failures as an empty feed", async () => {
    mocks.getDb.mockResolvedValue({ select: () => { throw new Error("isolated query outage"); } });
    await expect(caller().community.publicFeed({ limit: 12 })).rejects.toThrow("isolated query outage");
  });

  it.each([
    { name: "Fallback Name", username: "alias", expected: "Fallback Name" },
    { name: "  ", username: " alias ", expected: "alias" },
    { name: null, username: null, expected: "BlackWaterLeaf-Nutzer" },
  ])("provides the native display-name fallback: $expected", async item => {
    tables.users = [user({ name: item.name, username: item.username })];
    expect((await caller().community.publicFeed({ limit: 12 }))[0]?.author.displayName).toBe(item.expected);
  });

  it("allows a missing avatar without exposing a storage key", async () => {
    tables.users = [user({ avatarStorageKey: "broken-avatar.jpg" })];
    mocks.signedUrl.mockRejectedValue(new Error("isolated missing avatar"));
    const result = await caller().community.publicFeed({ limit: 12 });
    expect(result[0]?.author.avatarUrl).toBeNull();
    expect(JSON.stringify(result)).not.toContain("broken-avatar.jpg");
  });

  it("keeps post-media errors visible instead of fabricating media", async () => {
    tables.media_assets = [media()];
    mocks.signedUrl.mockRejectedValue(new Error("isolated media outage"));
    await expect(caller().community.publicFeed({ limit: 12 })).rejects.toThrow("isolated media outage");
  });
});

describe("public feed real Express/tRPC HTTP contract", () => {
  it("accepts the exact anonymous Android GET and returns result.data.json as an array", async () => {
    const response = await request(httpApp()).get("/api/trpc/community.publicFeed").query({ input: JSON.stringify({ json: { limit: 12 } }) });
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.result.data.json)).toBe(true);
    expect(response.body.result.data.json[0]?.id).toBe("101");
  });
  it("accepts the native default input", async () => {
    const response = await request(httpApp()).get("/api/trpc/community.publicFeed").query({ input: JSON.stringify({ json: {} }) });
    expect(response.status).toBe(200);
    expect(reads[0]?.limit).toBe(12);
  });
  it("returns 503, not 404 or an empty success, for unavailable data", async () => {
    mocks.getDb.mockResolvedValue(null);
    const response = await request(httpApp()).get("/api/trpc/community.publicFeed").query({ input: JSON.stringify({ json: { limit: 12 } }) });
    expect(response.status).toBe(503);
    expect(response.body.error.json.data.code).toBe("SERVICE_UNAVAILABLE");
    expect(response.body.error.json.message).toBe("database_unavailable");
  });
  it("returns 400 for an invalid limit", async () => {
    const response = await request(httpApp()).get("/api/trpc/community.publicFeed").query({ input: JSON.stringify({ json: { limit: 21 } }) });
    expect(response.status).toBe(400);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("does not make the private myPosts procedure public", async () => {
    const response = await request(httpApp()).get("/api/trpc/community.myPosts");
    expect(response.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("preserves 404 for genuinely unknown procedures", async () => {
    const response = await request(httpApp()).get("/api/trpc/community.unknownFeed");
    expect(response.status).toBe(404);
  });
});
