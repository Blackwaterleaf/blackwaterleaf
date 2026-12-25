import { useAuth } from "@/_core/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/lib/trpc";
import { downloadJson } from "@/lib/download";
import { BACKUP_COUNT_KEYS, parseImportableBackup, type BackupDocument, type ParsedBackup } from "@shared/dataBackup";
import { AlertTriangle, Download, HardDriveDownload, LockKeyhole, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Link } from "wouter";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const CONFIRMATION = "WIEDERHERSTELLEN";

const LABELS: Record<(typeof BACKUP_COUNT_KEYS)[number], { de: string; en: string }> = {
  observations: { de: "Beobachtungen", en: "Observations" },
  privateHabitats: { de: "Private Habitate", en: "Private habitats" },
  communityPosts: { de: "Community-Beiträge", en: "Community posts" },
  postComments: { de: "Kommentare", en: "Comments" },
  postLikes: { de: "Likes", en: "Likes" },
  smartDeviceConnections: { de: "Smart-Geräte", en: "Smart devices" },
  smartDeviceMeasurements: { de: "Messwerte", en: "Measurements" },
  assistantUsage: { de: "KI-Nutzung (Metadaten)", en: "AI usage (metadata)" },
  speciesIdentificationFeedback: { de: "Bestimmungs-Feedback", en: "Identification feedback" },
  xpEvents: { de: "XP-Verlauf", en: "XP history" },
};

