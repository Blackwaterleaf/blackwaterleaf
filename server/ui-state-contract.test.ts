import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatePanel } from "../client/src/components/StatePanel";

function routeSource(fileName: string) {
  return readFileSync(
    new URL(`../client/src/pages/${fileName}`, import.meta.url),
    "utf8"
  );
}

describe("honest UI state contract", () => {
  it("renders explicit status text and never invents fallback content", () => {
    const html = renderToStaticMarkup(
      React.createElement(StatePanel, {
        code: "FEED/EMPTY",
        title: "Keine echten Daten vorhanden",
        body: "Es werden keine Beiträge, Personen oder Interaktionen erfunden.",
      })
    );
    expect(html).toContain("FEED/EMPTY");
    expect(html).toContain("Keine echten Daten vorhanden");
    expect(html).toContain(
      "keine Beiträge, Personen oder Interaktionen erfunden"
    );
  });

  it("keeps the start page independent of feed, partner and status queries", () => {
    const home = routeSource("Home.tsx");
    for (const token of ["community.feed", "partners.homepage", "platform.availability", "FEED/CONNECT", "FEED/ERROR"]) {
      expect(home).not.toContain(token);
    }
    const community = routeSource("Community.tsx");
    expect(community).toContain('code="FEED/CONNECT"');
    expect(community).toContain('code="FEED/ERROR"');
  });

  it("declares authorization, loading and error states for Profile and each Realm", () => {
    const profile = routeSource("Profile.tsx");
    const realm = routeSource("Realm.tsx");
    for (const token of [
      "ProfileAuthOverlay",
      'data-state="server-auth-required"',
      'code="PROFILE/LOAD"',
      'code="PROFILE/ERROR"',
    ])
      expect(profile).toContain(token);
    for (const token of [
      'code="AUTH / REQUIRED"',
      'code="OBS/LOAD"',
      'code="OBS/ERROR"',
      "OBS / ${realm.api.toUpperCase()} / EMPTY",
    ])
      expect(realm).toContain(token);
  });

  it("declares real feed, knowledge and protected KI-identification states", () => {
    const community = routeSource("Community.tsx");
    const knowledge = routeSource("Knowledge.tsx");
    const speciesIdentification = routeSource("SpeciesIdentification.tsx") + readFileSync(new URL("../client/src/components/AiAccess.tsx", import.meta.url), "utf8");
    for (const token of [
      'code="FEED/CONNECT"',
      'code="FEED/ERROR"',
      'code="FEED / EMPTY"',
    ])
      expect(community).toContain(token);
    for (const token of [
      'code="KNOWLEDGE/CONNECT"',
      'code="KNOWLEDGE/ERROR"',
      "knowledge-empty-note",
    ])
      expect(knowledge).toContain(token);
    for (const token of [
      "trpc.platform.availability.useQuery",
      "trpc.profile.consents.useQuery",
      "trpc.assistant.quota.useQuery",
      "KI-Verfügbarkeit wird geprüft",
      "Es wird keine Scheinanalyse gestartet",
      "ai_processing",
    ])
      expect(speciesIdentification).toContain(token);
  });
});
