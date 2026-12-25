import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const home = readFileSync(resolve(root, "client/src/pages/Home.tsx"), "utf8");
const liveSensors = readFileSync(resolve(root, "client/src/components/LiveSensorStrip.tsx"), "utf8");
const shell = readFileSync(resolve(root, "client/src/components/AppShell.tsx"), "utf8");
const leafCore = readFileSync(resolve(root, "client/src/components/LeafCore.tsx"), "utf8");
const style = readFileSync(resolve(root, "client/src/index.css"), "utf8");

describe("BlackWaterLeaf reference layout", () => {
  it("keeps a compact photographic hero and exactly three realm portals", () => {
    for (const token of ["home-hero", "home-portal-row", "WORLD_ASSETS.botany"]) {
      expect(home).toContain(token);
    }
    expect(home.match(/className="home-portal-card"/g)).toHaveLength(3);
    for (const token of ["world-rail--home", "home-capture-zone", "<LeafCore", "home-moment", "home-founder", "partner-home-section"]) {
      expect(home).not.toContain(token);
    }
    expect(home.indexOf("home-hero")).toBeLessThan(home.indexOf("home-portal-row"));
  });

  it("uses individual round action icons for the supplied content choices", () => {
    for (const token of ["Camera", "MessageCircle", "Sprout", "Fish", "Box", "Bot", "radial-action-icon"]) {
      expect(leafCore).toContain(token);
    }
    for (let position = 1; position <= 7; position += 1) {
      expect(style).toContain(`.radial-action:nth-child(${position})`);
    }
  });

  it("uses the supplied green light, water and individual realm color language", () => {
    for (const token of ["#b0fb78", "#40d9ff", "#e0c75f", "#bf8fff", ".world-aquarium", ".world-terrarium", ".world-assistant"]) {
      expect(style).toContain(token);
    }
  });

  it("does not render the removed top weather strip on the home page", () => {
    expect(home).not.toContain("LiveSensorStrip");
  });

  it("renders exactly one shared navigation via the identification shell", () => {
    expect(shell).not.toContain('className="desktop-navigation"');
    expect(shell).not.toContain('className="bottom-navigation"');
    expect(shell).toContain("if (!isAuthPage) {");
    expect(shell).toContain("return <IdentificationShell>{children}</IdentificationShell>;");
    const shellSource = readFileSync(resolve(root, "client/src/components/IdentificationShell.tsx"), "utf8");
    expect(shellSource.match(/className="identification-navigation"/g)).toHaveLength(1);
  });

  it("preserves reduced-motion behavior for living overlays", () => {
    expect(style).toContain("@media (prefers-reduced-motion: reduce)");
    expect(style).toContain("animation-duration:1ms!important");
  });
});
