# Natur-App: öffentlicher Android-Feed

Stand: 21.12.2026, nach erfolgreicher Veröffentlichung von PR #16. Ausschließlich BlackWaterLeaf Natur-App, Repository `Blackwaterleaf/blackwaterleaf`. Studio, VM-Umzug, DNS und PC-Aufräumung bleiben unberührt.

## Kurzbefund

Die abgemeldete Android-App meldet `No procedure found on path "community.publicFeed"`. Dies ist kein Anmeldefehler. GitHub-main und IONOS liefen bei der Prüfung auf `b177da1463d44621bf753911dffee62140683434`. Der anonyme GET auf `community.publicFeed` lieferte HTTP 404, während `community.feed` mit demselben korrekt kodierten `{limit:12}` HTTP 200 und echte öffentliche Beiträge lieferte. Der öffentliche Healthcheck bestätigte denselben Release.

PR #16 ist bereits gemergt und automatisch auf IONOS bereitgestellt. Die damaligen Benachrichtigungs- und Nachrichtenmodule werden nicht erneut veröffentlicht oder verändert. Dieser Folgepatch behebt einen weiteren, klar abgegrenzten Schnittstellenbruch.

## Änderung

`server/routers/community.ts` ergänzt `community.publicFeed` als öffentliche tRPC-Query. Sie akzeptiert den bestehenden Android-Aufruf `{limit:12}`, erlaubt 1 bis 20 Beiträge und verwendet 12 als Standard. Es ist kein Token notwendig. Die vorhandene Web-Query `community.feed` bleibt öffentlich, erlaubt weiterhin bis zu 50 Beiträge und behält ihren Standard von 20.

Beide Verfahren nutzen dieselbe `readPublicFeed`-Implementierung. Die bestehenden SQL- und Rechtefilter werden beibehalten: ausschließlich `published`, Sichtbarkeit `public`, aktiver Autor und gültige Zuordnung zum Autor. Private, unveröffentlichte, versteckte, entfernte sowie Beiträge gesperrter oder gelöschter Autoren werden nicht ausgegeben. Medien müssen zum konkreten Beitrag und zu dessen Autor gehören und öffentlich sein. Private Mediendateien oder Dateien anderer Autoren/Beiträge werden nicht signiert.

Die Antwort bleibt ein direktes Array im bestehenden tRPC-Envelope `result.data.json`, nicht `{items:[...]}`. Beitrag-ID, Autor, Inhalt, Naturbereich, Medien-Array, Zähler und Zeitangaben bleiben erhalten. Ein zusätzliches `author.displayName` bietet die von der älteren Android-Quelle erwarteten Namens-Fallbacks. Private Kontofelder wie E-Mail und OpenID werden nicht ausgegeben. Ein Datenbankfehler wird nicht als leerer erfolgreicher Feed verborgen.

Keine Änderung an Anmeldung, privaten Verfahren, Datenbanktabellen, Abhängigkeiten, Workflow oder Produktionskonfiguration. Keine Migration, keine Live-Schreibtests und keine neue APK.

## Android-Startablauf aus der vorhandenen Quelle

Die untersuchte ältere Quelle liegt in `mobile-natur`, nicht im einfacheren `mobile` aus aktuellem main. Ob diese Quelle exakt zur installierten APK gehört, ist nicht abschließend bestätigt.

In dieser Quelle lädt das abgemeldete Home zunächst `platform.availability`, anschließend `community.publicFeed` mit Limit 12. Ein Feed-Fehler setzt den gemeinsamen Ladezustand auf `error`; die Oberfläche bleibt sichtbar, das Beitrags-Array bleibt beim Erststart leer. Es gibt dort keinen automatischen Fallback auf `community.feed`. Der abgemeldete Community-Bildschirm nutzt ebenfalls `community.publicFeed`.

`HomePublicFeed` erwartet ein direktes Beitrags-Array, ein Autor-Objekt, ein Medien-Array und bei Medien `accessUrl`. Der neue Backend-Vertrag erfüllt dieses Format ohne APK-Neubau. Die gesonderte Profilfunktion `refreshPublicPosts` lädt dagegen `profile.publicPosts`, benötigt ein Konto und ist nicht Ursache dieses abgemeldeten Home-Fehlers.

Relevante Quellstellen: `mobile-natur/App.tsx` 665–675, 708–714, 718, 769–777, 1508–1535, 1559–1582, 3986–4000; `mobile-natur/src/api.ts` 180–189, 381–421, 448–449, 484–485, 778. Diese Verweise beziehen sich auf die lokal vorhandene ältere Quelle, nicht auf einen bestätigten APK-Build.

## Prüfungen

- 31 neue isolierte Tests in `server/community-public-feed-repair.test.ts` bestanden.
- Gesamte Regression: **47 Testdateien, 350 Tests bestanden**.
- TypeScript `check`, Produktionsbuild und `git diff --check` bestanden.
- Echte `appRouter.createCaller`-Aufrufe und Express/tRPC-HTTP-Requests prüfen anonymen Erfolg, direktes JSON-Array, Standard- und Eingabegrenzen, Veröffentlichung/Sichtbarkeit/Autorenstatus, Autoren- und Beitragsbindung der Medien, Reihenfolge/Limit, Datenbank- und Medienfehler sowie unverändertes HTTP 401 für private `myPosts`.
- Die isolierte Datenbankhilfe wertet die tatsächlichen Drizzle-SQL-Prädikate über lokalen Fixtures aus. Nicht unterstützte Ausdrücke schlagen fehl. Keine echte MySQL-Verbindung, keine Produktionsdaten, keine Migration und keine Schreiboperationen.
- Vor Veröffentlichung ist die Live-Route weiterhin HTTP 404. Ein lokaler grüner Test ist kein Live-Abnahmenachweis.

