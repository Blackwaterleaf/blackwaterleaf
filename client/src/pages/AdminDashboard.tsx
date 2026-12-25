import DashboardLayout, { type DashboardMenuItem } from "@/components/DashboardLayout";
import { StatePanel } from "@/components/StatePanel";
import { startLogin } from "@/const";
import { useAuth } from "@/_core/hooks/useAuth";
import { readImageAsBase64 } from "@/lib/files";
import { trpc } from "@/lib/trpc";
import { downloadJson } from "@/lib/download";
import { Download, HardDriveDownload, ImagePlus, LayoutDashboard, Megaphone, Plus, Shield, ShieldAlert, UsersRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "wouter";
import "@/styles/admin-focused.css";

const menuItems: DashboardMenuItem[] = [
  { icon: LayoutDashboard, label: "Übersicht", path: "/admin" },
  { icon: ShieldAlert, label: "Moderation", path: "/admin/moderation" },
  { icon: UsersRound, label: "Konten", path: "/admin/accounts" },
  { icon: Megaphone, label: "Partner", path: "/admin/partners" },
  { icon: HardDriveDownload, label: "Sicherung", path: "/admin/backup" },
];

function roleLabel(role: "user" | "moderator" | "admin") {
  return role === "admin" ? "ADMIN" : role === "moderator" ? "MODERATOR" : "NUTZER";
}

export default function AdminDashboard() {
  const auth = useAuth();
  const [location, setLocation] = useLocation();
  const isStaff = auth.user?.status === "active" && (auth.user.role === "moderator" || auth.user.role === "admin");

  if (auth.loading) return <StatePanel code="ADMIN/LOAD" state="loading" title="Kontrollzentrum wird geprüft" body="Die serverseitige Berechtigung wird geladen." />;
  if (!auth.isAuthenticated) return <StatePanel code="ADMIN/AUTH" title="Anmeldung erforderlich" body="Das Kontrollzentrum ist ausschließlich für verifizierte Teamkonten erreichbar." action={<button type="button" className="primary-action" onClick={startLogin}>Anmelden</button>} />;
  if (!isStaff) return <StatePanel code="ADMIN/FORBIDDEN" state="locked" title="Keine Teamberechtigung" body="Diese Route ist serverseitig für aktive Moderations- und Adminrollen geschützt." />;

  const section = location.split("/")[2] ?? "overview";
  const sectionTitle = section === "moderation" ? "Moderation" : section === "accounts" ? "Konten" : section === "partners" ? "Partner" : section === "backup" ? "Sicherung" : "Verwaltung";
  return (
    <DashboardLayout menuItems={auth.user?.role === "admin" ? menuItems : menuItems.slice(0, 2)} title={sectionTitle}>
      <div className="admin-console">
        <header className="admin-console__header">
          <div><p className="eyebrow">BlackWaterLeaf</p><h1>{sectionTitle}</h1></div>
          <button className="secondary-action" type="button" onClick={() => setLocation("/profile")}><Shield size={16} />Zum Profil</button>
        </header>
        {section === "moderation" ? <ModerationPanel /> : section === "accounts" ? <AccountsPanel /> : section === "partners" ? <PartnersPanel /> : section === "backup" ? <BackupPanel /> : <OverviewPanel onOpenModeration={() => setLocation("/admin/moderation")} onOpenAccounts={() => setLocation("/admin/accounts")} onOpenPartners={() => setLocation("/admin/partners")} onOpenBackup={() => setLocation("/admin/backup")} />}
      </div>
    </DashboardLayout>
  );
}

function OverviewPanel({ onOpenModeration, onOpenAccounts, onOpenPartners, onOpenBackup }: { onOpenModeration: () => void; onOpenAccounts: () => void; onOpenPartners: () => void; onOpenBackup: () => void }) {
  const auth = useAuth();
  return <section className="admin-grid">
    <section className="admin-panel"><h2>Moderation</h2><button className="primary-action" type="button" onClick={onOpenModeration}>Moderation öffnen</button></section>
    {auth.user?.role === "admin" ? <>
      <section className="admin-panel"><h2>Konten</h2><button className="primary-action" type="button" onClick={onOpenAccounts}>Konten öffnen</button></section>
      <section className="admin-panel"><h2>Partner</h2><button className="primary-action" type="button" onClick={onOpenPartners}>Partner öffnen</button></section>
      <section className="admin-panel"><h2>Sicherung</h2><button className="primary-action" type="button" onClick={onOpenBackup}>Sicherung öffnen</button></section>
    </> : null}
  </section>;
}

function ModerationPanel() {
  const utils = trpc.useUtils();
  const posts = trpc.admin.publicPosts.useQuery(undefined, { refetchOnWindowFocus: false });
  const moderate = trpc.admin.setPublicPostStatus.useMutation({ onSuccess: () => void utils.admin.publicPosts.invalidate() });
  if (posts.isLoading) return <StatePanel code="MODERATION/LOAD" state="loading" title="Öffentliche Inhalte werden geladen" body="Private oder nicht veröffentlichte Inhalte bleiben unsichtbar." />;
  if (posts.isError || !posts.data) return <StatePanel code="MODERATION/ERROR" state="error" title="Moderation nicht verfügbar" body="Die serverseitige Inhaltsabfrage ist fehlgeschlagen." />;
  if (posts.data.length === 0) return <StatePanel code="MODERATION/EMPTY" title="Keine öffentlichen Beiträge" body="Es gibt aktuell keine real veröffentlichten Community-Beiträge zur Moderation." />;
  return <section className="admin-panel"><p className="eyebrow">Öffentliche Inhalte</p><h2>Moderationswarteschlange</h2><PagedAdminList items={posts.data} render={post => <article key={post.id} className="admin-row"><div><strong>{post.realm ?? "Community-Beitrag"}</strong><p>{post.content}</p></div><div className="admin-row__actions"><button className="secondary-action" disabled={moderate.isPending} onClick={() => { if (window.confirm("Diesen öffentlichen Beitrag ausblenden?")) void moderate.mutateAsync({ id: post.id, status: "hidden" }); }}>Ausblenden</button><button className="secondary-action danger-action" disabled={moderate.isPending} onClick={() => { if (window.confirm("Diesen öffentlichen Beitrag entfernen?")) void moderate.mutateAsync({ id: post.id, status: "removed" }); }}>Entfernen</button></div></article>}/></section>;
}

function AccountsPanel() {
  const auth = useAuth();
  const utils = trpc.useUtils();
  const accounts = trpc.admin.accounts.useQuery(undefined, { enabled: auth.user?.role === "admin", refetchOnWindowFocus: false });
  const setStatus = trpc.admin.setAccountStatus.useMutation({ onSuccess: () => void utils.admin.accounts.invalidate() });
  const setRole = trpc.admin.setAccountRole.useMutation({ onSuccess: () => void utils.admin.accounts.invalidate() });
  if (auth.user?.role !== "admin") return <StatePanel code="ACCOUNTS/ADMIN_ONLY" state="locked" title="Adminrolle erforderlich" body="Moderatoren erhalten keinen Zugriff auf Rollen, E-Mail-Adressen oder Kontostatus anderer Personen." />;
  if (accounts.isLoading) return <StatePanel code="ACCOUNTS/LOAD" state="loading" title="Konten werden geladen" body="Die serverseitig freigegebene Kontoliste wird geladen." />;
  if (accounts.isError || !accounts.data) return <StatePanel code="ACCOUNTS/ERROR" state="error" title="Konten nicht verfügbar" body="Die geschützte Kontenabfrage ist fehlgeschlagen." />;
  return <section className="admin-panel"><p className="eyebrow">Nur für Admins</p><h2>Reale Konten</h2><PagedAdminList items={accounts.data} render={account => <article key={account.id} className="admin-row"><div><strong>{account.name ?? account.username ?? `Konto #${account.id}`}</strong><p>{account.email ?? "Keine E-Mail verfügbar"}</p><small>{roleLabel(account.role)} · {account.status.toUpperCase()}</small></div><div className="admin-row__actions"><select aria-label={`Rolle für Konto ${account.id}`} value={account.role} disabled={account.id === auth.user?.id || setRole.isPending} onChange={event => { if (window.confirm("Die Kontorolle wirklich ändern?")) void setRole.mutateAsync({ id: account.id, role: event.target.value as "user" | "moderator" | "admin" }); }}><option value="user">Nutzer</option><option value="moderator">Moderator</option><option value="admin">Admin</option></select><select aria-label={`Status für Konto ${account.id}`} value={account.status} disabled={account.id === auth.user?.id || setStatus.isPending} onChange={event => { if (window.confirm("Den Kontostatus wirklich ändern?")) void setStatus.mutateAsync({ id: account.id, status: event.target.value as "active" | "suspended" | "banned" }); }}><option value="active">Aktiv</option><option value="suspended">Pausiert</option><option value="banned">Gesperrt</option></select></div></article>}/></section>;
}

function PartnersPanel() {
  const auth = useAuth();
  const utils = trpc.useUtils();
  const partners = trpc.partners.list.useQuery(undefined, { enabled: auth.user?.role === "admin", refetchOnWindowFocus: false });
  const create = trpc.partners.create.useMutation({ onSuccess: () => void utils.partners.list.invalidate() });
  const setPartnerStatus = trpc.partners.setPartnerStatus.useMutation({ onSuccess: () => { void utils.partners.list.invalidate(); void utils.partners.homepage.invalidate(); } });
  const setPlacement = trpc.partners.setHomepagePlacement.useMutation({ onSuccess: () => { void utils.partners.list.invalidate(); void utils.partners.homepage.invalidate(); } });
  const setAuthorization = trpc.partners.setAuthorization.useMutation({ onSuccess: () => { void utils.partners.list.invalidate(); void utils.partners.homepage.invalidate(); } });
  const [form, setForm] = useState({ displayName: "", partyType: "company" as "person" | "company", destinationUrl: "", disclosureLabel: "Werbung", authorizationConfirmed: false });
  const [openPartnerId, setOpenPartnerId] = useState<number | null>(null);
  const [windows, setWindows] = useState<Record<number, { startsAt: string; endsAt: string }>>({});
  const [status, setStatus] = useState<string | null>(null);

  if (auth.user?.role !== "admin") return <StatePanel code="PARTNER/ADMIN_ONLY" state="locked" title="Adminrolle erforderlich" body="Partnerprofile und Startseitenwerbung dürfen ausschließlich aktive Admins verwalten." />;
  if (partners.isLoading) return <StatePanel code="PARTNER/LOAD" state="loading" title="Partnerstatus wird geladen" body="Es werden keine Partner, Firmen oder Personen simuliert." />;
  if (partners.isError || !partners.data) return <StatePanel code="PARTNER/ERROR" state="error" title="Partnerdaten nicht verfügbar" body="Die serverseitige Partnerverwaltung konnte nicht verifiziert werden." />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(null);
    if (!form.authorizationConfirmed) {
      setStatus("Eine dokumentierte Werbe- und Veröffentlichungsfreigabe ist erforderlich.");
      return;
    }
    try {
      await create.mutateAsync({ displayName: form.displayName, partyType: form.partyType, destinationUrl: form.destinationUrl.trim() || undefined, disclosureLabel: form.disclosureLabel.trim() || "Werbung", authorizationConfirmed: true });
      setForm({ displayName: "", partyType: "company", destinationUrl: "", disclosureLabel: "Werbung", authorizationConfirmed: false });
      setStatus("Partnerentwurf sicher gespeichert. Er erscheint erst nach deiner Genehmigung und aktiver Startseitenplatzierung.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "partner_creation_failed");
    }
  };

  return <div className="admin-grid admin-grid--single">
    <form className="admin-panel partner-form" onSubmit={submit}>
      <p className="eyebrow">Neuer Partner</p><h2>Partner prüfen</h2><p>Erfasse nur Personen oder Firmen, deren Werbe- und Startseitenfreigabe tatsächlich vorliegt. Der Eintrag bleibt zuerst ein nicht öffentlicher Entwurf.</p>
      <div className="form-grid"><label className="field"><span>Name der Person oder Firma</span><input required maxLength={160} value={form.displayName} onChange={event => setForm(current => ({ ...current, displayName: event.target.value }))} /></label><label className="field"><span>Art</span><select value={form.partyType} onChange={event => setForm(current => ({ ...current, partyType: event.target.value as "person" | "company" }))}><option value="company">Firma</option><option value="person">Privatperson</option></select></label><label className="field"><span>Ziel-URL (optional, nur HTTPS)</span><input type="url" placeholder="https://…" value={form.destinationUrl} onChange={event => setForm(current => ({ ...current, destinationUrl: event.target.value }))} /></label><label className="field"><span>Kennzeichnung</span><input required maxLength={80} value={form.disclosureLabel} onChange={event => setForm(current => ({ ...current, disclosureLabel: event.target.value }))} /></label></div>
      <label className="consent-toggle"><span>Werbe- und Veröffentlichungsfreigabe liegt tatsächlich vor.</span><input type="checkbox" checked={form.authorizationConfirmed} onChange={event => setForm(current => ({ ...current, authorizationConfirmed: event.target.checked }))} /></label>
      <button className="primary-action" type="submit" disabled={create.isPending || !form.authorizationConfirmed}><Plus size={16} />Entwurf anlegen</button>
      {status ? <p className="form-status" role="status">{status}</p> : null}
    </form>
    <section className="admin-panel"><p className="eyebrow">Freigabe & Sichtbarkeit</p><h2>Reale Partnerprofile</h2>{partners.data.length === 0 ? <p>Es existieren noch keine real angelegten Partnerprofile. Auf der Startseite wird deshalb keine Werbung dargestellt.</p> : <PagedAdminList items={partners.data} render={partner => {
      const windowState = windows[partner.id] ?? { startsAt: toDateTimeInput(partner.startsAt), endsAt: toDateTimeInput(partner.endsAt) };
      const authorizationLabel = partner.authorizationState === "granted" ? "BESTÄTIGT" : partner.authorizationState === "revoked" ? "WIDERRUFEN" : "FEHLT";
      return <article className="admin-row partner-admin-row" key={partner.id}><div><strong>{partner.displayName}</strong><p>{partner.partyType === "company" ? "Firma" : "Privatperson"} · Kennzeichnung: {partner.disclosureLabel}</p><small>Profil: {partner.partnerStatus.toUpperCase()} · Startseite: {(partner.placementStatus ?? "draft").toUpperCase()} · Freigabe: {authorizationLabel}</small></div><div className="partner-row-actions"><div className="admin-row__actions"><select aria-label={`Partnerstatus ${partner.displayName}`} value={partner.partnerStatus} disabled={setPartnerStatus.isPending} onChange={event => { if (window.confirm("Partnerstatus wirklich ändern?")) void setPartnerStatus.mutateAsync({ partnerId: partner.id, status: event.target.value as "draft" | "approved" | "paused" | "removed" }); }}><option value="draft">Entwurf</option><option value="approved">Genehmigt</option><option value="paused">Pausiert</option><option value="removed">Entfernt</option></select><select aria-label={`Startseitenplatzierung ${partner.displayName}`} value={partner.placementStatus ?? "draft"} disabled={setPlacement.isPending} onChange={event => { if (window.confirm("Startseitenplatzierung wirklich ändern?")) void setPlacement.mutateAsync({ partnerId: partner.id, status: event.target.value as "draft" | "active" | "paused" | "expired" | "removed" }); }}><option value="draft">Startseite: Entwurf</option><option value="active">Startseite: Aktiv</option><option value="paused">Startseite: Pausiert</option><option value="expired">Startseite: Abgelaufen</option><option value="removed">Startseite: Entfernt</option></select></div><div className="partner-window"><label><span>Start (optional)</span><input type="datetime-local" value={windowState.startsAt} onChange={event => setWindows(current => ({ ...current, [partner.id]: { ...windowState, startsAt: event.target.value } }))} /></label><label><span>Ende (optional)</span><input type="datetime-local" value={windowState.endsAt} onChange={event => setWindows(current => ({ ...current, [partner.id]: { ...windowState, endsAt: event.target.value } }))} /></label></div><div className="partner-actions"><button className="secondary-action" type="button" disabled={setPlacement.isPending} onClick={() => { if (window.confirm("Gültigkeitszeitraum wirklich speichern?")) void setPlacement.mutateAsync({ partnerId: partner.id, status: partner.placementStatus ?? "draft", startsAt: toIsoOrNull(windowState.startsAt), endsAt: toIsoOrNull(windowState.endsAt) }); }}>ZEITEN SPEICHERN</button><button className="secondary-action" type="button" disabled={setAuthorization.isPending} onClick={() => { const nextState = partner.authorizationState === "granted" ? "revoked" : "granted"; if (window.confirm(nextState === "granted" ? "Freigabe wirklich erteilen?" : "Freigabe wirklich widerrufen?")) void setAuthorization.mutateAsync({ partnerId: partner.id, state: nextState }); }}>{partner.authorizationState === "granted" ? "FREIGABE WIDERRUFEN" : "FREIGABE ERTEILEN"}</button></div><button type="button" className="secondary-action" aria-expanded={openPartnerId === partner.id} onClick={() => setOpenPartnerId(current => current === partner.id ? null : partner.id)}>{openPartnerId === partner.id ? "Produkte schließen" : "Produkte verwalten"}</button>{openPartnerId === partner.id ? <PartnerProducts partnerId={partner.id} partnerName={partner.displayName} /> : null}</div></article>;
    }}/>}</section>
  </div>;
}

function PartnerProducts({ partnerId, partnerName }: { partnerId: number; partnerName: string }) {
  const utils = trpc.useUtils();
  const products = trpc.partners.products.useQuery({ partnerId }, { refetchOnWindowFocus: false });
  const create = trpc.partners.createProduct.useMutation({ onSuccess: () => void utils.partners.products.invalidate({ partnerId }) });
  const setStatus = trpc.partners.setProductStatus.useMutation({ onSuccess: () => { void utils.partners.products.invalidate({ partnerId }); void utils.partners.homepage.invalidate(); } });
  const uploadImage = trpc.partners.uploadProductImage.useMutation({ onSuccess: () => { void utils.partners.products.invalidate({ partnerId }); void utils.partners.homepage.invalidate(); } });
  const [form, setForm] = useState({ title: "", description: "", destinationUrl: "", priceLabel: "" });
  const [notice, setNotice] = useState<string | null>(null);

  const updateProductStatus = async (productId: number, nextStatus: "draft" | "active" | "paused" | "removed") => {
    setNotice(null);
    try {
      await setStatus.mutateAsync({ productId, status: nextStatus });
      setNotice(nextStatus === "active" ? "Produkt ist aktiv und kann innerhalb der freigegebenen Partnerkarte erscheinen." : "Produktstatus aktualisiert.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNotice(message.includes("active_authorized_partner_placement_required")
        ? "Aktivierung blockiert: Der Partner muss genehmigt, aktuell autorisiert und auf der Startseite aktiv platziert sein."
        : "Produktstatus konnte nicht geändert werden. Prüfe die Freigabe und versuche es erneut.");
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    try {
      await create.mutateAsync({ partnerId, product: { title: form.title, description: form.description.trim() || null, destinationUrl: form.destinationUrl, priceLabel: form.priceLabel.trim() || null } });
      setForm({ title: "", description: "", destinationUrl: "", priceLabel: "" });
      setNotice("Produktentwurf gespeichert. Erst ein aktives Produkt eines aktuell freigegebenen Partners kann öffentlich erscheinen.");
    } catch {
      setNotice("Produkt konnte nicht gespeichert werden. Prüfe Ziel-URL und Eingaben.");
    }
  };

  const selectImage = async (productId: number, file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    try {
      const image = await readImageAsBase64(file);
      await uploadImage.mutateAsync({ productId, ...image });
      setNotice("Produktbild geprüft und gespeichert. Sichtbar wird es erst mit einem aktiven, freigegebenen Produkt.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNotice(message.includes("unsupported_image_type") ? "Nur JPG, PNG oder WebP sind zulässig." : message.includes("image_size") ? "Das Bild darf höchstens 8 MB groß sein." : "Das Produktbild konnte nicht geprüft oder gespeichert werden.");
    }
  };

  return <section className="partner-products" aria-label={`Händlerprodukte für ${partnerName}`}>
    <p className="eyebrow">Händlerprodukte</p><h3>Produkte von {partnerName}</h3><p>Produkte erscheinen nach Freigabe im BlackWaterLeaf-Marktplatz. Die Merkliste bleibt lokal; Zahlung, Versand und Kaufabschluss erfolgen ausschließlich beim jeweiligen Partner.</p>
    <form className="form-grid partner-product-form" onSubmit={submit}>
      <label className="field"><span>Produktname</span><input required maxLength={160} value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} /></label>
      <label className="field"><span>Produkt-URL (nur HTTPS)</span><input required type="url" placeholder="https://…" value={form.destinationUrl} onChange={event => setForm(current => ({ ...current, destinationUrl: event.target.value }))} /></label>
      <label className="field"><span>Preisangabe (optional)</span><input maxLength={80} placeholder="z. B. 19,90 €" value={form.priceLabel} onChange={event => setForm(current => ({ ...current, priceLabel: event.target.value }))} /></label>
      <label className="field field--wide"><span>Beschreibung (optional)</span><textarea rows={2} maxLength={1000} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} /></label>
      <button className="secondary-action" type="submit" disabled={create.isPending}><Plus size={15} />{create.isPending ? "Speichert …" : "Produktentwurf anlegen"}</button>
    </form>
    {notice ? <p className="form-status" role="status">{notice}</p> : null}
    {products.isLoading ? <p>Produktentwürfe werden geladen.</p> : products.isError ? <p className="form-status">Produktdaten sind derzeit nicht verfügbar.</p> : products.data?.length ? <PagedAdminList className="partner-product-list" items={products.data} render={product => <article key={product.id}>{product.imageUrl ? <img className="partner-product-thumb" src={product.imageUrl} alt="" /> : <span className="partner-product-thumb partner-product-thumb--empty"><ImagePlus size={17} /></span>}<div><strong>{product.title}</strong>{product.priceLabel ? <span>{product.priceLabel}</span> : null}<small>{product.status.toUpperCase()} · <a href={product.destinationUrl} target="_blank" rel="sponsored nofollow noopener">Ziel prüfen</a></small></div><div className="partner-product-controls"><label className="file-field partner-image-picker"><ImagePlus size={14} /><span>{uploadImage.isPending ? "WIRD GEPRÜFT …" : product.imageUrl ? "BILD ERSETZEN" : "BILD HINZUFÜGEN"}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadImage.isPending} onChange={event => { void selectImage(product.id, event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label><select aria-label={`Produktstatus ${product.title}`} value={product.status} disabled={setStatus.isPending} onChange={event => { if (window.confirm("Produktstatus wirklich ändern?")) void updateProductStatus(product.id, event.target.value as "draft" | "active" | "paused" | "removed"); }}><option value="draft">Entwurf</option><option value="active">Aktiv</option><option value="paused">Pausiert</option><option value="removed">Entfernt</option></select></div></article>}/> : <p>Für diesen Partner sind noch keine Produkte erfasst.</p>}
  </section>;
}

function toDateTimeInput(value: Date | null) {
  return value ? value.toISOString().slice(0, 16) : "";
}

function toIsoOrNull(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function PagedAdminList<T>({ items, render, className = "admin-list" }: { items: T[]; render: (item: T) => ReactNode; className?: string }) {
  const [page, setPage] = useState(0);
  const pageSize = 5;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / pageSize) - 1));
  return <div className={className}>
    {items.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(render)}
    {items.length > pageSize ? <nav className="account-actions" aria-label="Liste durchblättern"><button type="button" className="secondary-action" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Zurück</button><button type="button" className="secondary-action" disabled={(currentPage + 1) * pageSize >= items.length} onClick={() => setPage(currentPage + 1)}>Weiter</button></nav> : null}
  </div>;
}

function BackupPanel() {
  const auth = useAuth();
  const utils = trpc.useUtils();
  const summary = trpc.dataBackup.adminSummary.useQuery(undefined, { enabled: auth.user?.role === "admin", refetchOnWindowFocus: false });
  const [status, setStatus] = useState<string | null>(null);
  if (auth.user?.role !== "admin") return <StatePanel code="BACKUP/ADMIN_ONLY" state="locked" title="Adminrolle erforderlich" body="Die Sicherungsübersicht ist ausschließlich für Admins freigeschaltet." />;
  if (summary.isLoading) return <StatePanel code="BACKUP/LOAD" state="loading" title="Sicherungsstand wird geladen" body="Die Tabellenübersicht wird serverseitig gezählt." />;
  if (summary.isError || !summary.data) return <StatePanel code="BACKUP/ERROR" state="error" title="Sicherung nicht verfügbar" body="Die geschützte Übersicht konnte nicht geladen werden." />;
  const exportUsers = async () => {
    setStatus(null);
    try {
      const data = await utils.dataBackup.adminExportUsers.fetch();
      downloadJson(`blackwaterleaf-konten-${data.generatedAt.slice(0, 10)}.json`, data);
      setStatus("Kontenübersicht heruntergeladen.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "export_failed");
    }
  };
  const labels: Record<keyof typeof summary.data.tables, string> = { users: "Konten", observations: "Beobachtungen", privateHabitats: "Private Habitate", communityPosts: "Community-Beiträge", postComments: "Kommentare", smartDeviceMeasurements: "Messwerte", assistantUsage: "KI-Anfragen" };
  return <section className="admin-panel">
    <p className="eyebrow">Stand {new Date(summary.data.generatedAt).toLocaleString("de-DE")}</p>
    <h2>Datenbank-Übersicht</h2>
    <div className="admin-grid">{(Object.keys(labels) as (keyof typeof labels)[]).map(key => <article key={key} className="admin-row"><div><strong>{summary.data.tables[key].toLocaleString("de-DE")}</strong><p>{labels[key]}</p></div></article>)}</div>
    <div className="admin-row__actions">
      <button className="primary-action" type="button" onClick={() => void exportUsers()}><Download size={16} />Kontenübersicht als JSON</button>
      <button className="secondary-action" type="button" onClick={() => void summary.refetch()}>Aktualisieren</button>
    </div>
    <p>Die Kontenübersicht enthält keine Login-Identitäten oder Passwortdaten. Jeder Nutzer kann sein eigenes vollständiges Backup unter Profil → Einstellungen → Daten-Backup laden.</p>
    {status ? <p className="form-status" role="status">{status}</p> : null}
  </section>;
}
