import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ path: "/admin", role: "admin", calls: [] as string[] }));
vi.mock("wouter", () => ({ useLocation: () => [fixture.path, vi.fn()] }));
vi.mock("../client/src/_core/hooks/useAuth", () => ({
  useAuth: () => ({ loading: false, isAuthenticated: true, user: { id: 999, status: "active", role: fixture.role } }),
}));
vi.mock("../client/src/components/DashboardLayout", () => ({ default: ({ children }: PropsWithChildren) => children }));
vi.mock("../client/src/lib/trpc", () => {
  const ready = (name: string, data: unknown[]) => ({ useQuery: () => {
    fixture.calls.push(name);
    return { data, isLoading: false, isError: false };
  } });
  const mutation = { useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }) };
  const forbid = { useQuery: () => { throw new Error("Unexpected statistics or audit query"); } };
  const accounts = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, name: `Account ${index + 1}`, email: "local-test@example.invalid", role: "user", status: "active", lastSignedIn: new Date() }));
  const posts = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, realm: "botany", content: `Post ${index + 1}`, createdAt: new Date() }));
  const partners = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, displayName: `Partner ${index + 1}`, partyType: "company", authorizationState: "granted", partnerStatus: "approved", placementStatus: "active", disclosureLabel: "Werbung", startsAt: null, endsAt: null }));
  const invalidate = { invalidate: vi.fn() };
  return { trpc: {
    useUtils: () => ({ admin: { accounts: invalidate, publicPosts: invalidate }, partners: { list: invalidate, homepage: invalidate, products: invalidate } }),
    admin: { overview: forbid, auditTrail: forbid, accounts: ready("accounts", accounts), publicPosts: ready("posts", posts), setAccountStatus: mutation, setAccountRole: mutation, setPublicPostStatus: mutation },
    partners: { list: ready("partners", partners), products: ready("products", []), create: mutation, setPartnerStatus: mutation, setHomepagePlacement: mutation, setAuthorization: mutation, createProduct: mutation, setProductStatus: mutation, uploadProductImage: mutation },
  } };
});
import AdminDashboard from "../client/src/pages/AdminDashboard";

const root = resolve(import.meta.dirname, "..");
const source = (file: string) => readFileSync(resolve(root, file), "utf8");

describe("focused pages without activity dashboards", () => {
  beforeEach(() => { fixture.path = "/admin"; fixture.role = "admin"; fixture.calls.length = 0; });

  it("renders administration navigation without statistics or audit queries", () => {
    const html = renderToStaticMarkup(createElement(AdminDashboard));
    expect(fixture.calls).toEqual([]);
    expect(html).toContain("Moderation öffnen");
    expect(html).not.toContain("Letzte nachvollziehbare Aktionen");
    expect(html).not.toContain("admin-metrics");
  });

  it("renders only the first bounded account page without other section queries", () => {
    fixture.path = "/admin/accounts";
    const html = renderToStaticMarkup(createElement(AdminDashboard));
    expect(fixture.calls).toEqual(["accounts"]);
    expect(html.match(/<article class="admin-row">/g)).toHaveLength(5);
    expect(html).toContain("Weiter");
    expect(html).not.toContain("Account 6");
    expect(html).not.toContain("zuletzt");
  });

  it("renders only a bounded moderation page", () => {
    fixture.path = "/admin/moderation";
    const html = renderToStaticMarkup(createElement(AdminDashboard));
    expect(fixture.calls).toEqual(["posts"]);
    expect(html.match(/<article class="admin-row">/g)).toHaveLength(5);
    expect(html).not.toContain("Post 6");
  });

  it("does not load product lists for unopened partner controls", () => {
    fixture.path = "/admin/partners";
    const html = renderToStaticMarkup(createElement(AdminDashboard));
    expect(fixture.calls).toEqual(["partners"]);
    expect(html.match(/class="admin-row partner-admin-row"/g)).toHaveLength(5);
    expect(html).toContain("Produkte verwalten");
    expect(html).not.toContain("Händlerprodukte");
  });

  it("still prevents normal users from querying administration", () => {
    fixture.role = "user";
    const html = renderToStaticMarkup(createElement(AdminDashboard));
    expect(html).toContain("Keine Teamberechtigung");
    expect(fixture.calls).toEqual([]);
  });

  it("keeps Home free of feed, partner, weather, video and status data", () => {
    const home = source("client/src/pages/Home.tsx");
    expect(home.match(/className="home-portal-card"/g)).toHaveLength(3);
    for (const token of ["trpc", "useQuery", "LiveSensorStrip", "LeafCore", "<video", "home-moment", "home-founder", "truth-panel"]) expect(home).not.toContain(token);
  });

  it("keeps Profile and the shared shell free of XP and habitat dashboards", () => {
    const profile = source("client/src/pages/Profile.tsx");
    for (const token of ["gamification", "totalXp", "HabitatProfiles", "HabitatHubCards", "SmartDeviceDialog", "verified-grid"]) expect(profile).not.toContain(token);
    expect(source("client/src/components/AppShell.tsx")).not.toContain("gamification");
    expect(profile).toContain("settingsOnly && auth.isAuthenticated");
  });

  it("uses replacing pagination rather than appended catalogue cards", () => {
    const marketplace = source("client/src/pages/Marketplace.tsx");
    expect(marketplace).toContain("MARKETPLACE_PAGE_SIZE = 12");
    expect(marketplace).not.toContain("setVisibleCount");
    expect(marketplace).not.toContain("marketplace-count");
    for (const file of ["Community", "Marketplace", "Knowledge", "SpeciesKnowledge"]) {
      const page = source(`client/src/pages/${file}.tsx`);
      expect(page).toContain("<Pagination");
      for (const token of ["useInfiniteQuery", "fetchNextPage", "IntersectionObserver", "refetchInterval"]) expect(page).not.toContain(token);
    }
    expect(source("client/src/pages/Community.tsx")).not.toContain("post.likesCount");
  });

  it("wraps long administration headings rather than clipping mobile pages", () => {
    expect(source("client/src/pages/AdminDashboard.tsx")).toContain("@/styles/admin-focused.css");
    const css = source("client/src/styles/admin-focused.css");
    expect(css).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(css).toContain("flex-wrap: wrap");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).not.toContain("overflow: hidden");
  });

  it("removes decorative AI quota counters but preserves server quota enforcement", () => {
    const view = source("client/src/components/SpeciesIdentificationView.tsx");
    expect(view).not.toContain("identification-quota");
    expect(view).not.toContain("<Quota");
    expect(source("client/src/components/AiAccess.tsx")).toContain("trpc.assistant.quota.useQuery");
    expect(source("client/src/pages/SpeciesIdentification.tsx")).toContain("useAiAccess()");
  });
});
