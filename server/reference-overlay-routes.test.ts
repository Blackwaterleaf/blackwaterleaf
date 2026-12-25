import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const app = readFileSync(resolve(root, "client/src/App.tsx"), "utf8");
const shell = readFileSync(
  resolve(root, "client/src/components/AppShell.tsx"),
  "utf8"
);
const overlay = readFileSync(
  resolve(root, "client/src/components/ReferenceOverlay.tsx"),
  "utf8"
);
const styles = readFileSync(resolve(root, "client/src/index.css"), "utf8");
const speciesView = readFileSync(
  resolve(root, "client/src/components/SpeciesIdentificationView.tsx"),
  "utf8"
);

function page(name: string) {
  return readFileSync(resolve(root, `client/src/pages/${name}`), "utf8");
}

describe("reference-overlay routes", () => {
  it("registers the three reachable reference destination flows", () => {
    expect(app).toContain('path={"/flow/:flow"}');
    const flows = page("FlowDestination.tsx");
    for (const token of [
      "live:",
      "foto:",
      "beitrag:",
      "ReferenceHero",
      "ReferenceActionGrid",
      "Foto auswählen oder aufnehmen",
    ])
      expect(flows).toContain(token);
  });

  it("ends unknown realm and flow parameters in the 404 surface instead of falling back silently", () => {
    const realm = page("Realm.tsx");
    const flows = page("FlowDestination.tsx");
    for (const source of [realm, flows]) {
      expect(source).toContain('import NotFound from "@/pages/NotFound"');
      expect(source).toContain("if (invalid");
      expect(source).toContain("return <NotFound />");
    }
  });

  it("uses the binding seven-target mobile navigation shared with the reference shell", () => {
    const shellSource = readFileSync(resolve(root, "client/src/components/IdentificationShell.tsx"), "utf8");
    const nav = shellSource.slice(shellSource.indexOf('className="identification-navigation"'));
    for (const href of ["/explore", "/map", "/flow/foto", "/assistant", "/knowledge", "/community", "/profile"]) {
      expect(nav).toContain(`href="${href}"`);
    }
    expect(nav).not.toContain('href="/"');
    expect(shell).toContain('href="/marketplace"');
  });

  it("provides one reusable design language for the hero, choice cards and truthful empty states", () => {
    for (const token of [
      "ReferenceHero",
      "ReferenceActionGrid",
      "ReferenceEmptyState",
      "reference-tone--${tone}",
    ])
      expect(overlay).toContain(token);
    for (const token of [
      ".reference-hero",
      ".reference-action-grid",
      ".reference-empty-state",
      "--reference-botany",
      "--reference-aquarium",
      "--reference-terrarium",
      "--reference-ai",
    ])
      expect(styles).toContain(token);
    expect(overlay).toContain("reference-action--unavailable");
    expect(overlay).toContain('disabled aria-disabled="true"');
    expect(styles).toContain(".reference-action--unavailable");
  });

  it("keeps reference areas reusable and registers the separate canonical species-identification design", () => {
    expect(page("Explore.tsx")).toContain("explore-reference__hero");
    for (const file of ["Community.tsx", "Knowledge.tsx", "Realm.tsx"])
      expect(page(file)).toContain("ReferenceHero");
    for (const file of ["Community.tsx", "Realm.tsx"])
      expect(page(file)).toContain("ReferenceEmptyState");
    expect(page("Profile.tsx")).toContain("reference-page--botany");
    expect(app).toMatch(
      /path=\{"\/assistant"\}\s+component=\{AiHub\}/
    );
    expect(speciesView).toContain("identification-banner");
    expect(existsSync(resolve(root, "client/src/pages/Assistant.tsx"))).toBe(
      false
    );
  });

  it("routes every AI card to the real identification page instead of a hardcoded placeholder", () => {
    expect(page("FlowDestination.tsx")).not.toContain('href: "/assistant"');
    expect(page("FlowDestination.tsx")).not.toContain("platform.availability.useQuery");
    expect(page("Realm.tsx")).toContain('href: "/assistant"');
    expect(page("FlowDestination.tsx")).not.toContain(
      'Bildbestimmung wird vorbereitet'
    );
    expect(page("Realm.tsx")).not.toContain(
      'Bildbestimmung wird vorbereitet'
    );
    for (const source of [overlay, speciesView, page("FlowDestination.tsx"), page("Realm.tsx")]) {
      expect(source).not.toContain("KI kommt noch");
    }
    expect(overlay).toContain('action.status ?? "Demnächst"');
    expect(page("Realm.tsx")).toContain('aiAssistant !== "available"');
  });

  it("ships an idempotent guarded migration for the assistant quota and feedback tables", () => {
    const script = readFileSync(
      resolve(root, "scripts/db/apply-0016-species-identification.sh"),
      "utf8"
    );
    for (const token of [
      "operation",
      "requestStatus",
      "quotaDay",
      "quotaSlot",
      "species_identification_feedback",
      "assistant_usage_user_day_slot_unique",
      "2174a1f0163b8c8d537d18d415f159be79f7a77fc1aa2aa874671356ddb72c89",
    ])
      expect(script).toContain(token);
    expect(script).toContain("has_column");
    expect(script).toContain("has_table");
  });
});
