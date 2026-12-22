# Impl-Notiz: Task 7 (React-Oberfläche)

Tests: `tests/src/{storage,format,data,app}.test.ts(x)` neu (vorher rot gesehen) · `npm run lint && npm test && npm run build` grün, 84 Tests.

## Aufbau
- `src/lib`: `storage` (localStorage, Export/Import), `format`, `data` (Laden/Prüfen, Gruppen, Konflikte, Route), `appdata` (Props).
- Status, Countdown-Ziel und Konflikte kommen aus `shared/status.ts`.
- Demo mit erfundenen Läufen: `npm run dev`, dann `/laufevents-pwa/?demo` (lädt `tests/fixtures/events.json`, nicht im Build).

## Für Task 8
- `components/PushSection.tsx` füllen; `loadPairing`/`savePairing` in `storage.ts`. Der Code ist nie im Export.
- `vite.config.ts`: beim Wechsel auf `injectManifest` die NetworkFirst-Regel und die `/data/`-Ausnahme mitnehmen.

## Festlegungen, wo Plan und Spec nichts sagen
- `needsReview` wird als Liste von Feldnamen gelesen (`opens`, `fees`, …); Treffer oder `conflict` zeigen „prüfen“.
- `country`: ISO-Kürzel werden als deutscher Name gezeigt, anderes unverändert.
- Angezeigte Ausgabe unter „Alle Läufe“: erste mit laufender Anmeldung (offen, bald, Auslosung), sonst die nächste.
- Profil-Eingabe liegt in `CopyField.tsx`, damit nur dort und beim Export das Profil gelesen wird.
- Checklisten-Haken werden nicht gespeichert. Statusleiste `default` statt `black-translucent` (heller Modus lesbar).

## Offen
- Sichtprüfung nur in Chrome (375 px, hell/dunkel), nicht in Safari/iOS und nicht als installierte App.
- Offline-Verhalten des Service Workers nicht im Browser geprüft.
- Favoriten haben keine eigene Liste („Meine Läufe“ zeigt laut Spec nur Status).
