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
