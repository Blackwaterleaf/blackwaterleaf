import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { PRIVACY_POLICY_VERSION } from "@shared/const";
import { CheckCircle2, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";

export function useAiAccess() {
  const auth = useAuth();
  const utils = trpc.useUtils();
  const platform = trpc.platform.availability.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const consents = trpc.profile.consents.useQuery(undefined, { enabled: auth.isAuthenticated, retry: false });
  const quota = trpc.assistant.quota.useQuery(undefined, { enabled: auth.isAuthenticated, retry: false });
  const setConsent = trpc.profile.setConsent.useMutation({
    onSuccess: () => {
      void utils.profile.consents.invalidate();
    },
  });
  const consent = Boolean(consents.data?.some(item => item.purpose === "ai_processing" && item.granted));
  const loading = auth.loading || platform.isLoading;
  const aiAvailable = platform.data?.aiAssistant === "available";
  const loginNeeded = !auth.loading && !auth.isAuthenticated;
  const consentNeeded = auth.isAuthenticated && consents.isSuccess && !consent;
  const quotaExhausted = auth.isAuthenticated && consent && quota.data?.remaining === 0;
  const available = auth.isAuthenticated && consent && aiAvailable;
  const remaining = auth.isAuthenticated ? (quota.data?.remaining ?? null) : null;
  const limit = quota.data?.limit ?? 10;
  const grantConsent = () => setConsent.mutateAsync({ purpose: "ai_processing", granted: true, policyVersion: PRIVACY_POLICY_VERSION });
  return { auth, platform, consents, quota, consent, setConsent, grantConsent, loading, aiAvailable, loginNeeded, consentNeeded, quotaExhausted, available, remaining, limit };
}

export type AiAccess = ReturnType<typeof useAiAccess>;

/**
 * Shows the one remaining hurdle in place: sign in (and return here) or grant
 * the AI-processing permission with a single click – no detour via settings.
 */
export function AiAccessNotice({ access, returnTo, onBeforeLogin }: { access: AiAccess; returnTo: string; onBeforeLogin?: () => Promise<unknown> | void }) {
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { auth, loading, aiAvailable, loginNeeded, consentNeeded, consent, setConsent } = access;

  if (loading) return <section className="ai-gate ai-gate--muted" role="status"><p>KI-Verfügbarkeit wird geprüft …</p></section>;
  if (loginNeeded) {
    return (
      <section className="ai-gate" role="status">
        <LockKeyhole size={20} />
        <div>
          <h2>Anmeldung nötig</h2>
          <p>Zum Nutzen der KI brauchst du ein Konto. Deine Bildauswahl und Eingaben bleiben bis zur Anmeldung nur auf diesem Gerät und sind danach wieder da.</p>
        </div>
        <div className="ai-gate__actions">
          <button type="button" className="primary-action" onClick={() => { void Promise.resolve(onBeforeLogin?.()).finally(() => startLogin(returnTo)); }}>
            <KeyRound size={16} /> Anmelden & zurück zur KI
          </button>
          <Link className="secondary-action" href="/register">Konto erstellen</Link>
        </div>
      </section>
    );
  }
  if (!aiAvailable) {
    return <section className="ai-gate ai-gate--muted" role="status"><p>Die KI ist gerade nicht verfügbar. Es werden keine Scheinantworten angezeigt.</p></section>;
  }
  if (consentNeeded || (auth.isAuthenticated && consent === false && access.consents.isLoading === false && access.consents.isError)) {
    return (
      <section className="ai-gate" aria-labelledby="ai-consent-title">
        <ShieldCheck size={20} />
        <div>
          <h2 id="ai-consent-title">KI-Freigabe erteilen</h2>
          <p>Bilder und Fragen werden nur zur Beantwortung an das KI-Modell übermittelt, nicht dauerhaft gespeichert und nicht zum Training verwendet. Mehr in der <Link href="/datenschutz">Datenschutzerklärung</Link>.</p>
        </div>
        <label className="consent-toggle">
          <span>Ich erlaube die Verarbeitung meiner Bilder und Fragen durch die KI.</span>
          <input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} />
        </label>
        <button
          type="button"
          className="primary-action"
          disabled={!accepted || setConsent.isPending}
          onClick={() => { setError(null); void access.grantConsent().catch(reason => setError(reason instanceof Error ? reason.message : "consent_failed")); }}
        >
          <CheckCircle2 size={16} />{setConsent.isPending ? "Wird gespeichert …" : "Freigabe erteilen"}
        </button>
        {error ? <p className="form-status" role="alert">{error}</p> : null}
      </section>
    );
  }
  return null;
}
