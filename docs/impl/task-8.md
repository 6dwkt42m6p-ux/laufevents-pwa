# Impl-Notiz: Task 8 (Push-Worker und Kopplung)

Tests: `tests/worker/{http,cron,push,gen-keys}.test.ts`, `tests/src/{push,notify,pushui}.test.ts(x)` neu (vorher rot) ·
`npm run lint && npm test && npm run build` grün, 180 Tests · `wrangler deploy --dry-run` grün.

## Bibliothek
`@block65/webcrypto-web-push` 2.0: nur WebCrypto (läuft im Worker), `aes128gcm` und `vapid` (RFC 8291/8292, laut Doku
von Apple akzeptiert), eine Abhängigkeit. Geprüft durch Entschlüsseln mit `node:crypto`; der Entschlüsseler ist selbst
gegen den Vektor aus RFC 8291 Anhang A getestet.

## Festlegungen, wo Plan und Spec nichts sagen
- Terminmeldungen (`worker/src/cron.ts`): nur künftige, nicht geschätzte Werte. Ohne Status Start/Frist/Auslosung/Lauftag,
  `applied` Auslosung/Zahlung/Lauftag, `accepted` Zahlung/Lauftag, `rejected` nichts. Gescheiterte werden wiederholt.
- `runtime.seen` = `{ generatedAt, races }`. `DELETE /state` löscht `user` und `runtime`.
- `POST /test`: 409 ohne Kopplung, 502 bei Versandfehler, 410 (und `user` gelöscht) bei 404/410.
- Die App fragt vor jedem Abgleich `GET /state`; bei `paired: false` legt sie nichts neu an, sondern fordert dazu auf.
- Abhängigkeiten stehen im Wurzel-`package.json`; `worker/package.json` enthält nur Skripte.
- Der Service Worker heißt jetzt `push-sw.js` (vorher `sw.js`, noch nie veröffentlicht). Eigenes `tsconfig.sw.json`.

## Für Task 9 und Deployment
- `deploy.yml` braucht beim Build `VITE_PUSH_URL` und `VITE_VAPID_PUBLIC_KEY` (Repo-Variablen, keine Secrets).
- In `worker/wrangler.toml` KV-ID und `VAPID_PUBLIC_KEY` eintragen; Ablauf in `worker/README.md`.

## Offen
- Nicht auf echtem iPhone und nicht gegen echte Push-Dienste geprüft (Berechtigung, Zustellung, Tipp auf Mitteilung).
- KV-Verzögerung: direkt nach dem Einschalten kann `GET /state` kurz „nicht gekoppelt“ melden; beim nächsten Öffnen weg.

## Nachbesserung zum Review (`review-task-8.md`)
Tests: `tests/src/push-sw.test.ts`, `tests/shared/formatter.test.ts` neu, Worker-, App- und Reminder-Tests ergänzt
(vorher rot) · Lint, 281 Tests, Build und Dry-Run grün. S5 per Mutation gegengeprüft (je ein Test rot).
- S1–S5, K1–K3, K5–K7 behoben; K4 als bekannte Grenze in `CLAUDE.md`.
- `runtime.goneEndpoint` ersetzt das Löschen von `user` im Cron. Die Daten dort bleiben bis „Push aus“ oder neuem Abo.
- `seen` und die Versandschlüssel nutzen UTC-Zeitpunkte; Termine einer Ausgabe kommen als eine Meldung.

### Restrisiken
- Scheitert das Schreiben von `runtime` dauerhaft (z. B. KV-Tageslimit), geht der erste fällige Block in jedem Lauf
  erneut raus, bis zum Ende des Reminders (höchstens 6 h). Der Aufruf endet dann sichtbar mit Fehler.
- KV erlaubt je Schlüssel etwa ein Schreiben pro Sekunde. Zwei Sicherungen kurz nacheinander können die zweite
  kosten; schlimmstenfalls kommt eine Terminmeldung doppelt.
- S1: „Push aus“ zwischen erneutem Lesen und Schreiben (oder KV-Cache) legt `runtime` noch an; der nächste Lauf löscht es.
- K6: `keepalive` hält eine laufende Anfrage am Leben. Vor dem `PUT` läuft weiter das `GET`; schließt iOS die App
  dazwischen, kommt der Stand erst beim nächsten Öffnen an.
