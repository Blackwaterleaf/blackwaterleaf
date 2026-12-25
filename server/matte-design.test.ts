import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ReferenceEmptyState,
  ReferenceHero,
} from "../client/src/components/ReferenceOverlay";

const root = resolve(import.meta.dirname, "..");
const source = (file: string) => readFileSync(resolve(root, file), "utf8");

describe("matte production reference", () => {
  it("loads shell, reference and final guard in a deterministic eager order", () => {
    const entry = source("client/src/main.tsx");
    const imports = [
      "./index.css",
      "./styles/identification.css",
      "./styles/identification-motion.css",
      "./styles/reference-global.css",
      "./styles/matte-unification.css",
    ];
    imports.forEach((name, index) => {
      expect(entry).toContain(name);
      if (index)
        expect(entry.indexOf(name)).toBeGreaterThan(
          entry.indexOf(imports[index - 1])
        );
    });
    expect(
      source("client/src/components/IdentificationShell.tsx")
    ).not.toContain('import "@/styles/');
  });

  it("uses the accepted forest palette rather than an independent grey palette", () => {
    const guard = source("client/src/styles/matte-unification.css");
    expect(guard).toContain("--matte-bg: var(--bwl-matte-bg)");
    expect(guard).toContain("--id-ai: var(--reference-ai)");
    expect(guard).not.toContain("#111313");
    expect(guard).not.toContain("background-image: none !important");
    expect(source("client/src/styles/reference-global.css")).toContain(
      'font-family: Georgia, "Times New Roman", serif !important'
    );
  });

  it("targets the rendered shell and never removes image contrast overlays", () => {
    const guard = source("client/src/styles/matte-unification.css");
    for (const selector of [
      ".identification-shell",
      ".identification-header",
      ".identification-navigation",
      ".identification-brand__mark",
    ])
      expect(guard).toContain(selector);
    expect(guard).not.toContain(".desktop-navigation");
    expect(guard).not.toContain(".home-content-grid");
    expect(guard).toContain(".world-glow");
    expect(guard).not.toMatch(/\.world-glow[^}]*display:\s*none/);
  });

  it("keeps photography and exactly one semantic hero heading", () => {
    const markup = renderToStaticMarkup(
      createElement(ReferenceHero, {
        tone: "botany",
        image: "/test.jpg",
        eyebrow: "Botanik",
        title: "Grün verstehen.",
        subtitle: "Private Sammlung",
      })
    );
    expect(markup.match(/<h1>/g)).toHaveLength(1);
    expect(markup).toContain("<img");
    expect(markup).toContain("Grün verstehen.");
    const account = source("client/src/pages/AccountAccess.tsx");
    expect(account).not.toContain('className="glitch-title"');
    expect(account).not.toContain('<h2 className="matte-title">');
    expect(account).toContain("<ReferenceHero");
  });

  it("renders real empty/error state semantics and preserves recovery actions", () => {
    const render = (state: "empty" | "error") =>
      renderToStaticMarkup(
        createElement(ReferenceEmptyState, {
          tone: "botany",
          code: "KNOWLEDGE/STATE",
          title: "Keine Daten",
          body: "Keine Ersatzinhalte",
          state,
          action: createElement("a", { href: "/knowledge" }, "Erneut öffnen"),
        })
      );
    expect(render("empty")).toContain('role="status"');
    expect(render("error")).toContain('role="alert"');
    expect(render("error")).toContain('href="/knowledge"');
  });

  it("does not render obsolete light grids or animated hero glare", () => {
    expect(source("client/src/pages/Home.tsx")).not.toContain(
      'className="hero-light"'
    );
    const shell = source("client/src/components/AppShell.tsx");
    expect(shell).not.toContain('className="ambient-grid"');
    expect(shell).not.toContain('className="scanlines"');
  });

  it("retains test-only signing material and Docker patch configuration", () => {
    expect(source("vitest.config.ts")).toContain("server/test/setup.ts");
    expect(source("server/test/setup.ts")).toContain(
      "ci-only-blackwaterleaf-test-key"
    );
    expect(source("server/_core/env.ts")).not.toContain(
      "ci-only-blackwaterleaf-test-key"
    );
    expect(source("package.json")).toContain('"wouter@3.7.1"');
    expect(source("Dockerfile.ionos")).toContain("COPY patches ./patches");
  });
});
