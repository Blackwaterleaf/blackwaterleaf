# Natur-App: Benachrichtigungs- und Nachrichten-API wiederherstellen

## Ursache und Umfang

Am 21.12.2026 lieferte die öffentliche Natur-App für `notifications.unreadCount`, `notifications.feed` und `messages.unreadCount` jeweils HTTP 404 mit `No procedure found`. GitHub `main` und Production standen beide auf `e60075f8791cf38439b81e02d9c8f1cf61319150`. Die fehlenden Router waren daher bereits im aktuellen Repositorystand nicht enthalten, nicht lediglich noch nicht deployed.

Diese Reparatur ergänzt gezielt `notifications` und `messages` in der aktuellen Routerregistrierung. Die bestehenden App-Eingabe- und Antwortformate bleiben erhalten. Es werden weder ältere Gesamtstände zurückgespielt noch UI, KI, Storage, DNS, Cube-Migration oder BlackWaterLeaf Studio geändert.

## Bestehende Datenbank, keine Migration

Die benötigten fünf Tabellen wurden am 21.12.2026 auf der eindeutig bestätigten Production-VM ausschließlich per `information_schema`-SELECT geprüft: `notifications`, `notification_preferences`, `direct_conversations`, `direct_messages` und `user_blocks`. Alle verwendeten Spalten und relevanten Indizes sind vorhanden.

`drizzle/messaging.ts` bildet diese bestehenden Tabellen für die Queries ab. Es enthält keine Migration und löst keine DDL aus. Der bestehende `drizzle/schema.ts`, die Migrationen und die Datenbank bleiben unverändert. Die neue Abbildung darf nicht als Anlass zum automatischen Generieren oder Ausführen einer Datenbankmigration verwendet werden.

## Wiederhergestellte Verträge

- `notifications`: `feed`, `feedPage`, `unreadCount`, `markRead`.
- `messages`: `unreadCount`, `conversations`, `messages`, `start`, `send`, `markRead`.

Alle zehn Verfahren nutzen die aktuelle serverseitige Anmeldung und den Aktivstatus. Benachrichtigungen sind an den Empfänger gebunden; private Nachrichten an die beiden Gesprächsteilnehmer. Bidirektionale Blockierungen und aktive Empfänger werden geprüft. Eingaben werden validiert, Zähler liefern echte Daten oder einen Fehler, keine erfundenen Erfolgswerte.

Gesprächserstellung, Nachricht, Zeitstempel und Empfängerbenachrichtigung werden bei `start` gemeinsam transaktional geschrieben. `send` verwendet ebenfalls eine Transaktion. Die ältere automatische Kontosperre durch einzelne Inhaltswörter wird nicht übernommen: Die Inhaltsvalidierung kann eine Nachricht ablehnen, verändert aber niemals den Kontostatus. Unerwartete Datenbankfehler werden nicht als leere Gesprächsliste verschluckt.

## Lokale Prüfung

Geprüft am 21.12.2026 mit Node 26.13.0, Vitest 2.1.9 und den unveränderten Projektabhängigkeiten aus dem Lockfile:

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript (`pnpm check`) | Bestanden |
| Vollständige Testsuite (`pnpm test`) | 46 Testdateien, 319 Tests bestanden |
| Neue API-/Rechteprüfungen | 108 Tests bestanden |
| Neue HTTP-Vertragsprüfungen | 32 Tests bestanden |
| Neue bestehende-Schema-Prüfungen | 8 Tests bestanden |
| Produktionsbuild (`pnpm build`) | Bestanden |
| `git diff --check` | Bestanden |

Die neuen API-Tests rufen den vollständigen `appRouter.createCaller` auf. Eine deterministische isolierte In-Memory-Datenbank wertet echte Drizzle-SQL-Ausdrücke mit dem MySQL-Dialekt aus. HTTP-Tests verwenden Express und den tatsächlichen tRPC-Adapter. Keine Testdaten werden auf Production geschrieben; es werden keine Production-Zugangsdaten verwendet.

Geprüft sind insbesondere Anonym-/Sperr-/Rollenfälle, eigene und fremde Konten, Empfängerbindung, Gesprächsteilnahme, Blockierungen in beiden Richtungen, Transaktionsrollback, Eingabegrenzen und echte Fehlerweitergabe. Die GitHub-CI verwendet weiterhin Node 22; ihre eigene Prüfung ist zusätzlich vor einer Freigabe abzuwarten.

## Abnahmegrenzen und spätere Bereitstellung

Ein erfolgreicher lokaler Test ist kein bereits erfolgtes IONOS-Deployment und kein Echtgerät-Test der installierten APK. Ein echter MySQL-Write-/End-to-End-Test mit getrennten Testkonten wurde in dieser Reparatur nicht ausgeführt. Die Tabellenstruktur wurde auf Production nur lesend bestätigt.

Vor einer Veröffentlichung: GitHub-CI erfolgreich abschließen, aktuellen `main` erneut prüfen und den bestehenden Deployment-Workflow verwenden. Keine manuelle Live-Dateireparatur, keine Änderung des Deploymentziels auf den pausierten Cube. Nach einer Veröffentlichung müssen die wiederhergestellten privaten Verfahren für anonyme Anfragen HTTP 401 statt 404 liefern; für angemeldete Benutzer sind Zähler, Feed, Nachrichten und Rechte auf dem tatsächlichen Web-/Android-Ablauf zu testen. Der Healthcheck allein ersetzt diese Funktionsabnahme nicht.

Das übernommene Nachrichtenlimit von 100 Nachrichten pro Stunde wird vor der Schreibtransaktion gezählt. Es ist keine vollständig atomare Parallelitätsbegrenzung. Auch die Aktivstatus-/Blockierprüfung ist keine transaktionale Sperre gegen zeitgleiche Änderungen; diese weitergehende Härtung ist nicht Bestandteil dieser gezielten Schnittstellenreparatur.
