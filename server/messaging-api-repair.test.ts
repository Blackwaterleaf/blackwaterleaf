import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName, sql, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  forbiddenConnection: vi.fn(() => { throw new Error("A messaging test attempted a real database connection"); }),
}));

// Never import the real DB module, even through the other appRouter routers.
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  upsertUser: mocks.forbiddenConnection,
  getUserByOpenId: mocks.forbiddenConnection,
  getLocalCredentialByUserId: mocks.forbiddenConnection,
}));
vi.mock("mysql2", () => ({
  default: { createPool: mocks.forbiddenConnection, createConnection: mocks.forbiddenConnection },
  createPool: mocks.forbiddenConnection,
  createConnection: mocks.forbiddenConnection,
}));
vi.mock("mysql2/promise", () => ({
  default: { createPool: mocks.forbiddenConnection, createConnection: mocks.forbiddenConnection },
  createPool: mocks.forbiddenConnection,
  createConnection: mocks.forbiddenConnection,
}));

import { appRouter } from "./routers";

/**
 * No server, DATABASE_URL, secrets, SQLite files, DDL or migrations are used.
 * The real router builds real Drizzle WHERE/JOIN expressions. This fake compiles
 * those expressions using MySqlDialect and evaluates their bound SQL predicates
 * over isolated rows. Unknown SQL fails closed rather than returning canned rows.
 * Omitting a recipient/member WHERE clause therefore exposes another fixture
 * account and fails these tests. Reads and updates use the same predicate engine.
 */
type Row = Record<string, unknown>;
type Environment = Record<string, Row | null>;
type Table = Parameters<typeof getTableName>[0];
type Expression = SQL | undefined;
type Value = (environment: Environment) => unknown;
type Predicate = (environment: Environment) => boolean;
type Operation = { kind: "select" | "insert" | "update"; table: string; transaction: boolean; values?: Row[] };
const dialect = new MySqlDialect();
const NOW = new Date("2026-12-21T12:00:00.000Z");
const OLD = new Date("2026-12-01T12:00:00.000Z");

function comparable(value: unknown): unknown {
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d/.test(value)) {
    return Date.parse(value.replace(" ", "T") + (value.endsWith("Z") ? "" : "Z"));
  }
  return value instanceof Date ? value.getTime() : value;
}

function sqlQuery(expression: SQL): { sql: string; params: unknown[] } {
  return dialect.sqlToQuery(expression);
}

// The supported grammar is intentionally small and strict: the messaging
// contract only needs column/parameter comparisons, parentheses, AND/OR,
// IS [NOT] NULL, [NOT] IN and correlated [NOT] EXISTS. No permissive fallback.
function predicate(expression: Expression, database?: MemoryDatabase): Predicate {
  if (!expression) return () => true;
  const query = sqlQuery(expression);
  const tokens: string[] = [];
  let rest = query.sql;
  while (rest.trim()) {
    const match = /^\s*(`[^`]+`|\?|>=|<=|<>|!=|=|>|<|\(|\)|,|\.|\b(?:and|or|is|not|null|in|exists|select|from|where)\b|\d+)\s*/i.exec(rest);
    if (!match) throw new Error(`Unsupported fake SQL predicate: ${query.sql}`);
    tokens.push(match[1]!);
    rest = rest.slice(match[0].length);
  }
  let position = 0;
  let parameter = 0;
  const peek = () => tokens[position]?.toLowerCase();
  const take = (expected: string) => {
    if (peek() !== expected) throw new Error(`Expected ${expected} in ${query.sql}`);
    position++;
  };
  const scalar = (): Value => {
    const token = tokens[position++];
    if (token === "?") {
      const value = query.params[parameter++];
      return () => value;
    }
    if (token?.startsWith("`")) {
      const table = token.slice(1, -1);
      take(".");
      const column = tokens[position++];
      if (!column?.startsWith("`")) throw new Error(`Expected quoted column in ${query.sql}`);
      return environment => environment[table]?.[column.slice(1, -1)];
    }
    if (token?.toLowerCase() === "null") return () => null;
    if (token && /^\d+$/.test(token)) return () => Number(token);
    throw new Error(`Unsupported scalar in ${query.sql}`);
  };
  const comparison = (): Predicate => {
    if (peek() === "exists" || (peek() === "not" && tokens[position + 1]?.toLowerCase() === "exists")) {
      const negate = peek() === "not";
      if (negate) position++;
      take("exists");
      take("(");
      take("select");
      scalar(); // Existence does not depend on the projected value.
      take("from");
      const table = tokens[position++];
      if (!database || !table?.startsWith("`")) throw new Error(`Unsupported EXISTS source in ${query.sql}`);
      const condition = peek() === "where" ? (position++, disjunction()) : () => true;
      take(")");
      return environment => negate !== database.rows(table.slice(1, -1))
        .some(value => condition({ ...environment, [table.slice(1, -1)]: value }));
    }
    if (peek() === "(") {
      take("(");
      const nested = disjunction();
      take(")");
      return nested;
    }
    const left = scalar();
    const operator = peek();
    position++;
    if (operator === "is") {
      const negate = peek() === "not";
      if (negate) position++;
      take("null");
      return environment => negate !== (left(environment) == null);
    }
    if (operator === "in" || (operator === "not" && peek() === "in")) {
      const negate = operator === "not";
      if (negate) take("in");
      take("(");
      const options: Value[] = [scalar()];
      while (peek() === ",") { position++; options.push(scalar()); }
      take(")");
      return environment => {
        const value = comparable(left(environment));
        return value != null && negate !== options.some(option => comparable(option(environment)) === value);
      };
    }
    const right = scalar();
    return environment => {
      const a = comparable(left(environment));
      const b = comparable(right(environment));
      if (a == null || b == null) return false; // SQL NULL is not an equality match.
      switch (operator) {
        case "=": return a === b;
        case "<>": case "!=": return a !== b;
        case "<": return (a as number) < (b as number);
        case ">": return (a as number) > (b as number);
        case "<=": return (a as number) <= (b as number);
        case ">=": return (a as number) >= (b as number);
        default: throw new Error(`Unsupported operator ${operator} in ${query.sql}`);
      }
    };
  };
  const conjunction = (): Predicate => {
    let result = comparison();
    while (peek() === "and") {
      position++;
      const left = result;
      const right = comparison();
      result = environment => left(environment) && right(environment);
    }
    return result;
  };
  const disjunction = (): Predicate => {
    let result = conjunction();
    while (peek() === "or") {
      position++;
      const left = result;
      const right = conjunction();
      result = environment => left(environment) || right(environment);
    }
    return result;
  };
  const result = disjunction();
  if (position !== tokens.length || parameter !== query.params.length) {
    throw new Error(`Unconsumed fake SQL: ${query.sql}`);
  }
  return result;
}

