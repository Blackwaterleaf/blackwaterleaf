import { z } from "zod";

export const speciesIdentificationRealmSchema = z.enum([
  "botany",
  "aquarium",
  "terrarium",
]);

export const speciesIdentificationImageSchema = z
  .object({
    imageBase64: z.string().trim().min(1),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  })
  .strict();

export const speciesIdentifyInputSchema = z
  .object({
    clientRequestId: z.string().uuid(),
    images: z.array(speciesIdentificationImageSchema).min(1).max(3),
    note: z.string().trim().max(500).optional(),
    /** Optional realm hint from the UI; used when the model omits candidate realms. */
    realm: speciesIdentificationRealmSchema.optional(),
  })
  .strict();

export const speciesIdentificationCandidateSchema = z
  .object({
    scientificName: z.string().trim().min(1).max(160),
    commonNames: z.array(z.string().trim().min(1).max(160)).max(12),
    confidence: z.number().finite().min(0).max(100).nullable(),
    features: z.array(z.string().trim().min(1).max(500)).max(12),
    // Optional in raw model output; normalizeSpeciesModelOutput fills it from the caller context.
    realm: speciesIdentificationRealmSchema.optional(),
  })
  .strict();

/**
 * The model may return no candidates when the submitted images do not permit a
 * sufficiently cautious identification. No fallback candidates are created.
 */
export const speciesIdentificationModelOutputSchema = z
  .object({
    candidates: z.array(speciesIdentificationCandidateSchema).max(3),
  })
  .strict();

export const speciesIdentificationResultSchema = z
  .object({
    usageId: z.number().int().positive(),
    candidates: z.array(speciesIdentificationCandidateSchema).max(3),
    disclaimer: z.string().min(1),
    model: z.string().min(1).max(96),
    xpAwarded: z.number().int().nonnegative(),
  })
  .strict();

export type SpeciesIdentificationInput = z.infer<
  typeof speciesIdentifyInputSchema
>;
export type SpeciesIdentificationCandidate = z.infer<
  typeof speciesIdentificationCandidateSchema
>;
export type SpeciesIdentificationModelOutput = z.infer<
  typeof speciesIdentificationModelOutputSchema
>;
export type SpeciesIdentificationResult = z.infer<
  typeof speciesIdentificationResultSchema
>;

