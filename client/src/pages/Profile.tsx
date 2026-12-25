import { useAuth } from "@/_core/hooks/useAuth";
import { StatePanel } from "@/components/StatePanel";
import { useI18n, type AppLocale, type UnitSystem } from "@/i18n";
import { readImageAsBase64 } from "@/lib/files";
import { trpc } from "@/lib/trpc";
import { AlertTriangle, Camera, Languages, LockKeyhole, LogOut, Ruler, Save, ShieldCheck, UserPlus, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";

import { PRIVACY_POLICY_VERSION as POLICY_VERSION } from "@shared/const";
type ProfileForm = {
  name: string;
  username: string;
  bio: string;
  location: string;
  website: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  facebook: string;
  profileVisibility: "private" | "unlisted" | "public";
};
const EMPTY_PROFILE: ProfileForm = {
  name: "", username: "", bio: "", location: "", website: "", instagram: "", tiktok: "", youtube: "", facebook: "", profileVisibility: "private",
};

export default function Profile() {
  const auth = useAuth();
  const [location] = useLocation();
  const settingsOnly = location.split(/[?#]/, 1)[0] === "/profile/settings";
  const utils = trpc.useUtils();
  const { locale, unitSystem, setLocale, setUnitSystem, t } = useI18n();
  const profile = trpc.profile.me.useQuery(undefined, { enabled: auth.isAuthenticated, retry: false });
  const consents = trpc.profile.consents.useQuery(undefined, { enabled: settingsOnly && auth.isAuthenticated, retry: false });
  const update = trpc.profile.update.useMutation();
  const setConsent = trpc.profile.setConsent.useMutation();
  const uploadAvatar = trpc.profile.uploadAvatar.useMutation();
  const closeAccount = trpc.profile.closeAccount.useMutation();
  const [form, setForm] = useState<ProfileForm>(EMPTY_PROFILE);
  const [status, setStatus] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  useEffect(() => {
    if (!profile.data) return;
    setForm({
      name: profile.data.name ?? "",
      username: profile.data.username ?? "",
      bio: profile.data.bio ?? "",
      location: profile.data.location ?? "",
      website: profile.data.socialLinks.website ?? "",
      instagram: profile.data.socialLinks.instagram ?? "",
      tiktok: profile.data.socialLinks.tiktok ?? "",
      youtube: profile.data.socialLinks.youtube ?? "",
      facebook: profile.data.socialLinks.facebook ?? "",
      profileVisibility: profile.data.profileVisibility,
    });
  }, [profile.data]);

  useEffect(() => {
    if (!settingsOnly || !profile.data) return;
    const openTarget = () => {
      const targetId = window.location.hash.slice(1);
      if (!targetId) return;
      const target = document.getElementById(targetId);
      if (target instanceof HTMLDetailsElement) target.open = true;
      window.requestAnimationFrame(() => target?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    openTarget();
    window.addEventListener("hashchange", openTarget);
    return () => window.removeEventListener("hashchange", openTarget);
  }, [settingsOnly, profile.data]);

  const consentMap = useMemo(() => new Map(consents.data?.map(item => [item.purpose, item.granted]) ?? []), [consents.data]);
  const socialLinks = [
    { label: "Website", href: profile.data?.socialLinks.website },
    { label: "Instagram", href: profile.data?.socialLinks.instagram },
    { label: "TikTok", href: profile.data?.socialLinks.tiktok },
    { label: "YouTube", href: profile.data?.socialLinks.youtube },
    { label: "Facebook", href: profile.data?.socialLinks.facebook },
  ].filter((link): link is { label: string; href: string } => isWebLink(link.href));

  const updateConsent = async (purpose: "profile_publication" | "observation_publishing" | "media_processing" | "community_publishing" | "ai_processing", granted: boolean) => {
    setStatus(null);
    try {
      await setConsent.mutateAsync({ purpose, granted, policyVersion: POLICY_VERSION });
      await utils.profile.consents.invalidate();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "consent_update_failed");
    }
  };

  const changeLocale = async (value: AppLocale) => {
    setLocale(value);
    if (auth.isAuthenticated) {
      await update.mutateAsync({ locale: value });
      await utils.profile.me.invalidate();
    }
  };

  const changeUnits = async (value: UnitSystem) => {
    setUnitSystem(value);
    if (auth.isAuthenticated) {
      await update.mutateAsync({ unitSystem: value });
      await utils.profile.me.invalidate();
    }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(null);
    try {
      if (form.profileVisibility === "public" && !consentMap.get("profile_publication")) throw new Error("profile_publication_consent_required");
      await update.mutateAsync({
        name: form.name.trim() || null,
        username: form.username.trim() || null,
        bio: form.bio.trim() || null,
        location: form.location.trim() || null,
        profileVisibility: form.profileVisibility,
        socialWebsite: form.website.trim() || null,
        socialInstagram: form.instagram.trim() || null,
        socialTiktok: form.tiktok.trim() || null,
        socialYoutube: form.youtube.trim() || null,
        socialFacebook: form.facebook.trim() || null,
      });
      await utils.profile.me.invalidate();
      setStatus(locale === "de" ? "Profil sicher gespeichert." : "Profile saved securely.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "profile_update_failed");
    }
  };

  const changeAvatar = async (file: File | undefined) => {
    if (!file) return;
    setStatus(null);
    try {
      if (!consentMap.get("media_processing")) throw new Error("media_processing_consent_required");
      await uploadAvatar.mutateAsync(await readImageAsBase64(file));
      await utils.profile.me.invalidate();
      setStatus(locale === "de" ? "Profilbild sicher gespeichert." : "Profile image saved securely.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "avatar_upload_failed");
    }
  };

  const deleteAccount = async () => {
    setStatus(null);
    try {
      await closeAccount.mutateAsync({ confirmation: "LÖSCHEN" });
      await auth.logout();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "account_close_failed");
    }
  };

  return (
    <div className="reference-page reference-page--botany">
      <header className="profile-card glass-panel">
        <span className="eyebrow">BlackWaterLeaf</span>
        <h1>{settingsOnly ? (locale === "de" ? "Einstellungen" : "Settings") : (locale === "de" ? "Profil" : "Profile")}</h1>
      </header>
      {!auth.isAuthenticated ? <ProfileAuthOverlay locale={locale} /> : profile.isLoading ? (
        <StatePanel code="PROFILE/LOAD" state="loading" title={t("common.loading")} body={locale === "de" ? "Deine Profildaten werden geladen." : "Your profile is loading."} />
      ) : profile.isError || !profile.data ? (
        <StatePanel code="PROFILE/ERROR" state="error" title={t("common.error")} body={locale === "de" ? "Deine Profildaten konnten nicht geladen werden." : "Your profile could not be loaded."} />
      ) : settingsOnly ? (
        <>
          <details id="profile-edit" className="account-section glass-panel">
            <summary><span>{locale === "de" ? "Profil bearbeiten" : "Edit profile"}</span><small>{locale === "de" ? "Anzeigename, Bio & Links" : "Name, bio & links"}</small></summary>
            <form className="profile-form" onSubmit={saveProfile}>
              <div className="form-grid">
                <Field required label={locale === "de" ? "Anzeigename" : "Display name"} value={form.name} onChange={value => setForm(current => ({ ...current, name: value }))} />
                <Field required label={locale === "de" ? "Benutzername" : "Username"} value={form.username} onChange={value => setForm(current => ({ ...current, username: value }))} />
                <Field label={locale === "de" ? "Ort" : "Location"} value={form.location} onChange={value => setForm(current => ({ ...current, location: value }))} />
                <Field label="Website" type="url" value={form.website} onChange={value => setForm(current => ({ ...current, website: value }))} />
                <Field label="Instagram" type="url" value={form.instagram} onChange={value => setForm(current => ({ ...current, instagram: value }))} />
                <Field label="TikTok" type="url" value={form.tiktok} onChange={value => setForm(current => ({ ...current, tiktok: value }))} />
                <Field label="YouTube" type="url" value={form.youtube} onChange={value => setForm(current => ({ ...current, youtube: value }))} />
                <Field label="Facebook" type="url" value={form.facebook} onChange={value => setForm(current => ({ ...current, facebook: value }))} />
                <label className="field"><span>{locale === "de" ? "Profilsichtbarkeit" : "Profile visibility"}</span><select value={form.profileVisibility} onChange={event => setForm(current => ({ ...current, profileVisibility: event.target.value as ProfileForm["profileVisibility"] }))}><option value="private">private</option><option value="unlisted">unlisted</option><option value="public">public</option></select></label>
              </div>
              <label className="field"><span>Bio</span><textarea rows={4} maxLength={2000} value={form.bio} onChange={event => setForm(current => ({ ...current, bio: event.target.value }))} /></label>
              <button type="submit" className="primary-action" disabled={update.isPending || (form.profileVisibility === "public" && !consents.isSuccess)}><Save size={16} />{update.isPending ? t("common.loading") : locale === "de" ? "Profil speichern" : "Save profile"}</button>
            </form>
          </details>

          <section id="profile-avatar" className="account-section glass-panel" aria-labelledby="profile-avatar-title">
            <h2 id="profile-avatar-title">{locale === "de" ? "Profilbild bearbeiten" : "Edit profile image"}</h2>
            <div className="account-actions">
              <div className="profile-avatar">{profile.data.avatarUrl ? <img src={profile.data.avatarUrl} alt={locale === "de" ? "Dein Profilbild" : "Your profile image"} /> : <UserRound size={30} />}</div>
              <label className="secondary-action file-action"><Camera size={16} />{locale === "de" ? "Profilbild auswählen" : "Choose profile image"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadAvatar.isPending || !consents.isSuccess || !consentMap.get("media_processing")} onChange={event => void changeAvatar(event.target.files?.[0])} /></label>
            </div>
            {!consentMap.get("media_processing") ? <p><Link href="/profile/settings#profile-display-settings">{locale === "de" ? "Bildverarbeitung unter Datenschutz & Freigaben erlauben." : "Allow image processing under Privacy & permissions."}</Link></p> : null}
          </section>

          <details id="profile-display-settings" className="account-section glass-panel">
            <summary><span>{locale === "de" ? "Datenschutz & Freigaben" : "Privacy & permissions"}</span><small>{locale === "de" ? "Du entscheidest über jede Freigabe" : "You control every permission"}</small></summary>
            {consents.isLoading ? (
              <StatePanel code="PROFILE/CONSENTS_LOAD" state="loading" title={t("common.loading")} body={locale === "de" ? "Deine Freigaben werden geladen." : "Your permissions are loading."} />
            ) : consents.isError ? (
              <StatePanel code="PROFILE/CONSENTS_ERROR" state="error" title={t("common.error")} body={locale === "de" ? "Deine Freigaben konnten nicht geladen werden." : "Your permissions could not be loaded."} />
            ) : (
              <section className="consent-panel">
                <ConsentToggle label={locale === "de" ? "Profil öffentlich anzeigen" : "Publish profile"} checked={Boolean(consentMap.get("profile_publication"))} disabled={setConsent.isPending || consents.isFetching || !consents.isSuccess} onChange={checked => void updateConsent("profile_publication", checked)} />
                <ConsentToggle label={locale === "de" ? "Beobachtungen veröffentlichen" : "Publish observations"} checked={Boolean(consentMap.get("observation_publishing"))} disabled={setConsent.isPending || consents.isFetching || !consents.isSuccess} onChange={checked => void updateConsent("observation_publishing", checked)} />
                <ConsentToggle label={locale === "de" ? "Bilder sicher verarbeiten" : "Process images securely"} checked={Boolean(consentMap.get("media_processing"))} disabled={setConsent.isPending || consents.isFetching || !consents.isSuccess} onChange={checked => void updateConsent("media_processing", checked)} />
                <ConsentToggle label={locale === "de" ? "Community-Beiträge veröffentlichen" : "Publish community posts"} checked={Boolean(consentMap.get("community_publishing"))} disabled={setConsent.isPending || consents.isFetching || !consents.isSuccess} onChange={checked => void updateConsent("community_publishing", checked)} />
                <ConsentToggle label={locale === "de" ? "KI-Anfragen sicher verarbeiten" : "Process AI requests securely"} checked={Boolean(consentMap.get("ai_processing"))} disabled={setConsent.isPending || consents.isFetching || !consents.isSuccess} onChange={checked => void updateConsent("ai_processing", checked)} />
              </section>
            )}
          </details>

          <section className="reference-settings-grid">
            <article className="reference-setting-card"><Languages size={20} /><strong>{t("common.language")}</strong><div className="segmented-control"><button type="button" className={locale === "de" ? "active" : ""} onClick={() => void changeLocale("de")}>Deutsch</button><button type="button" className={locale === "en" ? "active" : ""} onClick={() => void changeLocale("en")}>English</button></div></article>
            <article className="reference-setting-card"><Ruler size={20} /><strong>{t("common.units")}</strong><div className="segmented-control"><button type="button" className={unitSystem === "metric" ? "active" : ""} onClick={() => void changeUnits("metric")}>{t("common.metric")}</button><button type="button" className={unitSystem === "imperial" ? "active" : ""} onClick={() => void changeUnits("imperial")}>{t("common.imperial")}</button></div></article>
          </section>

          <section id="profile-data-backup" className="account-section glass-panel" aria-labelledby="profile-data-backup-title">
            <h2 id="profile-data-backup-title">{locale === "de" ? "Daten sichern & wiederherstellen" : "Backup & restore"}</h2>
            <p>{locale === "de" ? "Lade alle deine Daten als JSON-Backup herunter oder stelle fehlende Inhalte aus einem früheren Backup wieder her." : "Download all your data as a JSON backup or restore missing content from an earlier backup."}</p>
            <div className="account-actions"><Link className="primary-action" href="/profile/backup"><ShieldCheck size={16} />{locale === "de" ? "Backup öffnen" : "Open backup"}</Link></div>
          </section>

          <section id="profile-tools" className="account-danger-zone glass-panel" aria-labelledby="account-close-title">
            <div><span className="eyebrow">{locale === "de" ? "Konto" : "Account"}</span><h2 id="account-close-title">{locale === "de" ? "Konto endgültig löschen" : "Permanently delete account"}</h2><p>{locale === "de" ? "Dein Konto wird vollständig gelöscht: Profil, Beiträge, Kommentare, Bilder, Nachrichten, Anlagen und Einstellungen. Du wirst auf allen Geräten abgemeldet. Dieser Schritt kann nicht rückgängig gemacht werden." : "Your account will be fully deleted: profile, posts, comments, images, messages, habitats and settings. You will be signed out on all devices. This cannot be undone."}</p></div>
            <label className="field"><span>{locale === "de" ? "Zur Bestätigung LÖSCHEN eingeben" : "Type LÖSCHEN to confirm"}</span><input value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} autoComplete="off" /></label>
            <button type="button" className="danger-action" disabled={deleteConfirmation !== "LÖSCHEN" || closeAccount.isPending} onClick={() => void deleteAccount()}><AlertTriangle size={16} />{closeAccount.isPending ? (locale === "de" ? "Wird gelöscht …" : "Deleting …") : locale === "de" ? "Konto endgültig löschen" : "Permanently delete account"}</button>
            <div className="account-actions">
              <Link className="secondary-action" href="/profile">{locale === "de" ? "Profil öffnen" : "Open profile"}</Link>
              <button type="button" className="secondary-action" onClick={() => void auth.logout()}><LogOut size={16} />{t("profile.logout")}</button>
            </div>
          </section>
          {status ? <p className="form-status" role="status">{status}</p> : null}
        </>
      ) : (
        <section className="profile-card glass-panel">
          <div className="profile-identity">
            <div className="profile-avatar">{profile.data.avatarUrl ? <img src={profile.data.avatarUrl} alt={locale === "de" ? "Dein Profilbild" : "Your profile image"} /> : <UserRound size={30} />}</div>
            <div>
              <h2>{profile.data.name ?? profile.data.username ?? "BlackWaterLeaf"}</h2>
              {profile.data.username ? <p>@{profile.data.username}</p> : null}
              {profile.data.email ? <p>{profile.data.email}</p> : null}
              {profile.data.location ? <p>{profile.data.location}</p> : null}
            </div>
          </div>
          {profile.data.bio ? <p>{profile.data.bio}</p> : null}
          {socialLinks.length ? <nav className="account-actions" aria-label={locale === "de" ? "Profillinks" : "Profile links"}>{socialLinks.map(link => <a key={link.label} className="secondary-action" href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>)}</nav> : null}
          <div className="account-actions">
            <Link className="primary-action" href="/profile/settings#profile-edit">{locale === "de" ? "Profil bearbeiten" : "Edit profile"}</Link>
            <Link className="secondary-action" href="/profile/settings">{locale === "de" ? "Einstellungen" : "Settings"}</Link>
            <Link className="secondary-action" href="/profile/settings#profile-display-settings">{locale === "de" ? "Datenschutz & Freigaben" : "Privacy & permissions"}</Link>
            <Link className="secondary-action" href="/profile/backup">{locale === "de" ? "Daten-Backup" : "Data backup"}</Link>
            <button type="button" className="secondary-action" onClick={() => void auth.logout()}><LogOut size={16} />{t("profile.logout")}</button>
          </div>
          {profile.data.role === "admin" ? <Link className="primary-action admin-entry" href="/admin"><ShieldCheck size={16} />{locale === "de" ? "Admin-Dashboard" : "Admin dashboard"}</Link> : null}
        </section>
      )}
    </div>
  );
}

function ProfileAuthOverlay({ locale }: { locale: AppLocale }) {
  return (
    <section className="profile-auth-overlay glass-panel" data-state="server-auth-required" role="status">
      <span className="profile-auth-overlay__orbit" aria-hidden="true"><LockKeyhole size={29} /></span>
      <p className="eyebrow">{locale === "de" ? "Anmeldung erforderlich" : "Sign-in required"}</p>
      <h2>{locale === "de" ? "Dein Profil bleibt geschützt." : "Your profile stays protected."}</h2>
      <p>{locale === "de" ? "Dein Profil und deine Kontoeinstellungen werden erst nach einer sicheren Anmeldung geladen." : "Your profile and account settings load only after a secure sign-in."}</p>
      <div className="profile-auth-overlay__actions">
        <Link className="primary-action" href="/login"><ShieldCheck size={16} />{locale === "de" ? "Sicher anmelden" : "Sign in securely"}</Link>
        <Link className="secondary-action" href="/register"><UserPlus size={16} />{locale === "de" ? "Konto erstellen" : "Create account"}</Link>
      </div>
    </section>
  );
}

function isWebLink(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function Field({ label, value, onChange, type = "text", required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) {
  return <label className="field"><span>{label}{required ? " *" : ""}</span><input required={required} type={type} value={value} onChange={event => onChange(event.target.value)} /></label>;
}

function ConsentToggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return <label className="consent-toggle"><span>{label}</span><input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /></label>;
}