function fieldValue(field: unknown, environment: Environment): unknown {
  const column = field as { table?: Table; name?: string };
  if (column.table && column.name) return environment[getTableName(column.table)]?.[column.name] ?? null;
  throw new Error("Unsupported fake SELECT projection; add explicit SQL support, not canned results");
}

class MemorySelect implements PromiseLike<Row[]> {
  private base!: Table;
  private condition: Expression;
  private joins: Array<{ table: Table; on: Predicate; left: boolean }> = [];
  private ordering: SQL[] = [];
  private maximum = Infinity;
  private skip = 0;
  constructor(private db: MemoryDatabase, private fields?: Record<string, unknown>) {}
  from(table: Table) { this.base = table; return this; }
  where(condition: Expression) { this.condition = condition; return this; }
  innerJoin(table: Table, condition: SQL) { this.joins.push({ table, on: predicate(condition, this.db), left: false }); return this; }
  leftJoin(table: Table, condition: SQL) { this.joins.push({ table, on: predicate(condition, this.db), left: true }); return this; }
  orderBy(...ordering: SQL[]) { this.ordering = ordering; return this; }
  limit(maximum: number) { this.maximum = maximum; return this; }
  offset(skip: number) { this.skip = skip; return this; }
  getSQL(): SQL {
    if (this.joins.length) throw new Error("Unsupported joined EXISTS subquery");
    // Drizzle wraps a SQLWrapper in parentheses when embedding it in EXISTS.
    return sql`select 1 from ${this.base}${this.condition ? sql` where ${this.condition}` : sql``}`;
  }
  private execute(): Row[] {
    const baseName = getTableName(this.base);
    this.db.operation("select", baseName);
    let environments: Environment[] = this.db.rows(baseName).map(row => ({ [baseName]: row }));
    for (const join of this.joins) {
      const name = getTableName(join.table);
      environments = environments.flatMap(environment => {
        const matching = this.db.rows(name).map(row => ({ ...environment, [name]: row })).filter(join.on);
        return matching.length || !join.left ? matching : [{ ...environment, [name]: null }];
      });
    }
    environments = environments.filter(predicate(this.condition, this.db));
    const aggregate = this.fields && Object.values(this.fields).some(field =>
      typeof (field as SQL)?.getSQL === "function" && /^count\(/i.test(sqlQuery((field as SQL).getSQL()).sql),
    );
    if (aggregate) {
      return [Object.fromEntries(Object.entries(this.fields!).map(([key, field]) => {
        const text = sqlQuery((field as SQL).getSQL()).sql;
        if (!/^count\(\*\)$/i.test(text)) throw new Error(`Unsupported aggregate ${text}`);
        return [key, environments.length];
      }))];
    }
    const orders = this.ordering.map(order => {
      const text = sqlQuery(order).sql;
      const match = /^`([^`]+)`\.`([^`]+)`(?:\s+(asc|desc))?$/i.exec(text);
      if (!match) throw new Error(`Unsupported fake ORDER BY ${text}`);
      return { table: match[1]!, column: match[2]!, direction: match[3]?.toLowerCase() === "desc" ? -1 : 1 };
    });
    environments.sort((a, b) => {
      for (const order of orders) {
        const first = comparable(a[order.table]?.[order.column]);
        const second = comparable(b[order.table]?.[order.column]);
        const difference = first === second ? 0 : (first as number) < (second as number) ? -1 : 1;
        if (difference) return difference * order.direction;
      }
      return 0;
    });
    return environments.slice(this.skip, this.skip + this.maximum).map(environment => this.fields
      ? Object.fromEntries(Object.entries(this.fields).map(([key, field]) => [key, fieldValue(field, environment)]))
      : { ...environment[baseName] });
  }
  then<TResult1 = Row[], TResult2 = never>(
    onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve().then(() => this.execute()).then(onfulfilled, onrejected);
  }
}

class MemoryDatabase {
  readonly operations: Operation[] = [];
  transactionCount = 0;
  transactionDepth = 0;
  failWhen?: (operation: Operation) => boolean;
  readonly failure = new Error("synthetic_database_failure");
  constructor(readonly data: Record<string, Row[]>) {}
  rows(table: string): Row[] {
    const rows = this.data[table];
    if (!rows) throw new Error(`Unexpected table in messaging test: ${table}`);
    return rows;
  }
  operation(kind: Operation["kind"], table: string, values?: Row[]): void {
    const operation = { kind, table, transaction: this.transactionDepth > 0, values: values && structuredClone(values) };
    this.operations.push(operation);
    if (this.failWhen?.(operation)) throw this.failure;
  }
  select(fields?: Record<string, unknown>) { return new MemorySelect(this, fields); }
  insert(table: Table) {
    const name = getTableName(table);
    let values: Row[] = [];
    let duplicate: Row | undefined;
    const execute = () => {
      this.operation("insert", name, values);
      let insertedId = 0;
      for (const value of values) {
        const existing = name === "direct_conversations" && this.rows(name).find(row =>
          row.participantOneId === value.participantOneId && row.participantTwoId === value.participantTwoId,
        );
        if (existing) {
          if (!duplicate) throw new Error("duplicate_conversation_participants");
          Object.assign(existing, duplicate);
          insertedId = Number(existing.id);
          continue;
        }
        insertedId = Number(value.id ?? (Math.max(0, ...this.rows(name).map(row => Number(row.id))) + 1));
        this.rows(name).push({
          readAt: null, createdAt: new Date(NOW), updatedAt: new Date(NOW),
          ...(name === "direct_messages" ? { status: "visible" } : {}),
          ...(name === "direct_conversations" ? { lastMessageAt: new Date(NOW) } : {}),
          ...value, id: insertedId,
        });
      }
      return [{ insertId: insertedId, affectedRows: values.length }, undefined];
    };
    const query = {
      values(input: Row | Row[]) { values = Array.isArray(input) ? input : [input]; return query; },
      onDuplicateKeyUpdate(input: { set: Row }) { duplicate = input.set; return query; },
      $returningId: async () => { const result = execute(); return [{ id: (result[0] as Row).insertId }]; },
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
        Promise.resolve().then(execute).then(resolve, reject),
    };
    return query;
  }
  update(table: Table) {
    const name = getTableName(table);
    let values: Row = {};
    let condition: Expression;
    const query = {
      set(input: Row) { values = input; return query; },
      where(input: Expression) { condition = input; return query; },
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise.resolve().then(() => {
        this.operation("update", name, [values]);
        const matching = this.rows(name).filter(row => predicate(condition, this)({ [name]: row }));
        for (const row of matching) Object.assign(row, values);
        return [{ affectedRows: matching.length }, undefined];
      }).then(resolve, reject),
    };
    return query;
  }
  async transaction<T>(callback: (tx: MemoryDatabase) => Promise<T>): Promise<T> {
    const snapshot = structuredClone(this.data);
    this.transactionCount++;
    this.transactionDepth++;
    try { return await callback(this); }
    catch (error) {
      for (const name of Object.keys(this.data)) this.data[name] = snapshot[name]!;
      throw error;
    } finally { this.transactionDepth--; }
  }
  writes() { return this.operations.filter(operation => operation.kind !== "select"); }
}

type Account = NonNullable<TrpcContext["user"]>;
function account(id: number, overrides: Partial<Account> = {}): Account {
  return {
    id, openId: `messaging-test-${id}`, name: `Test account ${id}`, username: `test${id}`,
    email: null, loginMethod: "local", role: "user", status: "active", locale: "de",
    unitSystem: "metric", profileVisibility: "private", avatarUrl: null, avatarStorageKey: null,
    bio: null, location: null, socialInstagram: null, socialTiktok: null, socialYoutube: null,
    socialFacebook: null, socialWebsite: null, createdAt: OLD, updatedAt: OLD, lastSignedIn: OLD,
    ...overrides,
  };
}
function context(user: Account | null = account(1)): TrpcContext {
  return { user, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] };
}

