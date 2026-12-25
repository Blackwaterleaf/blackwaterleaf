import { drizzle } from "drizzle-orm/mysql-proxy";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ db: null as unknown, signed: [] as string[], granted: true, empty: false, queries: [] as Array<{ query: string; params: unknown[] }> }));
vi.mock("./db", () => ({ getDb: async () => fixture.db }));
vi.mock("./storage", () => ({ storageGetSignedUrl: async (key: string) => { fixture.signed.push(key); return `https://image.example.invalid/${key}`; }, storagePut: vi.fn() }));
import { partnersRouter } from "./routers/partners";

function database() {
  return drizzle(async (query, params) => {
    fixture.queries.push({ query, params });
    if (query.includes("from `partner_placements`")) return { rows: fixture.empty ? [] : [[1, "Partner", "company", "https://partner.example.invalid", "Werbung", "active", null, null]] };
    if (query.includes("from `partner_authorizations`")) return { rows: [[1, fixture.granted ? "granted" : "revoked"]] };
    if (query.startsWith("select distinct `partnerId`")) return { rows: [[1]] };
    if (query.startsWith("select distinct `marketplaceCategory`")) return { rows: [["filter"]] };
    if (query.includes("from `partner_products`")) {
      const hasOffset = query.includes("offset ?");
      const limit = params.at(hasOffset ? -2 : -1) as number;
      const offset = hasOffset ? params.at(-1) as number : 0;
      return { rows: Array.from({ length: Math.min(limit, Math.max(0, 30 - offset)) }, (_, index) => [offset + index + 1, 1, `Artikel ${offset + index + 1}`, "Beschreibung", "https://partner.example.invalid/item", "12,00 €", `image-${offset + index + 1}.jpg`, null, "Vendor", "filter", "Filter", null, 1, null, null]) };
    }
    throw new Error(`Unexpected SQL ${query}`);
  });
}

describe("bounded marketplace API", () => {
  beforeEach(() => { fixture.granted = true; fixture.empty = false; fixture.signed.length = 0; fixture.queries.length = 0; fixture.db = database(); });
  const caller = () => partnersRouter.createCaller({ req: {} as never, res: {} as never, user: null });

  it("queries a bounded page plus one lookahead and signs only visible images", async () => {
    const result = await caller().marketplacePage({});
    expect(result.products).toHaveLength(12);
    expect(result.hasNextPage).toBe(true);
    expect(fixture.signed).toHaveLength(12);
    expect(fixture.signed).not.toContain("image-13.jpg");
    const query = fixture.queries.find(item => item.query.includes("from `partner_products`") && !item.query.startsWith("select distinct"))!;
    expect(query.query).toContain("limit ?");
    expect(query.query).toContain("`partner_products`.`updatedAt` desc, `partner_products`.`id` desc");
    expect(query.params.at(-1)).toEqual(13);
    expect(result.partners).toEqual([{ id: 1, name: "Partner" }]);
    expect(result.categories).toEqual(["filter"]);
    expect(result).not.toHaveProperty("total");
    expect(result.products[0]).not.toHaveProperty("imageStorageKey");
  });

  it("uses an offset and stops at the final page", async () => {
    const result = await caller().marketplacePage({ page: 2 });
    expect(result.products).toHaveLength(6);
    expect(result.products[0].id).toBe(25);
    expect(result.hasNextPage).toBe(false);
    expect(fixture.signed).toHaveLength(6);
  });

  it("does not query or sign any products after a revoked authorization", async () => {
    fixture.granted = false;
    expect(await caller().marketplacePage({})).toEqual({ products: [], hasNextPage: false, partners: [], categories: [] });
    expect(fixture.queries.some(item => item.query.includes("from `partner_products`"))).toBe(false);
    expect(fixture.signed).toEqual([]);
  });

  it("does not query authorization history without candidate partners", async () => {
    fixture.empty = true;
    expect((await caller().marketplacePage({})).products).toEqual([]);
    expect(fixture.queries).toHaveLength(1);
  });

  it.each([{ limit: 13 }, { limit: 0 }, { page: -1 }, { page: 10001 }, { page: 0.5 }, { partnerId: 0 }, { search: "x".repeat(201) }])("rejects invalid page parameters %j", async input => {
    await expect(caller().marketplacePage(input)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(fixture.queries).toEqual([]);
  });

  it("binds literal substring search and reads only narrow filter metadata", async () => {
    await caller().marketplacePage({ search: "50%_!", category: "filter", partnerId: 1 });
    const queries = fixture.queries.filter(item => item.query.includes("from `partner_products`"));
    expect(queries).toHaveLength(3);
    const pageQuery = queries.find(item => !item.query.startsWith("select distinct"))!;
    expect(pageQuery.query).toContain("escape '!'");
    expect(pageQuery.params).toContain("%50!%!_!!%");
    for (const query of queries.filter(item => item.query.startsWith("select distinct"))) {
      expect(query.query).not.toContain("image_storage_key");
      expect(query.query).not.toContain("description");
    }
  });
});
