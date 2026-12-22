# Laufevents

Anmeldefristen, Gebühren und Erinnerungen für Halbmarathons und Marathons (Europa plus Majors) als iPhone-Web-App.
Die Daten werden täglich aus Veranstalterseiten und öffentlichen Übersichten gesammelt und zeigen Quelle und Verlässlichkeit.
Angaben ohne Gewähr, verbindlich ist die Seite des Veranstalters.

## Lokal
Node 22 oder neuer.
```bash
npm ci
npm run dev
npm run lint && npm test && npm run build
```

## Einrichtung
1. GitHub-Repo `laufevents-pwa` (öffentlich), Branch `main` pushen.
2. Settings → Pages → Source: **GitHub Actions**.
3. Actions → „Daten sammeln“ einmal von Hand starten und prüfen, dass Sammeln und Deployment grün sind.
4. Push-Worker nach [worker/README.md](worker/README.md) einrichten (`wrangler login`, KV, Secrets, Deployment).
5. Settings → Secrets and variables → Actions → **Variables**: `VITE_PUSH_URL` (Worker-Adresse) und
   `VITE_VAPID_PUBLIC_KEY` anlegen, dann „Deploy to GitHub Pages“ neu starten. Ohne die Werte baut die App ohne Push.
6. Auf dem iPhone die Seite in Safari öffnen, „Zum Home-Bildschirm“, in der App unter Einstellungen den Kopplungscode einfügen.

Kalender-Abo ohne Push-Worker: `data/laufevents.ics` unter der Pages-Adresse.

## Betrieb
- `collect.yml` läuft täglich um 04:17 UTC, committet `public/data` und deployt. Fallen alle Quellen aus, wird der Lauf rot
  und nichts überschrieben; einzelne Ausfälle stehen in `events.json` unter `sources`.
- GitHub schaltet Zeitpläne in Repos ohne Aktivität nach 60 Tagen ab. Kommt die Warnung „Daten älter als 48 Stunden“, unter Actions nachsehen.
- Pflege zum Jahreswechsel: Abschnitt „Jährliche Pflege“ in [CLAUDE.md](CLAUDE.md).
