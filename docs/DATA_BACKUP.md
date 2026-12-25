# Daten-Backup und Wiederherstellung

## Für Nutzer

Jeder angemeldete Nutzer findet unter **Profil → Einstellungen → Daten sichern & wiederherstellen** (Route `/profile/backup`) zwei Funktionen:

1. **Backup herunterladen** – eine JSON-Datei mit Profil, Freigaben, Beobachtungen, privaten Habitaten, Community-Beiträgen, Kommentaren, Likes, Smart-Geräten und Messwerten, XP-Verlauf sowie KI-Nutzungsmetadaten (nur Längen und Modellname, keine Prompt-Inhalte).
2. **Aus Backup wiederherstellen** – ergänzt fehlende eigene Inhalte. Vorhandene Einträge werden übersprungen; es wird nichts gelöscht oder überschrieben. Die Wiederherstellung muss durch Eingabe von `WIEDERHERSTELLEN` bestätigt werden.

## Format (Version 1)

```json
{
  "format": "bwl-user-backup",
  "version": 1,
  "exportedAt": "2026-12-25T12:00:00.000Z",
  "profile": { "...": "ohne Login-Identität (openId) und Storage-Schlüssel" },
  "consents": [],
  "data": {
    "observations": [], "privateHabitats": [], "communityPosts": [],
    "postComments": [], "postLikes": [], "smartDeviceConnections": [],
    "smartDeviceMeasurements": [], "assistantUsage": [],
    "speciesIdentificationFeedback": [], "xpEvents": []
  },
  "counts": {}
}
```

Grenzen beim Export: 20.000 Messwerte, 5.000 Einträge je KI-Nutzung, Feedback und XP-Verlauf (jeweils die neuesten).

## Sicherheitsregeln beim Import

Der Import (`server/routers/dataBackup.ts`, Validierung in `shared/dataBackup.ts`) ist bewusst konservativ:

- Nur eingeloggte Nutzer (`protectedProcedure`); `userId` stammt immer aus der Session.
- Feld-für-Feld-Whitelist statt Spread: IDs, Rollen, Sync-Status und unbekannte Felder werden verworfen.
- Längenbegrenzungen für Texte, JSON-Felder max. 16 KB (Beobachtung) bzw. 64 KB (Habitat).
- Zeitstempel nur aus einem plausiblen Zeitraum (ab 2015, max. +1 Tag).
- Maximal 2.000 wiederherstellbare Einträge pro Vorgang.
- Profil, Freigaben, XP und KI-Verbrauch werden **nie** aus Backups übernommen.
- Öffentliche Sichtbarkeit nur mit aktiver Freigabe (`observation_publishing` bzw. `community_publishing`), sonst `private`.
- Wiederhergestellte Community-Beiträge sind immer Entwürfe (`status = draft`) und durchlaufen die normale Moderation.
- Kommentare und Likes nur zu Beiträgen, die im selben Vorgang neu angelegt oder als eigene erkannt wurden.

## Admin-Bereich

Unter `/admin/backup` (nur Rolle `admin`) gibt es eine Zählerübersicht der Tabellen und eine Kontenliste als JSON – ohne Login-Identitäten oder Passwortdaten.

Bewusst **nicht** übernommen aus dem alten Branch `feature/user-data-backup-restore`:

- `POST /api/admin/backup/restore-users` (hätte Rollen und Konten per JSON überschrieben),
- ungeschützte Express-Routen unter `/api/backup/*` (hatten keine Session-Anbindung),
- ZIP-Verpackung (benötigt zusätzliche Dependency; JSON erfüllt denselben Zweck).

## Betriebssicherung

Komplette Datenbank-Sicherungen gehören auf den Server (MySQL-Dump per SSH/Cron), nicht in die Web-App. Das Feature ergänzt sie für Nutzerdaten und Endkontrolle, ersetzt sie nicht.