## Breiterer Android-Schnittstellenvergleich

Ein TypeScript-AST-Skript erfasste sämtliche literal benannten `trpcGet`/`trpcPost`-Aufrufe aus den vollständigen 806 Zeilen der vorhandenen `mobile-natur/src/api.ts` und verglich sie mit den tatsächlich registrierten `appRouter._def.procedures` auf main `b177da1`.

Ergebnis **vor diesem Folgepatch**: 120 unterschiedliche Pfad-/Methodenverträge, 45 registrierte Pfade, **75 fehlende Pfade**. Zudem ruft diese Quelle `sensors.outdoor` als Mutation/POST auf, während das aktuelle Backend dafür eine Query/GET registriert. Nach Ergänzung von `community.publicFeed` sind 46 dieser Pfade registriert und 74 weiterhin nicht vorhanden. Das ist eine Namens- und Methodeninventur, keine Prüfung aller Inputs, Antworten, Rechte, Datenbankabhängigkeiten oder tatsächlich genutzten APK-Funktionen.

| Modul | Fehlende Pfade auf main vor diesem Patch |
| --- | --- |
| admin | 3 |
| analytics | 1 |
| assistant | 1 |
| billing | 3 |
| care | 6 |
| challenges | 4 |
| community | 9, davon `publicFeed` hier ergänzt |
| feedback | 5 |
| gamification | 1 |
| habitats | 2 |
| live | 9 |
| observations | 3 |
| partners | 4 |
| profile | 3 |
| promoCodes | 6 |
| search | 5 |
| social | 10 |

### Genau benannte Lücken vor dem Patch

- **admin:** `setAccountProAccess`, `setAccountRoles`, `deletePublicPost`.
- **analytics:** `overview`.
- **assistant:** `submitPlantCorrection`.
- **billing:** `me`, `plans`, `createCheckout`.
- **care:** `today`, `mine`, `createPlan`, `createTask`, `updateTask`, `addJournal`.
- **challenges:** `listPublished`, `myProgress`, `join`, `refreshProgress`.
- **community:** `publicFeed` (dieser Patch), `updateComment`, `deleteComment`, `report`, `blockUser`, `unblockUser`, `uploadDraftVideo`, `updateMine`, `deleteMine`.
- **feedback:** `staffQueue`, `updateStaffEntry`, `submit`, `preferences`, `updatePreferences`.
- **gamification:** `leaderboard`.
- **habitats:** `uploadImage`, `deleteImage`.
- **live:** `capabilities`, `list`, `byId`, `messages`, `viewerPresence`, `viewerTicket`, `sendMessage`, `update`, `rotateSelfHostedKey`.
- **observations:** `responses`, `respond`, `map`.
- **partners:** `marketplaceEvent`, `submitInquiry`, `inquiryQueue`, `updateInquiry`.
- **profile:** `replaceSocialAccounts`, `exportData`, `publicPosts`.
- **promoCodes:** `status`, `myRedemptions`, `redeem`, `list`, `create`, `revoke`.
- **search:** `unified`, `plantById`, `aquariumById`, `terrariumById`, `catalogByRealm`.
- **social:** `relationship`, `adminProfile`, `followers`, `following`, `follow`, `unfollow`, `removeFollower`, `saved`, `save`, `unsave`.

Die weiteren Lücken werden **nicht** durch Dummy-Responses, gelockerte Rechte oder das ungeprüfte Kopieren kompletter alter Router verdeckt. Ein vorhandener Verfahrensname belegt ebenfalls noch keine vollständige Kompatibilität. Die ältere Community-Quelle enthält zusätzlich Zeitsteuerung/Ablaufregeln über `publishAt`/`expiresAt`, die aktuelles main nicht im Beitrags-Schema abbildet; dieser kleine Kompatibilitätspatch übernimmt sie nicht und behauptet deshalb keine vollständige Wiederherstellung des älteren Funktionsumfangs.

## Veröffentlichung und noch offene Abnahme

Dieser Patch wird auf einem neuen Reparaturbranch vorbereitet. Die Freigabe für PR #16 gilt nicht pauschal als Freigabe zum Merge dieses Folgepatches. Vor einem Merge sind dessen konkrete Änderungen und CI zu prüfen; ein freigegebener Merge auf main würde den bereits bestehenden GitHub→IONOS-Workflow auslösen. Kein zusätzlicher manueller Deploy.

Nach freigegebener Veröffentlichung: Release/Healthcheck bestätigen, den exakten anonymen GET auf Root und www prüfen und dann die installierte Android-App abgemeldet neu laden. Öffentliche Beiträge müssen ohne 404 erscheinen; bei tatsächlich keinem öffentlichen Beitrag muss die leere Ansicht ohne technische Fehlermeldung angezeigt werden. Diese Echtgerät-Abnahme und die übrigen 74 Pfadlücken sind noch offen. Keine Aussage „die gesamte App funktioniert jetzt“.
