import { useAuth } from "@/_core/hooks/useAuth";
import { HabitatProfiles } from "@/components/HabitatProfiles";
import { Pagination } from "@/components/Pagination";
import {
  ReferenceActionGrid,
  ReferenceEmptyState,
  ReferenceHero,
  type ReferenceAction,
  type ReferenceTone,
} from "@/components/ReferenceOverlay";
import { SmartDeviceDialog } from "@/components/SmartDeviceDialog";
import { StatePanel } from "@/components/StatePanel";
import { startLogin } from "@/const";
import { useI18n } from "@/i18n";
import { readImageAsBase64 } from "@/lib/files";
import { REFERENCE_ASSETS, WORLD_ASSETS } from "@/lib/worlds";
import { trpc } from "@/lib/trpc";
import NotFound from "@/pages/NotFound";
import {
  BookOpen,
  Bot,
  Camera,
  Fish,
  Leaf,
  LibraryBig,
  Plus,
  Save,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import "@/styles/realm-reference.css";

const REALMS = {
  botany: {
    api: "botany" as const,
    kind: "plant" as const,
    tone: "botany" as ReferenceTone,
    eyebrow: "Pflanzen & Pflege",
    title: "Grün verstehen.",
    subtitle: "Deine Pflanzensammlung an einem ruhigen Ort.",
    image: REFERENCE_ASSETS.botany,
    icon: Leaf,
  },
  aquarium: {
    api: "aquarium" as const,
    kind: "aquarium" as const,
    tone: "aquarium" as ReferenceTone,
    eyebrow: "Wasser & Leben",
    title: "Wasser im Gleichgewicht.",
    subtitle: "Becken, Wasserwerte und Unterwasserwelt an einem Ort.",
    image: REFERENCE_ASSETS.aquarium,
    icon: Fish,
  },
  terrarium: {
    api: "terrarium" as const,
    kind: "terrarium" as const,
    tone: "terrarium" as ReferenceTone,
    eyebrow: "Terraristik & Klima",
    title: "Regenwald im Kleinen.",
    subtitle:
      "Naturnahe Lebensräume, Klima und Bepflanzung an einem ruhigen Ort.",
    image: REFERENCE_ASSETS.terrarium,
    icon: Sprout,
  },
};

type RealmKey = keyof typeof REALMS;
type RealmView = "habitats" | "new-habitat" | "observations" | "capture";
const PAGE_SIZE = 5;
const AI_DOWN_STATUS = "KI gerade nicht verfügbar";
const VIEW_PARAMS: Record<RealmView, string> = {
  habitats: "collection",
  "new-habitat": "create",
  observations: "observations",
  capture: "capture",
};

function newClientId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `bwl-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function viewFromLocation(search: string): RealmView | null {
  const query = new URLSearchParams(search);
  if (query.get("capture") === "1") return "capture";
  if (query.get("create") === "1") return "new-habitat";
  if (query.get("observations") === "1") return "observations";
  if (query.get("collection") === "1") return "habitats";
  const hash =
    typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return hash === "habitats" ||
    hash === "new-habitat" ||
    hash === "observations" ||
    hash === "capture"
    ? hash
    : null;
}

function actionsFor(realm: RealmKey, aiDown = false): ReferenceAction[] {
  const aiStatus = (action: ReferenceAction): ReferenceAction =>
    aiDown && action.href === "/assistant"
      ? { ...action, unavailable: true, status: AI_DOWN_STATUS }
      : action;
  if (realm === "botany")
    return [
      {
        title: "Meine Pflanzen",
        note: "Private Sammlung öffnen",
        icon: LibraryBig,
        image: WORLD_ASSETS.botany,
        href: "/world/botany?collection=1",
      },
      {
        title: "Pflanze hinzufügen",
        note: "Pflanze privat anlegen",
        icon: Plus,
        image: REFERENCE_ASSETS.botany,
        href: "/world/botany?create=1",
      },
      aiStatus({
        title: "Pflanze bestimmen",
        note: "Pflanze per Foto bestimmen",
        icon: Leaf,
        image: REFERENCE_ASSETS.ai,
        href: "/assistant",
      }),
      {
        title: "Pflegewissen",
        note: "Quellenwissen öffnen",
        icon: BookOpen,
        image: WORLD_ASSETS.botany,
        href: "/knowledge",
      },
    ];
  if (realm === "aquarium")
    return [
      {
        title: "Meine Aquarien",
        note: "Eigene Becken öffnen",
        icon: Fish,
        image: WORLD_ASSETS.aquarium,
        href: "/world/aquarium?collection=1",
      },
      {
        title: "Aquarium hinzufügen",
        note: "Neues Becken anlegen",
        icon: Plus,
        image: REFERENCE_ASSETS.aquarium,
        href: "/world/aquarium?create=1",
      },
      {
        title: "Wasserwerte",
        note: "Messwerte deiner Becken öffnen",
        icon: LibraryBig,
        image: REFERENCE_ASSETS.aquarium,
        href: "/world/aquarium?collection=1",
      },
      aiStatus({
        title: "KI zur Aquaristik",
        note: "Foto bestimmen oder Frage stellen",
        icon: Bot,
        image: REFERENCE_ASSETS.ai,
        href: "/assistant",
      }),
    ];
  return [
    {
      title: "Meine Terrarien",
      note: "Private Sammlung öffnen",
      icon: Sprout,
      image: WORLD_ASSETS.terrarium,
      href: "/world/terrarium?collection=1",
    },
    {
      title: "Terrarium hinzufügen",
      note: "Terrarium privat anlegen",
      icon: Plus,
      image: REFERENCE_ASSETS.terrarium,
      href: "/world/terrarium?create=1",
    },
    {
      title: "Terrarium fotografieren",
      note: "Foto sicher auswählen",
      icon: Camera,
      image: WORLD_ASSETS.terrarium,
      href: "/flow/foto?realm=terrarium",
    },
    aiStatus({
      title: "KI zur Terraristik",
      note: "Foto bestimmen oder Frage stellen",
      icon: Bot,
      image: REFERENCE_ASSETS.ai,
      href: "/assistant",
    }),
  ];
}

export default function Realm() {
  const params = useParams<{ realm: string }>();
  const invalidRealm = !params.realm || !(params.realm in REALMS);
  if (invalidRealm) return <NotFound />;
  const realmKey = params.realm as RealmKey;
  return <RealmContent key={realmKey} realmKey={realmKey} />;
}

function RealmContent({ realmKey }: { realmKey: RealmKey }) {
  const realm = REALMS[realmKey];
  const auth = useAuth();
  const { locale, t } = useI18n();
  const [, navigate] = useLocation();
  const search = useSearch();
  const [view, setView] = useState<RealmView | null>(() =>
    viewFromLocation(search)
  );
  const [page, setPage] = useState(0);
  const observations = trpc.observations.mine.useQuery(
    { realm: realm.api },
    { enabled: auth.isAuthenticated && view === "observations", retry: false }
  );
  const platform = trpc.platform.availability.useQuery(undefined, {
    staleTime: 60_000,
  });
  const aiDown = platform.data
    ? platform.data.aiAssistant !== "available"
    : false;
  const pageCount = Math.max(
    1,
    Math.ceil((observations.data?.length ?? 0) / PAGE_SIZE)
  );
  const currentPage = Math.min(page, pageCount - 1);
  const visibleObservations =
    observations.data?.slice(
      currentPage * PAGE_SIZE,
      (currentPage + 1) * PAGE_SIZE
    ) ?? [];
  const openView = (next: RealmView) => {
    setPage(0);
    setView(next);
    navigate(`/world/${realmKey}?${VIEW_PARAMS[next]}=1`);
  };
  const closeView = () => {
    setView(null);
    navigate(`/world/${realmKey}`, { replace: true });
  };

  useEffect(() => {
    const followHash = () => {
      setPage(0);
      setView(viewFromLocation(search));
    };
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [search]);

  return (
    <div className={`reference-page reference-page--${realm.tone}`}>
      <ReferenceHero
        tone={realm.tone}
        image={realm.image}
        eyebrow={realm.eyebrow}
        title={realm.title}
        subtitle={realm.subtitle}
        icon={realm.icon}
      />
      <ReferenceActionGrid
        tone={realm.tone}
        actions={actionsFor(realmKey, aiDown)}
        heading={
          locale === "de"
            ? realmKey === "botany"
              ? "Meine Botanik"
              : realmKey === "aquarium"
                ? "Mein Aquarium"
                : "Mein Terrarium"
            : realmKey === "botany"
              ? "My botany"
              : realmKey === "aquarium"
                ? "My aquarium"
                : "My terrarium"
        }
      />
      <div className="reference-after-actions">
        <button
          type="button"
          className="secondary-action"
          aria-expanded={view === "observations"}
          aria-controls="observations"
          onClick={() => openView("observations")}
        >
          <LibraryBig size={16} />
          {locale === "de" ? "Beobachtungen öffnen" : "Open observations"}
        </button>
        <button
          type="button"
          className="secondary-action"
          aria-expanded={view === "capture"}
          aria-controls="capture"
          onClick={() => openView("capture")}
        >
          <Plus size={16} />
          {locale === "de" ? "Beobachtung erfassen" : "Capture observation"}
        </button>
        {auth.isAuthenticated && realmKey === "aquarium" ? (
          <SmartDeviceDialog />
        ) : null}
      </div>
      {view ? (
        <section
          id={view}
          className="reference-after-actions"
          aria-label={locale === "de" ? "Geöffneter Bereich" : "Opened section"}
        >
          <button
            type="button"
            className="secondary-action"
            onClick={closeView}
          >
            {locale === "de" ? "Bereich schließen" : "Close section"}
          </button>
          {!auth.isAuthenticated ? (
            <ReferenceEmptyState
              tone={realm.tone}
              code="AUTH / REQUIRED"
              title={t("realm.signedOut")}
              body={t("home.truth.body")}
              action={
                <button
                  type="button"
                  className="primary-action"
                  onClick={startLogin}
                >
                  <ShieldCheck size={16} />
                  {t("common.signIn")}
                </button>
              }
            />
          ) : view === "habitats" || view === "new-habitat" ? (
            <HabitatProfiles
              key={`${realm.kind}-${view}`}
              kind={realm.kind}
              view={view === "new-habitat" ? "create" : "list"}
            />
          ) : view === "capture" ? (
            <ObservationCapture realmKey={realmKey} />
          ) : (
            <>
              <h2>
                {locale === "de" ? "Meine Beobachtungen" : "My observations"}
              </h2>
              {observations.isLoading ? (
                <StatePanel
                  code="OBS/LOAD"
                  state="loading"
                  title={t("common.loading")}
                  body={t("realm.empty")}
                />
              ) : observations.isError ? (
                <StatePanel
                  code="OBS/ERROR"
                  state="error"
                  title={t("common.error")}
                  body={t("realm.empty")}
                />
              ) : !observations.data?.length ? (
                <ReferenceEmptyState
                  tone={realm.tone}
                  code={`OBS / ${realm.api.toUpperCase()} / EMPTY`}
                  title={t("realm.empty")}
                  body={t("home.truth.body")}
                />
              ) : (
                <>
                  <div className="observation-grid">
                    {visibleObservations.map(item => (
                      <article
                        key={item.id}
                        className="observation-card glass-panel"
                      >
                        {item.media[0] ? (
                          <img
                            className="observation-media"
                            src={item.media[0].accessUrl}
                            alt=""
                          />
                        ) : null}
                        <span className="evidence-chip">
                          {item.evidenceState}
                        </span>
                        <h3>{item.subject ?? realm.title}</h3>
                        {item.scientificName ? (
                          <em>{item.scientificName}</em>
                        ) : null}
                        {item.note ? <p>{item.note}</p> : null}
                        {item.metrics.map(metric => (
                          <div key={metric.key} className="metric-row">
                            <span>{metric.key}</span>
                            <strong>
                              {String(metric.value)}
                              {metric.unit ? ` ${metric.unit}` : ""}
                            </strong>
                          </div>
                        ))}
                        <small>
                          {item.visibility} ·{" "}
                          {new Date(item.updatedAt).toLocaleString(locale)}
                        </small>
                      </article>
                    ))}
                  </div>
                  <Pagination
                    page={currentPage}
                    hasNextPage={currentPage + 1 < pageCount}
                    onPageChange={setPage}
                    label={
                      locale === "de"
                        ? "Seiten der Beobachtungen"
                        : "Observation pages"
                    }
                    locale={locale}
                  />
                </>
              )}
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}

function ObservationCapture({ realmKey }: { realmKey: RealmKey }) {
  const realm = REALMS[realmKey];
  const auth = useAuth();
  const { locale, t } = useI18n();
  const utils = trpc.useUtils();
  const consents = trpc.profile.consents.useQuery(undefined, {
    enabled: auth.isAuthenticated,
    retry: false,
  });
  const createObservation = trpc.observations.create.useMutation();
  const updateObservation = trpc.observations.update.useMutation();
  const uploadImage = trpc.observations.uploadImage.useMutation();
  const [subject, setSubject] = useState("");
  const [scientificName, setScientificName] = useState("");
  const [note, setNote] = useState("");
  const [metricKey, setMetricKey] = useState("");
  const [metricValue, setMetricValue] = useState("");
  const [metricUnit, setMetricUnit] = useState("");
  const [publish, setPublish] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const consentMap = useMemo(
    () =>
      new Map(consents.data?.map(item => [item.purpose, item.granted]) ?? []),
    [consents.data]
  );

  const submitObservation = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(null);
    try {
      if (publish && !consentMap.get("observation_publishing"))
        throw new Error("observation_publishing_consent_required");
      if (image && !consentMap.get("media_processing"))
        throw new Error("media_processing_consent_required");
      const raw = metricValue.trim();
      const value =
        raw !== "" && /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : raw;
      const metrics =
        metricKey.trim() && raw !== ""
          ? [
              {
                key: metricKey.trim(),
                value,
                unit: metricUnit.trim() || undefined,
              },
            ]
          : [];
      const created = await createObservation.mutateAsync({
        clientId: newClientId(),
        realm: realm.api,
        subject: subject.trim() || null,
        scientificName: scientificName.trim() || null,
        note: note.trim() || null,
        metrics,
        evidenceState: "unverified",
        visibility: "private",
      });
      const observationId = Number(created.id);
      if (image)
        await uploadImage.mutateAsync({
          observationId,
          ...(await readImageAsBase64(image)),
        });
      if (publish)
        await updateObservation.mutateAsync({
          id: observationId,
          expectedRevision: created.revision,
          visibility: "public",
        });
      setSubject("");
      setScientificName("");
      setNote("");
      setMetricKey("");
      setMetricValue("");
      setMetricUnit("");
      setPublish(false);
      setImage(null);
      await utils.observations.mine.invalidate({ realm: realm.api });
      setStatus(
        locale === "de"
          ? "Beobachtung sicher gespeichert."
          : "Observation saved securely."
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "observation_save_failed"
      );
    }
  };

  return (
    <form className="observation-form glass-panel" onSubmit={submitObservation}>
      <div className="form-heading">
        <div>
          <span className="eyebrow">
            {locale === "de" ? "Private Sammlung" : "Private collection"}
          </span>
          <h2>
            {locale === "de" ? "Beobachtung erfassen" : "Capture observation"}
          </h2>
        </div>
      </div>
      <p>
        {locale === "de"
          ? "Erfasse nur, was du selbst beobachtest. Der Eintrag bleibt standardmäßig privat und ungeprüft."
          : "Record only what you observe. The entry stays private and unverified by default."}
      </p>
      <div className="form-grid">
        <label className="field">
          <span>
            {locale === "de" ? "Bereich oder Objekt" : "Area or subject"}
          </span>
          <input
            value={subject}
            maxLength={128}
            onChange={event => setSubject(event.target.value)}
          />
        </label>
        <label className="field">
          <span>
            {locale === "de"
              ? "Wissenschaftlicher Name – optional"
              : "Scientific name – optional"}
          </span>
          <input
            value={scientificName}
            maxLength={160}
            onChange={event => setScientificName(event.target.value)}
          />
        </label>
        <label className="field">
          <span>
            {locale === "de"
              ? "Messwertbezeichnung – optional"
              : "Metric label – optional"}
          </span>
          <input
            value={metricKey}
            maxLength={64}
            onChange={event => setMetricKey(event.target.value)}
          />
        </label>
        <label className="field">
          <span>
            {locale === "de"
              ? "Messwert – 0 bleibt 0"
              : "Metric value – 0 stays 0"}
          </span>
          <input
            value={metricValue}
            maxLength={64}
            onChange={event => setMetricValue(event.target.value)}
          />
        </label>
        <label className="field">
          <span>
            {locale === "de" ? "Einheit – optional" : "Unit – optional"}
          </span>
          <input
            value={metricUnit}
            maxLength={32}
            onChange={event => setMetricUnit(event.target.value)}
          />
        </label>
        <label className="file-field">
          <Camera size={17} />
          <span>
            {image
              ? image.name
              : locale === "de"
                ? "Bild optional auswählen"
                : "Choose optional image"}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={event => setImage(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>
      <label className="field">
        <span>
          {locale === "de" ? "Deine Beobachtung" : "Your observation"}
        </span>
        <textarea
          required
          rows={5}
          maxLength={2000}
          value={note}
          onChange={event => setNote(event.target.value)}
        />
      </label>
      <label className="consent-toggle publish-toggle">
        <span>
          {locale === "de"
            ? "Nach sicherem Speichern ausdrücklich öffentlich freigeben"
            : "Explicitly publish after secure saving"}
        </span>
        <input
          type="checkbox"
          checked={publish}
          onChange={event => setPublish(event.target.checked)}
        />
      </label>
      <button
        type="submit"
        className="primary-action"
        disabled={
          createObservation.isPending ||
          updateObservation.isPending ||
          uploadImage.isPending
        }
      >
        <Save size={16} />
        {createObservation.isPending
          ? t("common.loading")
          : locale === "de"
            ? "Beobachtung speichern"
            : "Save observation"}
      </button>
      {status ? (
        <p className="form-status" role="status">
          {status}
        </p>
      ) : null}
    </form>
  );
}
