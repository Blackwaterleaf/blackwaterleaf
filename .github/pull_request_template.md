## Zusammenfassung
<!-- Was ändert dieser PR und warum? -->

## Basis-Stand & Geltungsbereich
- [ ] Branch basiert auf aktuellem `main` (keine veralteten Drafts > 14 Tage)
- [ ] Nur Natur-App (`Blackwaterleaf/blackwaterleaf`), BlackWaterLeaf Studio nicht berührt
- [ ] Keine Produktions-Secrets oder `.env`-Werte enthalten

## Risiko & Auswirkungen
- **Betroffene Bereiche:** <!-- z. B. Client-UI, tRPC-Router, Auth, DB-Schema, Deploy -->
- **Datenbank-Migration nötig?** Nein / Ja (wenn ja: idempotent und rückwärtskompatibel)
- **Große Medien/Binärdateien?** Nein (Videos/Rohdaten gehören in den IONOS-Speicher `BWL_STORAGE_ROOT`, nicht ins Git-Repo)

## Verifikation
- [ ] `pnpm check` (TypeScript)
- [ ] `pnpm test` (Tests grün)
- [ ] `pnpm build` (Build grün)
- [ ] Nach Deploy live geprüft (`/healthz` + betroffener Ablauf)

## Rollback
- Letzter bekannter stabiler Commit vor diesem Merge: `<!-- Commit-SHA -->`
- Rücknahme über erneuten Deploy dieses Commits (`workflow_dispatch` auf `deploy-ionos.yml` mit Bestätigung) oder `git revert`.