export default function DataBackup() {
  const auth = useAuth();
  const { locale } = useI18n();
  const de = locale === "de";
  const utils = trpc.useUtils();
  const fileInput = useRef<HTMLInputElement>(null);
  const restore = trpc.dataBackup.import.useMutation();
  const [exporting, setExporting] = useState(false);
  const [preview, setPreview] = useState<{ name: string; parsed: ParsedBackup; raw: BackupDocument } | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const startExport = async () => {
    setStatus(null);
    setExporting(true);
    try {
      const backup = await utils.dataBackup.export.fetch();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(`blackwaterleaf-backup-${stamp}.json`, backup);
      setStatus({ tone: "ok", text: de ? "Backup wurde heruntergeladen." : "Backup downloaded." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "export_failed" });
    } finally {
      setExporting(false);
    }
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setStatus(null);
    setPreview(null);
    setConfirmation("");
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setStatus({ tone: "error", text: de ? "Die Datei ist zu groß (max. 25 MB)." : "File too large (max. 25 MB)." });
      return;
    }
    try {
      const raw = JSON.parse(await file.text()) as BackupDocument;
      const parsed = parseImportableBackup(raw);
      if ("error" in parsed) {
        setStatus({ tone: "error", text: de ? `Diese Backup-Datei kann nicht wiederhergestellt werden (${parsed.error}).` : `This backup file cannot be restored (${parsed.error}).` });
        return;
      }
      setPreview({ name: file.name, parsed, raw });
    } catch {
      setStatus({ tone: "error", text: de ? "Die Datei ist kein gültiges Backup (JSON)." : "The file is not a valid backup (JSON)." });
    }
  };

  const startRestore = async () => {
    if (!preview) return;
    setStatus(null);
    try {
      const result = await restore.mutateAsync({ backup: preview.raw });
      await utils.invalidate();
      setPreview(null);
      setConfirmation("");
      setStatus({
        tone: "ok",
        text: de
          ? `Wiederhergestellt: ${result.observations.created} Beobachtungen, ${result.privateHabitats.created} Habitate, ${result.communityPosts.created} Beiträge, ${result.postComments.created} Kommentare. Bereits vorhandene Einträge wurden übersprungen.`
          : `Restored: ${result.observations.created} observations, ${result.privateHabitats.created} habitats, ${result.communityPosts.created} posts, ${result.postComments.created} comments. Existing entries were skipped.`,
      });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "restore_failed" });
    }
  };

  return (
    <div className="reference-page reference-page--botany">
      <header className="profile-card glass-panel">
        <span className="eyebrow">BlackWaterLeaf</span>
        <h1>{de ? "Daten sichern & wiederherstellen" : "Backup & restore"}</h1>
      </header>

      {!auth.isAuthenticated ? (
        <section className="profile-auth-overlay glass-panel" role="status">
          <span className="profile-auth-overlay__orbit" aria-hidden="true"><LockKeyhole size={29} /></span>
          <h2>{de ? "Anmeldung erforderlich" : "Sign-in required"}</h2>
          <p>{de ? "Backups enthalten deine persönlichen Daten und sind deshalb nur nach sicherer Anmeldung verfügbar." : "Backups contain your personal data and are only available after a secure sign-in."}</p>
          <div className="profile-auth-overlay__actions"><Link className="primary-action" href="/login"><ShieldCheck size={16} />{de ? "Sicher anmelden" : "Sign in securely"}</Link></div>
        </section>
      ) : (
        <>
          <section className="account-section glass-panel" aria-labelledby="backup-export-title">
            <h2 id="backup-export-title"><HardDriveDownload size={20} /> {de ? "Backup herunterladen" : "Download backup"}</h2>
            <p>
              {de
                ? "Dein Backup enthält Profil, Freigaben, Beobachtungen, private Habitate, Beiträge, Kommentare, Likes, Smart-Geräte und Messwerte, XP-Verlauf sowie KI-Nutzungsmetadaten als JSON-Datei. Dein Passwort und andere Anmeldedaten werden nie exportiert."
                : "Your backup contains profile, permissions, observations, private habitats, posts, comments, likes, smart devices and measurements, XP history and AI usage metadata as a JSON file. Your password and other credentials are never exported."}
            </p>
            <div className="account-actions">
              <button type="button" className="primary-action" disabled={exporting} onClick={() => void startExport()}>
                <Download size={16} />{exporting ? (de ? "Wird erstellt …" : "Creating …") : de ? "Backup als JSON herunterladen" : "Download backup as JSON"}
              </button>
            </div>
          </section>

          <section className="account-section glass-panel" aria-labelledby="backup-restore-title">
            <h2 id="backup-restore-title"><RotateCcw size={20} /> {de ? "Aus Backup wiederherstellen" : "Restore from backup"}</h2>
            <p>
              {de
                ? "Fehlende eigene Inhalte (Beobachtungen, Habitate, Beiträge, Kommentare, Likes) werden ergänzt. Vorhandene Einträge werden übersprungen, nichts wird gelöscht oder überschrieben. Wiederhergestellte Beiträge landen als Entwurf und durchlaufen die normale Moderation. Profil, Rollen und Freigaben werden nicht aus Backups übernommen."
                : "Missing own content (observations, habitats, posts, comments, likes) is added. Existing entries are skipped; nothing is deleted or overwritten. Restored posts are saved as drafts and go through normal moderation. Profile, roles and permissions are never taken from backups."}
            </p>
            <div className="account-actions">
              <button type="button" className="secondary-action" onClick={() => fileInput.current?.click()}>
                <Upload size={16} />{de ? "Backup-Datei auswählen" : "Choose backup file"}
              </button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={event => void readFile(event)} />
            </div>

            {preview ? (
              <div className="consent-panel">
                <p><strong>{preview.name}</strong></p>
                <ul>
                  <li>{preview.parsed.observations.length} {LABELS.observations[de ? "de" : "en"]}</li>
                  <li>{preview.parsed.habitats.length} {LABELS.privateHabitats[de ? "de" : "en"]}</li>
                  <li>{preview.parsed.posts.length} {LABELS.communityPosts[de ? "de" : "en"]}</li>
                  <li>{preview.parsed.comments.length} {LABELS.postComments[de ? "de" : "en"]}</li>
                  <li>{preview.parsed.likes.length} {LABELS.postLikes[de ? "de" : "en"]}</li>
                  {preview.parsed.skipped > 0 ? <li>{preview.parsed.skipped} {de ? "ungültige Einträge werden ignoriert" : "invalid entries will be ignored"}</li> : null}
                </ul>
                <label className="field"><span>{de ? `Zur Bestätigung ${CONFIRMATION} eingeben` : `Type ${CONFIRMATION} to confirm`}</span><input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" /></label>
                <button type="button" className="danger-action" disabled={confirmation !== CONFIRMATION || restore.isPending} onClick={() => void startRestore()}>
                  <AlertTriangle size={16} />{restore.isPending ? (de ? "Wird wiederhergestellt …" : "Restoring …") : de ? "Wiederherstellen" : "Restore"}
                </button>
              </div>
            ) : null}
          </section>
          {status ? <p className="form-status" role="status" data-tone={status.tone}>{status.text}</p> : null}
          <div className="account-actions">
            <Link className="secondary-action" href="/profile/settings">{de ? "Zurück zu den Einstellungen" : "Back to settings"}</Link>
          </div>
        </>
      )}
    </div>
  );
}
