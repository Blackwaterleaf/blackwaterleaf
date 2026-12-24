import { useI18n } from "@/i18n";
import { Link } from "wouter";

// Runde 2 (Audit V3): Entwürfe für Impressum, Datenschutz und Hinweis zur Anmeldung.
// Stand: 23.12.2026. Nicht veröffentlicht vor anwaltlicher Prüfung.
// Alle Angaben stammen aus den vom Betreiber genannten Daten und aus dem tatsächlichen Code.
const DRAFT_DATE = "23.12.2026";

const PROVIDER = {
  name: "Tim Höfges",
  street: "Lohstraße 23",
  city: "47589 Uedem",
  country: "Deutschland",
  email: "info.blackwaterleaf@gmail.com",
  phone: "+49 157 56131482",
};

function DraftBanner({ locale }: { locale: string }) {
  return (
    <p className="legal-draft" role="note">
      ENTWURF · Stand {DRAFT_DATE} · rechtlich noch nicht geprüft – wird erst nach anwaltlicher Prüfung freigegeben.
      {locale !== "de" ? " The German version is legally binding." : ""}
    </p>
  );
}

function LegalLayout({ title, locale, children }: { title: string; locale: string; children: React.ReactNode }) {
  return (
    <main className="legal-page">
      <article className="legal-document">
        <Link href="/" className="account-back">← Zurück zu BlackWaterLeaf</Link>
        <DraftBanner locale={locale} />
        <h1>{title}</h1>
        {children}
        <nav className="legal-switch" aria-label="Rechtliches">
          <Link href="/impressum">Impressum</Link>
          <Link href="/datenschutz">Datenschutz</Link>
        </nav>
      </article>
    </main>
  );
}

export function Impressum() {
  const { locale } = useI18n();
  return (
    <LegalLayout title="Impressum" locale={locale}>
      <p>Angaben gemäß § 5 DDG</p>
      <h2>Diensteanbieter</h2>
      <address>
        {PROVIDER.name}
        <br />
        {PROVIDER.street}
        <br />
        {PROVIDER.city}
        <br />
        {PROVIDER.country}
      </address>
      <p>
        Rechtsform: Einzelunternehmen. Inhaber: {PROVIDER.name}.
      </p>
      <h2>Kontakt</h2>
      <p>
        E-Mail: <a href={`mailto:${PROVIDER.email}`}>{PROVIDER.email}</a>
        <br />
        Telefon: <a href="tel:+4915756131482">{PROVIDER.phone}</a>
      </p>
      <h2>Verantwortlich für Inhalte</h2>
      <p>{PROVIDER.name}, Anschrift wie oben.</p>
      <h2>Umsatzsteuer und Register</h2>
      <p>
        Das Einzelunternehmen ist Kleinunternehmen im Sinne von § 19 UStG. Es verzichtet auf die Erhebung der Umsatzsteuer und weist keine Umsatzsteuer aus. Eine Umsatzsteuer-Identifikationsnummer wird nicht geführt. Ein Registereintrag (z. B. Handelsregister) besteht nicht.
      </p>
      <p className="legal-note">
        Hinweis für die anwaltliche Prüfung: § 5 Abs. 1 Nr. 4 und Nr. 6 DDG sind damit erledigt, solange kein Registereintrag und keine USt-IdNr. bestehen.
      </p>
    </LegalLayout>
  );
}

