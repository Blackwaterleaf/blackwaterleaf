import type { PrivateHabitatInput } from "@shared/blackwaterleaf-contract-v1";
import { Box, Fish, Pencil, Plus, Save, Sprout } from "lucide-react";
import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { habitatText, useI18n, type HabitatCopy } from "@/i18n";
import { Pagination } from "@/components/Pagination";

type HabitatKind = PrivateHabitatInput["kind"];
type HabitatRecord = {
  id: string;
  ownerId: string;
  kind: HabitatKind;
  name: string;
  details: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};
type FormValues = Record<string, string> & { kind: HabitatKind; name: string };

const META: Record<HabitatKind, { accent: string; icon: typeof Fish }> = {
  aquarium: { accent: "cyan", icon: Fish },
  plant: { accent: "mint", icon: Sprout },
  terrarium: { accent: "gold", icon: Box },
};

const FIELDS: Record<
  HabitatKind,
  { label: string; key: string; kind?: "number" | "textarea"; hint?: string }[]
> = {
  aquarium: [
    { label: "Name des Aquariums", key: "name" },
    { label: "Volumen", key: "volumeLiters", kind: "number", hint: "Liter" },
    { label: "Maße", key: "dimensions", hint: "L × B × H in cm" },
    { label: "Temperatur", key: "temperatureC", kind: "number", hint: "°C" },
    { label: "pH", key: "ph", kind: "number" },
    { label: "GH", key: "gh", kind: "number", hint: "°dGH" },
    { label: "KH", key: "kh", kind: "number", hint: "°dKH" },
    { label: "Nitrit", key: "nitriteMgL", kind: "number", hint: "mg/l" },
    { label: "Nitrat", key: "nitrateMgL", kind: "number", hint: "mg/l" },
    { label: "Leitwert", key: "conductivityUs", kind: "number", hint: "µS/cm" },
    {
      label: "Besatz",
      key: "occupants",
      kind: "textarea",
      hint: "Tiere, Anzahl, Varianten",
    },
    {
      label: "Pflanzen",
      key: "plants",
      kind: "textarea",
      hint: "Arten oder Gruppen",
    },
    {
      label: "Technik",
      key: "equipment",
      kind: "textarea",
      hint: "Filter, Licht, Heizer, CO₂ …",
    },
    { label: "Notizen", key: "notes", kind: "textarea" },
  ],
  plant: [
    { label: "Name der Pflanze", key: "name" },
    { label: "Botanischer Name", key: "scientificName" },
    { label: "Anzahl", key: "quantity", kind: "number" },
    { label: "Standort", key: "location", hint: "z. B. Fenster Ost" },
    { label: "Substrat", key: "substrate", kind: "textarea" },
    { label: "Topfgröße", key: "potSizeCm", kind: "number", hint: "cm" },
    { label: "Licht", key: "light", hint: "hell, indirekt …" },
    { label: "Gießen", key: "watering", kind: "textarea" },
    { label: "Luftfeuchte", key: "humidityPercent", kind: "number", hint: "%" },
    { label: "Temperatur", key: "temperatureC", kind: "number", hint: "°C" },
    { label: "Düngung", key: "fertilizer", kind: "textarea" },
    { label: "Notizen", key: "notes", kind: "textarea" },
  ],
  terrarium: [
    { label: "Name des Terrariums", key: "name" },
    { label: "Volumen", key: "volumeLiters", kind: "number", hint: "Liter" },
    { label: "Maße", key: "dimensions", hint: "L × B × H in cm" },
    {
      label: "Tagtemperatur",
      key: "dayTemperatureC",
      kind: "number",
      hint: "°C",
    },
    {
      label: "Nachttemperatur",
      key: "nightTemperatureC",
      kind: "number",
      hint: "°C",
    },
    { label: "Luftfeuchte", key: "humidityPercent", kind: "number", hint: "%" },
    {
      label: "Bewohner",
      key: "occupants",
      kind: "textarea",
      hint: "Art, Anzahl, Geschlecht",
    },
    { label: "Pflanzen", key: "plants", kind: "textarea" },
    { label: "Substrat", key: "substrate", kind: "textarea" },
    {
      label: "Technik",
      key: "equipment",
      kind: "textarea",
      hint: "Licht, Beregnung, Heizung …",
    },
    { label: "Notizen", key: "notes", kind: "textarea" },
  ],
};