// Explicit older-router contract also keeps this file type-checkable while the
// companion agent is still adding the namespaces to the typed appRouter.
interface RepairCaller {
  notifications: {
    feed(): Promise<Array<Row>>;
    unreadCount(): Promise<{ count: number }>;
    feedPage(input: { limit?: number; beforeId?: number }): Promise<{ items: Row[]; nextCursor: number | null }>;
    markRead(input: { notificationId?: number }): Promise<{ success: boolean }>;
  };
  messages: {
    unreadCount(): Promise<{ count: number }>;
    conversations(): Promise<Row[]>;
    messages(input: { conversationId: number; limit?: number; beforeId?: number }): Promise<{ items: Row[]; nextCursor: number | null }>;
    start(input: { recipientId: number; content: string }): Promise<{ conversationId: string; messageId: string }>;
    send(input: { conversationId: number; content: string }): Promise<{ messageId: string; sent: boolean }>;
    markRead(input: { conversationId: number }): Promise<{ success: boolean }>;
  };
}
function caller(user: Account | null = account(1)): RepairCaller {
  return appRouter.createCaller(context(user)) as unknown as RepairCaller;
}
const routeCalls: Array<{ name: string; call: (api: RepairCaller) => Promise<unknown> }> = [
  { name: "notifications.feed", call: api => api.notifications.feed() },
  { name: "notifications.unreadCount", call: api => api.notifications.unreadCount() },
  { name: "notifications.feedPage", call: api => api.notifications.feedPage({ limit: 2 }) },
  { name: "notifications.markRead", call: api => api.notifications.markRead({}) },
  { name: "messages.unreadCount", call: api => api.messages.unreadCount() },
  { name: "messages.conversations", call: api => api.messages.conversations() },
  { name: "messages.messages", call: api => api.messages.messages({ conversationId: 10 }) },
  { name: "messages.start", call: api => api.messages.start({ recipientId: 2, content: "Hallo aus dem Test" }) },
  { name: "messages.send", call: api => api.messages.send({ conversationId: 10, content: "Hallo aus dem Test" }) },
  { name: "messages.markRead", call: api => api.messages.markRead({ conversationId: 10 }) },
];

