# BlackWaterLeaf: GitHub → IONOS

Der Workflow `.github/workflows/deploy-ionos.yml` ist ausschließlich für `Blackwaterleaf/blackwaterleaf` bestimmt. Er läuft beim Push auf `main` und kann manuell mit `DEPLOY-BLACKWATERLEAF` gestartet werden. BlackWaterLeaf Studio ist nicht enthalten.

## Benötigte GitHub-Environment-Secrets

Im geschützten Environment `production` hinterlegen, ohne Werte in Issues/Logs zu schreiben:

- `IONOS_HOST` – IONOS-Hostname oder IP
- `IONOS_USER` – dedizierter Deploy-Benutzer; nicht der Root-Account
- `IONOS_PORT` – optional, Standard `22`
- `IONOS_SSH_KEY` – privater Ed25519-Schlüssel des Deploy-Benutzers
- `IONOS_KNOWN_HOSTS` – geprüfter SSH-Host-Key, nicht ungeprüft aus dem Workflow erzeugen

Das Environment `production` muss vor der Aktivierung mindestens einen Required Reviewer und einen Deployment-Branch-Schutz `main` bekommen. Ohne diese Freigabe stoppt GitHub den Produktionsjob.

## Ablauf

1. Checkout von `main`.
2. `pnpm install --frozen-lockfile`, TypeScript-Check, Vitest und Produktionsbuild.
3. Ausschluss von Secrets, `.env`, Nutzerdaten, Uploads, Medien und Build-Caches.
4. Archiv plus SHA-256-Manifest als unveränderliches Artefakt.
5. Upload nach `/tmp` und serverseitige Hash-Prüfung.
6. Release unter `/opt/blackwaterleaf/releases/<commit-sha>`.
7. Atomischer Symlink-Wechsel auf `/opt/blackwaterleaf/current`.
8. Compose-Build, HTTPS-Healthcheck und bei Fehlern Rückwechsel auf den vorherigen Release.

Die Datenbank-Volume und `/opt/blackwaterleaf/media` werden nicht gelöscht oder überschrieben. Datenbankmigrationen sind nicht Teil dieses Workflows.