function blankForm(kind: HabitatKind): FormValues {
  return { kind, name: "" };
}

function stringValue(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function recordToForm(record: HabitatRecord): FormValues {
  const details = record.details as Record<string, unknown>;
  const form: FormValues = { kind: record.kind, name: record.name };
  for (const field of FIELDS[record.kind]) {
    if (field.key !== "name") form[field.key] = stringValue(details[field.key]);
  }
  if (record.kind === "aquarium" || record.kind === "terrarium") {
    form.dimensions = [
      details.lengthCm,
      details.widthCm,
      details.heightCm,
    ].every(value => value !== null && value !== undefined)
      ? `${details.lengthCm} × ${details.widthCm} × ${details.heightCm}`
      : "";
  }
  return form;
}

function numberOrNull(value: string) {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed.replace(",", "."));
}

function textOrNull(value: string) {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function dimensions(value: string) {
  const values = value
    .split(/[x×]/i)
    .map(item => Number(item.trim().replace(",", ".")));
  return values.length === 3 && values.every(Number.isFinite)
    ? { lengthCm: values[0], widthCm: values[1], heightCm: values[2] }
    : { lengthCm: null, widthCm: null, heightCm: null };
}

function inputFromForm(form: FormValues): PrivateHabitatInput {
  if (form.kind === "aquarium") {
    return {
      kind: "aquarium",
      name: form.name.trim(),
      details: {
        volumeLiters: numberOrNull(form.volumeLiters ?? ""),
        ...dimensions(form.dimensions ?? ""),
        occupants: textOrNull(form.occupants ?? ""),
        plants: textOrNull(form.plants ?? ""),
        temperatureC: numberOrNull(form.temperatureC ?? ""),
        ph: numberOrNull(form.ph ?? ""),
        gh: numberOrNull(form.gh ?? ""),
        kh: numberOrNull(form.kh ?? ""),
        nitriteMgL: numberOrNull(form.nitriteMgL ?? ""),
        nitrateMgL: numberOrNull(form.nitrateMgL ?? ""),
        conductivityUs: numberOrNull(form.conductivityUs ?? ""),
        equipment: textOrNull(form.equipment ?? ""),
        notes: textOrNull(form.notes ?? ""),
      },
    };
  }
  if (form.kind === "plant") {
    return {
      kind: "plant",
      name: form.name.trim(),
      details: {
        scientificName: textOrNull(form.scientificName ?? ""),
        quantity: numberOrNull(form.quantity ?? ""),
        location: textOrNull(form.location ?? ""),
        substrate: textOrNull(form.substrate ?? ""),
        potSizeCm: numberOrNull(form.potSizeCm ?? ""),
        light: textOrNull(form.light ?? ""),
        watering: textOrNull(form.watering ?? ""),
        humidityPercent: numberOrNull(form.humidityPercent ?? ""),
        temperatureC: numberOrNull(form.temperatureC ?? ""),
        fertilizer: textOrNull(form.fertilizer ?? ""),
        notes: textOrNull(form.notes ?? ""),
      },
    };
  }
  return {
    kind: "terrarium",
    name: form.name.trim(),
    details: {
      volumeLiters: numberOrNull(form.volumeLiters ?? ""),
      ...dimensions(form.dimensions ?? ""),
      occupants: textOrNull(form.occupants ?? ""),
      plants: textOrNull(form.plants ?? ""),
      dayTemperatureC: numberOrNull(form.dayTemperatureC ?? ""),
      nightTemperatureC: numberOrNull(form.nightTemperatureC ?? ""),
      humidityPercent: numberOrNull(form.humidityPercent ?? ""),
      substrate: textOrNull(form.substrate ?? ""),
      equipment: textOrNull(form.equipment ?? ""),
      notes: textOrNull(form.notes ?? ""),
    },
  };
}

function numericSummary(value: unknown, suffix: string) {
  return typeof value === "number" && Number.isFinite(value)
    ? `${value} ${suffix}`
    : null;
}

export function summarizeHabitat(
  record: Pick<HabitatRecord, "kind" | "details">,
  copy: HabitatCopy
) {
  const details = record.details as Record<string, unknown>;
  if (record.kind === "aquarium")
    return [
      numericSummary(details.volumeLiters, "L"),
      numericSummary(details.temperatureC, "°C"),
      typeof details.ph === "number" && Number.isFinite(details.ph)
        ? `pH ${details.ph}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  if (record.kind === "plant")
    return [details.scientificName, details.location]
      .filter(Boolean)
      .join(" · ");
  return [
    numericSummary(details.volumeLiters, "L"),
    numericSummary(details.humidityPercent, copy.relativeHumidity),
    numericSummary(details.dayTemperatureC, "°C"),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function HabitatProfiles({
  kind,
  view,
}: {
  kind: HabitatKind;
  view: "list" | "create";
}) {
  const auth = useAuth();
  const { locale } = useI18n();
  const copy = habitatText(locale);
  const utils = trpc.useUtils();
  const [form, setForm] = useState<FormValues | null>(() =>
    view === "create" ? blankForm(kind) : null
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const habitats = trpc.habitats.mine.useQuery(undefined, {
    enabled: auth.isAuthenticated && view === "list" && !form,
    retry: false,
    select: records => records.filter(record => record.kind === kind),
  });
  const create = trpc.habitats.create.useMutation();
  const update = trpc.habitats.update.useMutation();
  const records = (habitats.data ?? []) as unknown as HabitatRecord[];
  const pageSize = 5;
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleRecords = records.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize
  );
  const Icon = META[kind].icon;

  const startNew = () => {
    setForm(blankForm(kind));
    setEditingId(null);
    setStatus(null);
  };
  const startEdit = (record: HabitatRecord) => {
    setForm(recordToForm(record));
    setEditingId(Number(record.id));
    setStatus(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setStatus(null);
    try {
      const input = inputFromForm(form);
      if (editingId) await update.mutateAsync({ id: editingId, ...input });
      else await create.mutateAsync(input);
      await utils.habitats.mine.invalidate();
      setForm(view === "create" ? blankForm(kind) : null);
      setEditingId(null);
      setPage(0);
      setStatus(editingId ? copy.updated : copy.saved);
    } catch {
      setStatus(copy.saveFailed);
    }
  };

  return (
    <section
      className="account-section habitat-section"
      aria-label={copy.kinds[kind].plural}
    >
      <h2>{copy.kinds[kind].plural}</h2>
      <div className="habitat-body">
        <p className="habitat-intro">
          {locale === "de"
            ? "Nur deine eigenen Anlagen in diesem Bereich. Angaben und Messwerte bleiben privat."
            : "Only your own habitats in this realm. Details and measurements stay private."}
        </p>
        {!form ? (
          <button type="button" className="secondary-action" onClick={startNew}>
            <Icon size={18} />
            <Plus size={14} />
            {copy.kinds[kind].label} {copy.createTitle}
          </button>
        ) : null}
        {view === "list" &&
          !form &&
          (habitats.isLoading ? (
            <p className="form-status" role="status">
              {copy.loading}
            </p>
          ) : habitats.isError ? (
            <p className="form-status" role="alert">
              {locale === "de"
                ? "Deine Anlagen konnten nicht geladen werden."
                : "Your habitats could not be loaded."}
            </p>
          ) : records.length ? (
            <>
              <div className="habitat-list">
                {visibleRecords.map(record => {
                  const meta = META[record.kind];
                  const Icon = meta.icon;
                  return (
                    <article
                      key={record.id}
                      className={`habitat-record habitat-record--${meta.accent}`}
                    >
                      <Icon size={19} />
                      <div>
                        <small>
                          {copy.kinds[record.kind].label.toUpperCase()}
                        </small>
                        <strong>{record.name}</strong>
                        <p>{summarizeHabitat(record, copy) || copy.noValues}</p>
                        <details>
                          <summary>
                            {locale === "de"
                              ? "Angaben und Messwerte"
                              : "Details and measurements"}
                          </summary>
                          <dl>
                            {FIELDS[record.kind]
                              .filter(field => field.key !== "name")
                              .map(field => {
                                const value = recordToForm(record)[field.key];
                                const fieldCopy =
                                  copy.fields[record.kind][field.key];
                                return value === "" ||
                                  value === undefined ? null : (
                                  <div key={field.key} className="metric-row">
                                    <dt>
                                      {fieldCopy.label}
                                      {fieldCopy.hint
                                        ? ` · ${fieldCopy.hint}`
                                        : ""}
                                    </dt>
                                    <dd>{value}</dd>
                                  </div>
                                );
                              })}
                          </dl>
                        </details>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`${record.name} ${copy.editSuffix}`}
                        onClick={() => startEdit(record)}
                      >
                        <Pencil size={15} />
                      </button>
                    </article>
                  );
                })}
              </div>
              <Pagination
                page={currentPage}
                hasNextPage={currentPage + 1 < pageCount}
                onPageChange={setPage}
                label={locale === "de" ? "Seiten der Anlagen" : "Habitat pages"}
                locale={locale}
              />
            </>
          ) : (
            <p className="habitat-empty">{copy.empty}</p>
          ))}

        {form ? (
          <form className="habitat-editor" onSubmit={save}>
            <div className="form-heading">
              <div>
                <p className="eyebrow">
                  [{editingId ? copy.privateEdit : copy.privateSetup}]
                </p>
                <h2>
                  {editingId
                    ? `${copy.kinds[form.kind].label} ${copy.editSuffix}`
                    : `${copy.kinds[form.kind].label} ${copy.createTitle}`}
                </h2>
              </div>
              <button
                type="button"
                className="secondary-action"
                onClick={() => {
                  setForm(null);
                  setEditingId(null);
                }}
              >
                {copy.cancel}
              </button>
            </div>
            <div className="form-grid">
              {FIELDS[form.kind].map(field => {
                const fieldCopy = copy.fields[form.kind][field.key];
                return (
                  <label
                    className={`field ${field.kind === "textarea" ? "field--wide" : ""}`}
                    key={field.key}
                  >
                    <span>
                      {fieldCopy.label}
                      {fieldCopy.hint ? ` · ${fieldCopy.hint}` : ""}
                    </span>
                    {field.kind === "textarea" ? (
                      <textarea
                        rows={3}
                        value={form[field.key] ?? ""}
                        onChange={event =>
                          setForm(current =>
                            current
                              ? { ...current, [field.key]: event.target.value }
                              : current
                          )
                        }
                      />
                    ) : (
                      <input
                        type={field.kind === "number" ? "number" : "text"}
                        step="any"
                        required={field.key === "name"}
                        value={form[field.key] ?? ""}
                        onChange={event =>
                          setForm(current =>
                            current
                              ? { ...current, [field.key]: event.target.value }
                              : current
                          )
                        }
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <button
              type="submit"
              className="primary-action"
              disabled={create.isPending || update.isPending}
            >
              <Save size={16} />
              {create.isPending || update.isPending
                ? copy.saving
                : editingId
                  ? copy.update
                  : copy.save}
            </button>
          </form>
        ) : null}
        {status ? (
          <p className="form-status" role="status">
            {status}
          </p>
        ) : null}
      </div>
    </section>
  );
}
