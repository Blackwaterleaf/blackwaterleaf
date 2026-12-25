import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PRIVACY_POLICY_VERSION } from "../shared/const";
import { safeReturnTo } from "../shared/returnTo";
import {
  extractJsonPayload,
  normalizeSpeciesModelOutput,
  speciesIdentifyInputSchema,
} from "../shared/species-identification";
import { logAssistantFailure, parseSpeciesIdentificationModelOutput } from "./routers/assistant";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const candidate = {
  scientificName: "Taxiphyllum barbieri",
  commonNames: ["Javafarn"],
  confidence: 78,
  features: ["lanzettliche Blätter"],
  realm: "botany",
};

describe("robust species identification parsing", () => {
  it("extracts JSON from code fences and surrounding prose", () => {
    expect(extractJsonPayload('```json\n{"candidates":[]}\n```')).toEqual({ candidates: [] });
    expect(extractJsonPayload('Hier ist die Bestimmung:\n{"candidates":[{"a":"}"}]}\nDanke')).toEqual({ candidates: [{ a: "}" }] });
    expect(extractJsonPayload("```\n{\"candidates\":[],}\n```")).toEqual({ candidates: [] });
    expect(extractJsonPayload("kein json")).toBeNull();
  });

  it("accepts fenced answers through the router parser", () => {
    const raw = "```json\n" + JSON.stringify({ candidates: [candidate] }) + "\n```";
    expect(parseSpeciesIdentificationModelOutput(raw)).toEqual({ candidates: [candidate] });
  });

  it("repairs common small-model deviations", () => {
    const normalized = normalizeSpeciesModelOutput({
      candidates: [
        { scientificName: " Limnobium laevigatum ", commonNames: "Sumpfschraube, Froschbiss", confidence: "85 %", features: "Schwimmblätter", realm: "aquatics" },
        { scientific_name: "Vesicularia dubyana", confidence: 0.42, realm: "unbekannt" },
      ],
    });
    expect(normalized).toEqual({
      candidates: [
        { scientificName: "Limnobium laevigatum", commonNames: ["Sumpfschraube", "Froschbiss"], confidence: 85, features: ["Schwimmblätter"], realm: "aquarium" },
        { scientificName: "Vesicularia dubyana", commonNames: [], confidence: 42, features: [], realm: "botany" },
      ],
    });
  });

  it("uses the caller's realm hint and wraps a single candidate", () => {
    expect(normalizeSpeciesModelOutput({ scientificName: "Eublepharis macularius", confidence: 60 }, "terrarium")?.candidates[0]).toMatchObject({ realm: "terrarium", scientificName: "Eublepharis macularius" });
    expect(normalizeSpeciesModelOutput({ results: [{ name: "Danio rerio", confidence: null }] }, "aquarium")?.candidates).toHaveLength(1);
  });

  it("drops impossible confidences and rejects fabricated structures", () => {
    const normalized = normalizeSpeciesModelOutput({ candidates: [{ scientificName: "X y", confidence: 140 }] });
    expect(normalized?.candidates[0].confidence).toBeNull();
    expect(normalizeSpeciesModelOutput({ candidates: [{ confidence: 50 }] })).toEqual({ candidates: [] });
    expect(normalizeSpeciesModelOutput({ candidates: [], inventedFallback: true })).toBeNull();
    expect(normalizeSpeciesModelOutput({ text: "nur Prosa" })).toBeNull();
    expect(normalizeSpeciesModelOutput(null)).toBeNull();
  });

  it("still rejects answers without any usable JSON", () => {
    expect(() => parseSpeciesIdentificationModelOutput("Ich bin mir nicht sicher.")).toThrow(/invalid_model_response/);
  });

  it("accepts an optional realm hint in the strict input schema", () => {
    expect(speciesIdentifyInputSchema.parse({ clientRequestId: crypto.randomUUID(), images: [{ imageBase64: "abc", mimeType: "image/jpeg" }], realm: "aquarium" }).realm).toBe("aquarium");
    expect(() => speciesIdentifyInputSchema.parse({ clientRequestId: crypto.randomUUID(), images: [{ imageBase64: "abc", mimeType: "image/jpeg" }], realm: "space" })).toThrow();
  });
});

describe("login return paths", () => {
  it("accepts only same-site absolute paths", () => {
    expect(safeReturnTo("/assistant")).toBe("/assistant");
    expect(safeReturnTo("/assistant?tab=chat")).toBe("/assistant?tab=chat");
    expect(safeReturnTo("//evil.example")).toBeNull();
    expect(safeReturnTo("/\\evil.example")).toBeNull();
    expect(safeReturnTo("https://evil.example")).toBeNull();
    expect(safeReturnTo("assistant")).toBeNull();
    expect(safeReturnTo(`/${"a".repeat(300)}`)).toBeNull();
    expect(safeReturnTo(42)).toBeNull();
  });
});

describe("assistant failure logging", () => {
  it("logs only structured metadata, never the payload", () => {
    const logged: string[] = [];
    const original = console.error;
    console.error = (line: string) => logged.push(line);
    try {
      logAssistantFailure("assistant_species_identify_failed", { operation: "species_identify", usageId: 7, model: "m", code: "invalid_model_response" });
    } finally {
      console.error = original;
    }
    const entry = JSON.parse(logged[0]);
    expect(entry).toMatchObject({ event: "assistant_species_identify_failed", operation: "species_identify", usageId: 7, code: "invalid_model_response" });
  });
});

describe("assistant UI wiring", () => {
  it("no longer shows a static 'Transparent gesperrt' subtitle", () => {
    const i18n = read("client/src/i18n.tsx");
    expect(i18n).not.toMatch(/Transparent gesperrt|Transparently locked/);
    expect(i18n).toContain('"world.assistant.subtitle": "Artenbestimmung & KI-Chat"');
    expect(i18n).toContain("world.assistant.unavailable");
  });

  it("ties the AI tile to platform.availability and routes /assistant to the hub", () => {
    const explore = read("client/src/pages/Explore.tsx");
    expect(explore).toContain("platform.availability.useQuery");
    expect(explore).toContain('t("world.assistant.unavailable")');
    const app = read("client/src/App.tsx");
    expect(app).toMatch(/<Route path=\{"\/assistant"\} component=\{AiHub\} \/>/);
    const hub = read("client/src/pages/AiHub.tsx");
    expect(hub).toContain("AssistantChat");
    expect(hub).toContain("tab=chat");
  });

  it("offers one-click ai_processing consent on the assistant page and returns after login", () => {
    const gate = read("client/src/components/AiAccess.tsx");
    expect(gate).toContain('purpose: "ai_processing"');
    expect(gate).toContain("PRIVACY_POLICY_VERSION");
    expect(gate).toContain("startLogin(returnTo)");
    const page = read("client/src/pages/SpeciesIdentification.tsx");
    expect(page).toContain("<AiAccessNotice");
    expect(page).toContain('startLogin("/assistant")');
    expect(page).toContain("saveAssistantDraft");
    expect(page).toContain("loadAssistantDraft");
    const access = read("client/src/pages/AccountAccess.tsx");
    expect(access).toContain("safeReturnTo");
    expect(access).toContain("googleStartUrl(returnTo)");
    const google = read("server/googleAuth.ts");
    expect(google).toContain('safeReturnTo(queryParam(req, "returnTo"))');
    expect(PRIVACY_POLICY_VERSION).toBe("privacy-2026-09-16-v1");
  });
});
