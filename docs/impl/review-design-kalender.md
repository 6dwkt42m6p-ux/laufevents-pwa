# Review: Design, Icon, persönlicher Kalender (feat/design-kalender, 4b630f3)

Urteil: ⚠️ Nachbessern (nichts Blockierendes).

Test-Gate am 01.01.2027 selbst ausgeführt: `npm run lint` grün, `npm test` 25 Dateien / 359 Tests grün, `npm run build` grün.

## Blockierend
Keine Funde.

## Sollte
1. `worker/src/index.ts:81-83`: Die 503-Sperre greift nur, wenn `loadFile` `null` liefert. Eine gültige Hülle ohne
   Inhalt (`races: []`, `editions: []`, auch wenn `parseEvents` alle Einträge verwirft, z. B. alter Worker nach
   Schemaänderung) ergibt 200 mit leerem Kalender. Nachgestellt: `userCalendar` darauf liefert nur den VCALENDAR-Kopf.
   Das verletzt „nie ein leerer Kalender“ (`CLAUDE.md:41`). Abhilfe: ohne Läufe oder Ausgaben ebenfalls 503, mit Test.
2. `src/App.tsx:44-45` und `79-80`, `src/lib/calendar.ts:39`: Push und Kalender teilen sich die Kette `serial`. Bei
   eingeschaltetem Push geht `PUT /calendar` erst nach `GET /state` und `PUT /state` raus (bei Funkloch je bis 15 s).
   Beim Verlassen der App ist die Anfrage dann oft noch nicht abgeschickt, `keepalive` hilft ihr nicht. Wer markiert und
   sofort in den Kalender wechselt, sieht den alten Stand bis zum nächsten Öffnen. Abhilfe: eigene Kette für den Kalender.

## Kann
3. `src/lib/calendar.ts:39`, `worker/src/index.ts:116-125`: Es gibt einen Kalenderplatz. Jedes Gerät mit gespeichertem
   Pfad überschreibt ihn beim Öffnen mit seinen Sternen und legt ihn auch nach „Ausschalten“ auf einem anderen Gerät
   neu an. `worker/README.md` nennt das Überschreiben nur für Push.
4. `src/lib/calendar.ts:19-20`: Nach Wechsel des Kopplungscodes wird der neue Pfad still gespeichert. Das Abo im
   iPhone zeigt weiter auf die alte Adresse (404), die App sagt nichts. Abhilfe: bei geändertem Pfad Hinweis „neu abonnieren“.
5. `src/lib/calendar.ts:18` und `26`: Eine unlesbare Antwort (`res.json()` wirft) meldet den Standardtext „Die
   Erinnerungen ließen sich auf diesem Gerät nicht abgleichen.“, passend wäre ein Kalendertext.
6. `shared/calendar.ts:66`, `shared/ical.ts:38`: Ohne Markierungen entsteht ein VCALENDAR ohne Komponente. RFC 5545
   (3.6) verlangt mindestens eine. Fachlich gewollt, die Toleranz von Apple ist am Gerät zu prüfen.
7. `public/icons/icon.svg:8`: Die Flächenfüllung endet bei x=366 mit harter senkrechter Kante, im 512er-PNG sichtbar.
   Maskable-Sicherheitszone für Fahne und Punkt ist eingehalten.

## Spekulation (nicht belegt)
- CPU-Limit: `/termin/...` ist öffentlich und lädt und parst je Aufruf `events.json` (68 KB), ohne Cache. Lokal in Node
  (kalt) rund 13 ms Parsen plus 4 ms Kalender; `shared/time.ts:6` nennt 10 ms Worker-Budget. Im Worker nicht gemessen.
  Nach dem Deploy beide Pfade aufrufen und die CPU-Zeit ansehen. Ein Fehler 1102 löscht keine Termine.
- KV ist verzögert konsistent: Direkt nach dem Einschalten könnte die Abo-Adresse kurz 404 liefern.

## Ohne Befund geprüft
- Auth: Schreibpfade nur mit Kopplungscode; `PUT /calendar` prüft den Body wie `/state` (20 KB, `toUser`).
  Token: HMAC-SHA-256, 160 Bit, Vergleich über Hashwerte; der Code hat 128 Bit Zufall (`gen-keys.mjs:18`).
  Leerer `PAIRING_CODE` liefert 404 bzw. 401. Öffentliche Pfade nur GET, enge Muster, alle heutigen IDs passen.
- `/state`: `readJson` und `toUser` verhalten sich wie vorher (413/400/204).
- Alarm-Offsets entsprechen der Spec-Tabelle (`-PT15H`, `-P2DT15H`, `-P6DT15H`, `PT7H`, `PT9H`). Statuslogik,
  „ausgebucht“, „geschätzt nur Anmeldestart“ und 30-Tage-Grenze ebenso. Escape und Faltung korrekt.
- `disableCalendar` und Abgleich laufen nacheinander; ein spätes PUT nach dem DELETE entsteht auf demselben Gerät nicht.
- CSS: `--accent-text` ist restlos entfernt, alle benutzten Variablen sind definiert. Textkontraste der geprüften Paare
  liegen hell und dunkel bei mindestens 4,8:1.

## Umsetzung 01.01.2027
Behoben: leere Datei → 503, eigene Warteschlange für den Kalender, Fehlertext, Kalender ohne Termine. Mehrere Geräte: Grenze in `CLAUDE.md`, neuer Code: `worker/README.md`. Bewusst so: Kante im Icon.