export function Datenschutz() {
  const { locale } = useI18n();
  return (
    <LegalLayout title="Datenschutzerklärung" locale={locale}>
      <h2>1. Verantwortlicher</h2>
      <p>
        {PROVIDER.name}, {PROVIDER.street}, {PROVIDER.city}, {PROVIDER.country}. E-Mail:{" "}
        <a href={`mailto:${PROVIDER.email}`}>{PROVIDER.email}</a>, Telefon: {PROVIDER.phone}.
      </p>

      <h2>2. Hosting</h2>
      <p>
        Die Website läuft auf einem Server der IONOS SE, Montabaur. Der Server steht im Rechenzentrum Berlin (Deutschland). Der Hoster verarbeitet technisch notwendige Verbindungsdaten. Mit IONOS besteht eine Vereinbarung zur Auftragsverarbeitung (Art. 28 DSGVO). Die AVV wurde am 23.12.2026 im IONOS-Konto elektronisch abgeschlossen.
      </p>
      <p>
        Bei jedem Aufruf speichert der Webserver automatisch technische Zugriffsdaten (IP-Adresse, Datum und Uhrzeit, abgerufene Seite, übertragene Datenmenge, Browsertyp). Zweck: sicherer Betrieb und Abwehr von Angriffen. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO. Die Zugriffsprotokolle werden täglich gewechselt, komprimiert und nach 14 Tagen gelöscht.
      </p>

      <h2>3. Konto und Anmeldung</h2>
      <p>
        Du kannst dich mit Google anmelden oder ein Konto mit E-Mail-Adresse und Passwort erstellen. Verarbeitet werden: E-Mail-Adresse, optional Anzeigename, Passwort (nur als gesalzener Hash mit scrypt gespeichert, nie im Klartext) und von dir hochgeladenes Profilbild. Bestätigungs- und Passwort-Reset-Links sind einmalig und zeitlich begrenzt. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        Bestätigungs- und Reset-E-Mails werden über den E-Mail-Dienst Resend (Plus Five Five, Inc., USA) versendet. Resend verarbeitet dafür deine E-Mail-Adresse und den Inhalt der E-Mail als Auftragsverarbeiter. Die Verarbeitung findet in den USA statt; abgesichert ist sie durch den Datenverarbeitungszusatz von Resend mit den EU-Standardvertragsklauseln (Art. 46 Abs. 2 lit. c DSGVO). Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.
      </p>
      <p>
        Du kannst dein Konto jederzeit unter Profil → „Konto endgültig löschen“ löschen. Dabei werden Profil, Beiträge, Kommentare, Bilder, Nachrichten und Anlagen gelöscht und alle Sitzungen auf allen Geräten beendet.
      </p>

      <h2>4. Cookies und lokale Speicherung</h2>
      <p>
        BlackWaterLeaf setzt ausschließlich technisch notwendige Cookies (Anmeldesitzung, sicher und nicht durch Skripte auslesbar). Im Browser werden nur Einstellungen und Merker gespeichert: Sprache, Einheitensystem, Darstellung, Willkommenshinweis, Merkliste und Warenkorb. Es gibt keine Werbe-Cookies, keine Tracking-Cookies und keine Analyse- oder Statistikdienste Dritter. Rechtsgrundlage: § 25 Abs. 2 Nr. 2 TDDDG, Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <h2>5. Schriften und Bilder</h2>
      <p>
        Schriften werden vom eigenen Server ausgeliefert, nicht von Google. Bilder werden verkleinert als WebP vom eigenen Server geladen.
      </p>

      <h2>6. Standort und Wetter</h2>
      <p>
        Für die Wetteranzeige fragt die Website deinen Standort ab, nur nach deiner ausdrücklichen Freigabe im Browser. Die Koordinaten werden zur Abfrage der Wetterdaten an Open-Meteo (open-meteo.com, Schweiz) übermittelt und auf unserem Server nicht gespeichert. Ohne Freigabe wird kein Standort übertragen. Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO; die Freigabe kannst du jederzeit im Browser widerrufen.
      </p>
      <p>
        Die Karte lädt erst, wenn du auf „Meinen Standort anzeigen“ klickst. Sie wird von der OpenStreetMap Foundation (Cowley Road, Cambridge, Vereinigtes Königreich) bereitgestellt; dabei übermittelt dein Browser deine IP-Adresse und die angezeigten Kartenkoordinaten an openstreetmap.org. BlackWaterLeaf speichert deinen Standort nicht. Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO (deine Freigabe durch den Klick).
      </p>

      <h2>7. Inhalte, Beobachtungen und Bilder</h2>
      <p>
        Wenn du Beobachtungen, Becken- und Terrariendaten, Wasserwerte, Fotos oder Community-Beiträge anlegst, speichern wir diese, um den Dienst bereitzustellen. Du entscheidest, was privat bleibt und was sichtbar wird. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <h2>8. KI-Assistent und KI-Bestimmung</h2>
      <p>
        Der KI-Assistent und die KI-Bildbestimmung sind derzeit deaktiviert und erzeugen keine Antworten. Sollte eine Funktion aktiviert werden, informieren wir vorher darüber, welcher Anbieter und welches Modell verwendet wird, welche Daten übertragen werden und wie hoch die Kosten pro Bestimmung sind.
      </p>

      <h2>9. Anmeldung mit Google</h2>
<p>
Wenn du „Mit Google anmelden“ wählst, meldest du dich über dein Google-Konto an (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland). Google übermittelt an BlackWaterLeaf dafür deine E-Mail-Adresse, die Angabe, dass sie verifiziert ist, deinen Namen und eine Google-Konto-Kennung. Wir verwenden diese Angaben, um dein BlackWaterLeaf-Konto zu erstellen oder über deine E-Mail-Adresse zu erkennen und anzumelden. Ein Passwort erhält BlackWaterLeaf dabei nicht. Zugriff auf Gmail, Drive, Kontakte oder andere Google-Daten wird nicht beantragt. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO. Für die Anmeldung bei Google selbst gelten die Datenschutzbestimmungen von Google. [Für die Prüfung: Sitz von Google Ireland Limited zum Prüfzeitpunkt bestätigen.]
</p>

      <h2>10. Partner und Marktplatz</h2>
      <p>
        Der Marktplatz zeigt Produkte von Partnerunternehmen an. Eine Bestellung wird nicht bei uns aufgegeben: Mit „Zum Angebot“ verlässt du unsere Website und gehst zum Shop des Partnerunternehmens, das seine Angebote selbst verkauft. Dort legst du die Bestellung an, dort erfolgen Zahlung und Lieferung. Für die Bestellung gelten Impressum, Datenschutz und AGB des jeweiligen Partners; dieser verarbeitet die dafür nötigen Daten (z. B. Name, Anschrift, Zahlungs- und Lieferdaten) in eigener Verantwortung. Die Links zum Partner-Shop sind Partnerprogramm-Links (Affiliate-Links). Beim Klick werden das Kennzeichen unseres Partnerprogramms und übliche technische Verbindungsdaten (z. B. IP-Adresse, Zeitpunkt) an den Partner bzw. sein Partnerprogramm übermittelt, damit dort eine Provision unserem Empfehlungsbereich zugeordnet werden kann. Dafür ist der Partner bzw. sein Partnerprogramm eigenständig verantwortlich. Auf unserer Website werden dafür keine Cookies gesetzt. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Interesse an der Vergütung von Empfehlungen). Bitte lies auch dort die Hinweise, bevor du bestellst.
      </p>

      <h2>11. Speicherdauer</h2>
      <p>
        Kontodaten werden gespeichert, solange das Konto besteht, und bei der Kontolöschung vollständig entfernt, soweit keine gesetzlichen Aufbewahrungspflichten entgegenstehen. Einträge im manipulationssicheren Sicherheits- und Moderationsprotokoll (z. B. Sperren, Prüfentscheidungen) bleiben ohne Name, E-Mail und Profilangaben erhalten, weil sie der Nachweispflicht dienen (Art. 17 Abs. 3 lit. b und e DSGVO). [Löschfristen für Logfiles und Sicherungskopien bestätigen.]
      </p>

      <h2>12. Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO) sowie das Recht, eine Einwilligung jederzeit zu widerrufen. Wende dich dafür an{" "}
        <a href={`mailto:${PROVIDER.email}`}>{PROVIDER.email}</a>.
      </p>
      <p>
        Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, in Deutschland zum Beispiel bei der Landesbeauftragten für Datenschutz und Informationsfreiheit Nordrhein-Westfalen.
      </p>

      <h2>13. Verschlüsselung</h2>
      <p>Die Website wird über eine verschlüsselte HTTPS-Verbindung ausgeliefert.</p>

      <p className="legal-note">
        Entwurf vom {DRAFT_DATE}, erstellt auf Grundlage des tatsächlichen Funktionsumfangs der Website. Punkte in [eckigen Klammern] müssen vor Veröffentlichung geklärt werden. Für die Prüfung außerdem: Als Kleinunternehmer ohne Arbeitnehmer ist ein Datenschutzbeauftragter nach § 38 BDSG in der Regel nicht erforderlich; ein Verzeichnis der Verarbeitungstätigkeiten nach Art. 30 DSGVO ist bei regelmäßiger Verarbeitung dennoch zu führen. Veröffentlichung erst nach anwaltlicher Prüfung.
      </p>
    </LegalLayout>
  );
}