function fixtures(): MemoryDatabase {
  const conversation = (id: number, one: number, two: number): Row => ({
    id, participantOneId: one, participantTwoId: two, lastMessageAt: OLD, createdAt: OLD, updatedAt: OLD,
  });
  const message = (id: number, conversationId: number, senderId: number, extra: Row = {}): Row => ({
    id, conversationId, senderId, content: `fixture ${id}`, status: "visible", readAt: null,
    createdAt: new Date(OLD.getTime() + id * 1_000), updatedAt: OLD, ...extra,
  });
  const notification = (id: number, recipientId: number, actorId: number, extra: Row = {}): Row => ({
    id, recipientId, actorId, type: "message", message: `notification ${id}`, readAt: null,
    postId: null, commentId: null, feedbackId: null, partnerInquiryId: null,
    createdAt: new Date(OLD.getTime() + id * 1_000), ...extra,
  });
  return new MemoryDatabase({
    users: [account(1), account(2), account(3), account(4), account(5, { status: "suspended" })] as unknown as Row[],
    notification_preferences: [], user_blocks: [],
    direct_conversations: [conversation(10, 1, 2), conversation(20, 2, 3), conversation(30, 3, 4), conversation(40, 1, 5)],
    direct_messages: [
      message(101, 10, 2), message(102, 10, 1), message(103, 10, 2, { readAt: OLD }),
      message(104, 10, 2, { status: "removed" }), message(201, 20, 3), message(202, 20, 2), message(301, 30, 4),
    ],
    notifications: [notification(11, 1, 2), notification(12, 1, 3, { type: "comment" }),
      notification(13, 1, 2, { readAt: OLD }), notification(21, 2, 1),
      notification(22, 2, 3, { readAt: OLD }), notification(31, 3, 2)],
  });
}
let db: MemoryDatabase;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  db = fixtures();
  mocks.getDb.mockReset().mockResolvedValue(db);
  mocks.forbiddenConnection.mockClear();
  vi.stubGlobal("fetch", mocks.forbiddenConnection);
});
afterEach(() => {
  expect(mocks.forbiddenConnection).not.toHaveBeenCalled();
  expect(db.writes().filter(operation => operation.table === "users")).toEqual([]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const ids = (rows: Row[]) => rows.map(row => Number(row.id));
const row = (table: string, id: number) => db.rows(table).find(value => value.id === id)!;

// These invoke the real appRouter caller, not just _def or router source text.
// A missing route rejects NOT_FOUND instead of the required auth/availability code.
describe("messaging API registration and middleware", () => {
  it.each(routeCalls)("$name exists and rejects anonymous callers before DB", async ({ call }) => {
    await expect(call(caller(null))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(db.operations).toEqual([]);
  });
  it.each(routeCalls)("$name rejects suspended callers before DB", async ({ call }) => {
    await expect(call(caller(account(1, { status: "suspended" })))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(db.operations).toEqual([]);
  });
  it.each(routeCalls)("$name reports unavailable DB, not zero/empty/success", async ({ call }) => {
    mocks.getDb.mockResolvedValue(null);
    await expect(call(caller())).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(db.operations).toEqual([]);
  });
  it.each(["user", "moderator", "admin"] as const)("allows active %s accounts", async role => {
    await expect(caller(account(1, { role })).notifications.unreadCount()).resolves.toEqual({ count: 2 });
    await expect(caller(account(1, { role })).messages.unreadCount()).resolves.toEqual({ count: 1 });
  });
  it("rejects an unknown role before DB", async () => {
    await expect(caller(account(1, { role: "partner" as Account["role"] })).messages.unreadCount())
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("real account-scoped notification and message counts", () => {
  it.each([
    { id: 1, notifications: 2, messages: 1 }, { id: 2, notifications: 1, messages: 2 },
    { id: 3, notifications: 1, messages: 2 }, { id: 4, notifications: 0, messages: 0 },
    { id: 6, notifications: 0, messages: 0 },
  ])("counts only account $id incoming visible unread rows", async expected => {
    const api = caller(account(expected.id));
    await expect(api.notifications.unreadCount()).resolves.toEqual({ count: expected.notifications });
    await expect(api.messages.unreadCount()).resolves.toEqual({ count: expected.messages });
  });
  it("does not count an unrelated sender even inside a member conversation", async () => {
    db.rows("direct_messages").push({ ...row("direct_messages", 101), id: 999, senderId: 3 });
    await expect(caller().messages.unreadCount()).resolves.toEqual({ count: 1 });
  });
  it.each(["suspended", "banned"] as const)("does not count unread messages from a %s sender", async status => {
    row("users", 2).status = status;
    await expect(caller().messages.unreadCount()).resolves.toEqual({ count: 0 });
  });
  it.each([
    { blockerId: 1, blockedId: 2 }, { blockerId: 2, blockedId: 1 },
  ])("evaluates correlated unread userBlocks in direction $blockerId -> $blockedId", async block => {
    db.rows("user_blocks").push({ id: 1, ...block, createdAt: OLD });
    await expect(caller().messages.unreadCount()).resolves.toEqual({ count: 0 });
    // The block must not leak into another account's unrelated conversation.
    await expect(caller(account(3)).messages.unreadCount()).resolves.toEqual({ count: 2 });
  });
  it("unrelated blocks do not remove the caller's unread messages", async () => {
    db.rows("user_blocks").push({ id: 1, blockerId: 3, blockedId: 4, createdAt: OLD });
    await expect(caller().messages.unreadCount()).resolves.toEqual({ count: 1 });
  });
  it("notification preferences belong to the caller, not another account", async () => {
    db.rows("notification_preferences").push(
      { id: 1, userId: 1, community: true, messages: false, moderation: true, system: true },
      { id: 2, userId: 2, community: false, messages: true, moderation: false, system: false },
    );
    await expect(caller().notifications.unreadCount()).resolves.toEqual({ count: 1 });
    expect(ids(await caller().notifications.feed())).toEqual([12]);
    await expect(caller(account(2)).notifications.unreadCount()).resolves.toEqual({ count: 1 });
  });
});

describe("notification ownership and cursor pagination", () => {
  it("feed includes only the current recipient and computes read state", async () => {
    const feed = await caller().notifications.feed();
    expect(ids(feed)).toEqual([13, 12, 11]);
    expect(feed.map(item => item.isRead)).toEqual([true, false, false]);
    expect(ids(await caller(account(2)).notifications.feed())).toEqual([22, 21]);
  });
  it("feedPage limits beforeId and nextCursor within the caller's own feed", async () => {
    const api = caller().notifications;
    const first = await api.feedPage({ limit: 1 });
    expect(ids(first.items)).toEqual([13]);
    expect(first.nextCursor).toBe(13);
    const second = await api.feedPage({ limit: 1, beforeId: 13 });
    expect(ids(second.items)).toEqual([12]);
    expect(second.nextCursor).toBe(12);
    const last = await api.feedPage({ limit: 1, beforeId: 12 });
    expect(ids(last.items)).toEqual([11]);
    expect(last.nextCursor).toBeNull();
  });
  it("markRead changes one owned notification, not other owned or foreign rows", async () => {
    const before = structuredClone(db.data.notifications);
    await expect(caller().notifications.markRead({ notificationId: 11 })).resolves.toEqual({ success: true });
    expect(row("notifications", 11).readAt).toBeInstanceOf(Date);
    expect(db.data.notifications!.filter(value => value.id !== 11)).toEqual(before!.filter(value => value.id !== 11));
    await expect(caller().notifications.unreadCount()).resolves.toEqual({ count: 1 });
  });
  it("a foreign notificationId cannot be modified", async () => {
    const before = structuredClone(db.data.notifications);
    await caller().notifications.markRead({ notificationId: 21 });
    expect(db.data.notifications).toEqual(before);
  });
  it("markRead without id updates all and only the caller's notifications", async () => {
    const foreign = structuredClone(db.rows("notifications").filter(value => value.recipientId !== 1));
    await caller().notifications.markRead({});
    expect(db.rows("notifications").filter(value => value.recipientId === 1).every(value => value.readAt instanceof Date)).toBe(true);
    expect(db.rows("notifications").filter(value => value.recipientId !== 1)).toEqual(foreign);
    await expect(caller().notifications.unreadCount()).resolves.toEqual({ count: 0 });
    await expect(caller(account(2)).notifications.unreadCount()).resolves.toEqual({ count: 1 });
  });
});

describe("private conversation membership", () => {
  it("conversation lists exclude third-party and unavailable members", async () => {
    const conversations = await caller().messages.conversations();
    expect(ids(conversations)).toEqual([10]);
    expect(conversations[0]!.member).toMatchObject({ id: "2" });
    expect(conversations[0]!.unreadCount).toBe(1);
    expect(ids(await caller(account(2)).messages.conversations()).sort((a, b) => a - b)).toEqual([10, 20]);
  });
  it.each([
    { name: "messages", call: (api: RepairCaller) => api.messages.messages({ conversationId: 20 }) },
    { name: "send", call: (api: RepairCaller) => api.messages.send({ conversationId: 20, content: "Fremde Unterhaltung" }) },
    { name: "markRead", call: (api: RepairCaller) => api.messages.markRead({ conversationId: 20 }) },
  ])("third-party $name is rejected and never writes", async ({ call }) => {
    const before = structuredClone(db.data);
    await expect(call(caller())).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.data).toEqual(before);
    expect(db.writes()).toEqual([]);
    expect(db.transactionCount).toBe(0);
  });
  it("message history is scoped to the selected member conversation, excludes removed rows", async () => {
    const page = await caller().messages.messages({ conversationId: 10 });
    expect(ids(page.items)).toEqual([101, 102, 103]);
    expect(page.nextCursor).toBeNull();
  });
  it("message beforeId/limit return chronological pages with an older cursor", async () => {
    const first = await caller().messages.messages({ conversationId: 10, limit: 2 });
    expect(ids(first.items)).toEqual([102, 103]);
    expect(first.nextCursor).toBe(102);
    const last = await caller().messages.messages({ conversationId: 10, limit: 2, beforeId: 102 });
    expect(ids(last.items)).toEqual([101]);
    expect(last.nextCursor).toBeNull();
  });
  it.each([1, 2])("account %s marks only its incoming unread visible messages", async id => {
    const before = structuredClone(db.rows("direct_messages"));
    await caller(account(id)).messages.markRead({ conversationId: 10 });
    const changedId = id === 1 ? 101 : 102;
    expect(row("direct_messages", changedId).readAt).toBeInstanceOf(Date);
    expect(db.rows("direct_messages").filter(value => value.id !== changedId)).toEqual(before.filter(value => value.id !== changedId));
  });
});

describe("recipient activity and bidirectional blocks", () => {
  it.each(["suspended", "banned"] as const)("start rejects a %s recipient without writes", async status => {
    row("users", 2).status = status;
    await expect(caller().messages.start({ recipientId: 2, content: "Hallo" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.writes()).toEqual([]);
  });
  it.each(["suspended", "banned"] as const)("send rejects a %s recipient without writes", async status => {
    row("users", 2).status = status;
    await expect(caller().messages.send({ conversationId: 10, content: "Hallo" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.writes()).toEqual([]);
  });
  it("start rejects a missing recipient", async () => {
    await expect(caller().messages.start({ recipientId: 999, content: "Hallo" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.writes()).toEqual([]);
  });
  it("start rejects messaging oneself", async () => {
    await expect(caller().messages.start({ recipientId: 1, content: "Hallo" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.writes()).toEqual([]);
  });
  it.each([
    { name: "caller blocks recipient", blockerId: 1, blockedId: 2 },
    { name: "recipient blocks caller", blockerId: 2, blockedId: 1 },
  ])("$name prevents start, send, history and markRead and hides the conversation", async block => {
    db.rows("user_blocks").push({ id: 1, blockerId: block.blockerId, blockedId: block.blockedId, createdAt: OLD });
    const api = caller();
    await expect(api.messages.start({ recipientId: 2, content: "Hallo" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.messages.send({ conversationId: 10, content: "Hallo" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.messages.messages({ conversationId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(api.messages.markRead({ conversationId: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await api.messages.conversations()).toEqual([]);
    expect(db.writes()).toEqual([]);
  });
  it("unrelated userBlocks do not block the caller's recipient", async () => {
    db.rows("user_blocks").push({ id: 1, blockerId: 3, blockedId: 4, createdAt: OLD });
    await expect(caller().messages.send({ conversationId: 10, content: "Hallo" })).resolves.toMatchObject({ sent: true });
  });
});

function assertOwnMessageAndRecipientNotification(senderId: number, recipientId: number, content: string, messageId: string) {
  const insertedMessages = db.writes().filter(operation => operation.table === "direct_messages" && operation.kind === "insert");
  const insertedNotifications = db.writes().filter(operation => operation.table === "notifications" && operation.kind === "insert");
  expect(insertedMessages).toHaveLength(1);
  expect(insertedNotifications).toHaveLength(1);
  expect(insertedMessages[0]!.transaction).toBe(true);
  expect(insertedNotifications[0]!.transaction).toBe(true);
  expect(insertedMessages[0]!.values).toEqual([expect.objectContaining({ senderId, content })]);
  expect(insertedNotifications[0]!.values).toEqual([expect.objectContaining({ recipientId, actorId: senderId, type: "message" })]);
  expect(row("direct_messages", Number(messageId))).toMatchObject({ senderId, content, status: "visible", readAt: null });
  expect(db.transactionCount).toBe(1);
  expect(db.writes().filter(operation => operation.table === "direct_conversations" && operation.kind === "update")
    .every(operation => operation.transaction)).toBe(true);
  expect(db.writes().every(operation => ["direct_messages", "direct_conversations", "notifications"].includes(operation.table))).toBe(true);
}

describe("transactional start/send and server-owned fields", () => {
  it("start creates an ordered pair, own message and one notification for the recipient", async () => {
    const beforeMessages = structuredClone(db.rows("direct_messages"));
    const beforeNotifications = structuredClone(db.rows("notifications"));
    const result = await caller(account(4)).messages.start({ recipientId: 1, content: "  Neue Unterhaltung  " });
    expect(row("direct_conversations", Number(result.conversationId))).toMatchObject({ participantOneId: 1, participantTwoId: 4 });
    assertOwnMessageAndRecipientNotification(4, 1, "Neue Unterhaltung", result.messageId);
    expect(db.rows("direct_messages").slice(0, beforeMessages.length)).toEqual(beforeMessages);
    expect(db.rows("notifications").slice(0, beforeNotifications.length)).toEqual(beforeNotifications);
  });
  it("start reuses an existing participant pair instead of duplicating it", async () => {
    const beforeCount = db.rows("direct_conversations").length;
    const result = await caller(account(2)).messages.start({ recipientId: 1, content: "Noch eine Nachricht" });
    expect(result.conversationId).toBe("10");
    expect(db.rows("direct_conversations")).toHaveLength(beforeCount);
    assertOwnMessageAndRecipientNotification(2, 1, "Noch eine Nachricht", result.messageId);
  });
  it.each([1, 2])("send from participant %s writes only its own message and notifies the other participant", async senderId => {
    const before = structuredClone(db.data);
    const result = await caller(account(senderId)).messages.send({ conversationId: 10, content: "  Antwort  " });
    expect(result.sent).toBe(true);
    assertOwnMessageAndRecipientNotification(senderId, senderId === 1 ? 2 : 1, "Antwort", result.messageId);
    expect(row("direct_messages", Number(result.messageId)).conversationId).toBe(10);
    expect(db.rows("direct_messages").slice(0, before.direct_messages!.length)).toEqual(before.direct_messages);
    expect(db.rows("notifications").slice(0, before.notifications!.length)).toEqual(before.notifications);
    expect(db.rows("direct_conversations").filter(value => value.id !== 10)).toEqual(before.direct_conversations!.filter(value => value.id !== 10));
  });
  it("ignores forged sender, recipient, read and status fields", async () => {
    const input = { conversationId: 10, content: "Echte Nachricht", senderId: 3, recipientId: 4, status: "removed", readAt: NOW };
    const result = await caller().messages.send(input);
    assertOwnMessageAndRecipientNotification(1, 2, "Echte Nachricht", result.messageId);
    expect(row("direct_messages", Number(result.messageId))).toMatchObject({ conversationId: 10, senderId: 1, status: "visible", readAt: null });
  });
  it.each(["start", "send"] as const)("%s rolls back message/conversation changes if notification insertion fails", async operation => {
    const before = structuredClone(db.data);
    db.failWhen = event => event.kind === "insert" && event.table === "notifications";
    const pending = operation === "start"
      ? caller().messages.start({ recipientId: 2, content: "Rollback" })
      : caller().messages.send({ conversationId: 10, content: "Rollback" });
    await expect(pending).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(db.rows("direct_messages")).toEqual(before.direct_messages);
    expect(db.rows("notifications")).toEqual(before.notifications);
    expect(row("direct_conversations", 10).lastMessageAt).toEqual(before.direct_conversations!.find(value => value.id === 10)!.lastMessageAt);
    expect(db.transactionCount).toBe(1);
  });
  it("a failed new-conversation start rolls back the pair as well as message and notification", async () => {
    const before = structuredClone(db.data);
    db.failWhen = event => event.kind === "insert" && event.table === "notifications";
    await expect(caller(account(4)).messages.start({ recipientId: 1, content: "Neue Unterhaltung mit Rollback" }))
      .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(db.data).toEqual(before);
    expect(db.transactionCount).toBe(1);
    expect(db.writes().filter(operation => operation.table === "direct_conversations" && operation.kind === "insert")
      .every(operation => operation.transaction)).toBe(true);
  });
  it.each(["start", "send"] as const)("%s rejects prohibited content without mutating users.status", async operation => {
    const usersBefore = structuredClone(db.rows("users"));
    const pending = operation === "start"
      ? caller().messages.start({ recipientId: 2, content: "onlyfans" })
      : caller().messages.send({ conversationId: 10, content: "onlyfans" });
    await expect(pending).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.rows("users")).toEqual(usersBefore);
    expect(db.writes()).toEqual([]);
  });
});

describe("DB failures are not swallowed as empty lists or zero counts", () => {
  it.each(routeCalls)("$name propagates a query failure", async ({ call }) => {
    db.failWhen = () => true;
    const before = structuredClone(db.data);
    await expect(call(caller())).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(db.data).toEqual(before);
  });
  it("conversation block checks do not swallow genuine DB errors as hidden conversations", async () => {
    db.failWhen = operation => operation.kind === "select" && operation.table === "user_blocks";
    await expect(caller().messages.conversations()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("getDb rejection is not treated as an absent DB or empty data", async () => {
    mocks.getDb.mockRejectedValue(new Error("synthetic_getDb_failure"));
    await expect(caller().notifications.unreadCount()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});

describe("input and pagination boundaries reject before DB", () => {
  it.each([0, -1, 51, 1.5])("notification page limit %s is invalid", async limit => {
    await expect(caller().notifications.feedPage({ limit })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([0, -1, 1.5])("notification cursor/id %s is invalid", async id => {
    await expect(caller().notifications.feedPage({ beforeId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().notifications.markRead({ notificationId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([0, -1, 51, 1.5])("message page limit %s is invalid", async limit => {
    await expect(caller().messages.messages({ conversationId: 10, limit })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each([0, -1, 1.5])("message conversation/cursor/recipient %s is invalid", async id => {
    const api = caller().messages;
    await expect(api.messages({ conversationId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.messages({ conversationId: 10, beforeId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.markRead({ conversationId: id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.send({ conversationId: id, content: "Hallo" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(api.start({ recipientId: id, content: "Hallo" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each(["", "   ", "x".repeat(2_001)])("rejects empty/whitespace/overlong message content (%#)", async content => {
    await expect(caller().messages.start({ recipientId: 2, content })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().messages.send({ conversationId: 10, content })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("accepts the inclusive maximum page limits and message content length", async () => {
    expect((await caller().notifications.feedPage({ limit: 50 })).items).toHaveLength(3);
    expect((await caller().messages.messages({ conversationId: 10, limit: 50 })).items).toHaveLength(3);
    const result = await caller().messages.send({ conversationId: 10, content: "a".repeat(2_000) });
    expect(row("direct_messages", Number(result.messageId)).content).toHaveLength(2_000);
  });
});