export type SpeciesIdentificationRealm = z.infer<
  typeof speciesIdentificationRealmSchema
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Small vision models wrap JSON in ``` fences, add a short sentence before the
 * object or leave trailing commas. Extract the first balanced JSON object from
 * a free-text answer so a perfectly usable identification is not discarded.
 */
export function extractJsonPayload(text: string): unknown | null {
  if (typeof text !== "string") return null;
  let trimmed = text.trim();
  if (!trimmed) return null;
  trimmed = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const attempt = (candidate: string): unknown | null => {
    try {
      return JSON.parse(candidate);
    } catch {
      try {
        return JSON.parse(candidate.replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  };
  const direct = attempt(trimmed);
  if (direct !== null) return direct;

  const start = trimmed.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return attempt(trimmed.slice(start, index + 1));
    }
  }
  return null;
}

function firstValue(raw: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return undefined;
}

function textList(value: unknown, maxItems: number, maxLength: number): string[] {
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;]/) : [];
  return items
    .filter((item): item is string => typeof item === "string")
    .map(item => item.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function confidence(value: unknown): number | null {
  let parsed: number;
  if (typeof value === "number") parsed = value;
  else if (typeof value === "string") {
    const match = value.replace(",", ".").match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    parsed = Number(match[0]);
  } else return null;
  if (!Number.isFinite(parsed)) return null;
  // Models sometimes answer with a 0–1 probability instead of 0–100.
  if (parsed > 0 && parsed <= 1) parsed *= 100;
  if (parsed < 0 || parsed > 100) return null;
  return Math.round(parsed * 10) / 10;
}

const REALM_ALIASES: Record<string, SpeciesIdentificationRealm> = {
  botany: "botany", plant: "botany", plants: "botany", pflanze: "botany", pflanzen: "botany",
  terrestrial_plant: "botany", flora: "botany",
  aquarium: "aquarium", aquatics: "aquarium", aquatic: "aquarium", fish: "aquarium", fisch: "aquarium",
  wasserpflanze: "aquarium", aquatic_plant: "aquarium", marine: "aquarium",
  terrarium: "terrarium", terrariums: "terrarium", reptile: "terrarium", reptil: "terrarium",
  amphibian: "terrarium", amphibie: "terrarium", vivarium: "terrarium",
};

export function normalizeRealm(value: unknown, fallback: SpeciesIdentificationRealm): SpeciesIdentificationRealm {
  if (typeof value !== "string") return fallback;
  return REALM_ALIASES[value.trim().toLowerCase().replace(/[\s-]+/g, "_")] ?? fallback;
}

export const SPECIES_JSON_INSTRUCTION =
  'Antworte ausschließlich mit genau einem JSON-Objekt (ohne Codeblöcke, ohne Text davor oder danach) im Format {"candidates":[{"scientificName":string,"commonNames":string[],"confidence":number|null,"features":string[],"realm":"botany"|"aquarium"|"terrarium"}]}. Gib höchstens 3 Kandidaten zurück; wenn keine vorsichtige Einordnung möglich ist: {"candidates":[]}.';

/**
 * Tolerantly maps a parsed model answer onto the strict candidate schema:
 * alternate key names, string confidences, 0–1 probabilities, comma strings
 * and unknown realms are repaired; anything else is rejected.
 */
export function normalizeSpeciesModelOutput(
  parsed: unknown,
  fallbackRealm: SpeciesIdentificationRealm = "botany"
): SpeciesIdentificationModelOutput | null {
  if (!isRecord(parsed)) return null;
  // Unknown top-level fields (e.g. an "inventedFallback") mark a fabricated
  // answer – such payloads are rejected instead of silently stripped.
  const allowedKeys = new Set(["candidates", "results", "species", "matches", "scientificName", "scientific_name", "name", "commonNames", "common_name", "confidence", "certainty", "features", "merkmale", "realm"]);
  if (Object.keys(parsed).some(key => !allowedKeys.has(key))) return null;
  const list = Array.isArray(parsed.candidates)
    ? parsed.candidates
    : isRecord(parsed) && firstValue(parsed, ["results", "species", "matches"]) !== undefined && Array.isArray(firstValue(parsed, ["results", "species", "matches"]))
      ? (firstValue(parsed, ["results", "species", "matches"]) as unknown[])
      : isRecord(parsed) && firstValue(parsed, ["scientificName", "scientific_name", "name"])
        ? [parsed]
        : null;
  if (!list) return null;

  const candidates = list
    .map(raw => {
      if (!isRecord(raw)) return null;
      const scientificName = firstValue(raw, ["scientificName", "scientific_name", "name", "species", "art"]);
      if (typeof scientificName !== "string" || !scientificName.trim()) return null;
      return {
        scientificName: scientificName.trim().slice(0, 160),
        commonNames: textList(firstValue(raw, ["commonNames", "common_names", "commonName", "common_name", "vernacular", "namen"]), 12, 160),
        confidence: confidence(firstValue(raw, ["confidence", "certainty", "probability", "sicherheit", "score"])),
        features: textList(firstValue(raw, ["features", "merkmale", "traits", "characteristics"]), 12, 500),
        realm: normalizeRealm(firstValue(raw, ["realm", "bereich", "context", "category"]), fallbackRealm),
      };
    })
    .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
    .slice(0, 3);

  const result = speciesIdentificationModelOutputSchema.safeParse({ candidates });
  return result.success ? result.data : null;
}
