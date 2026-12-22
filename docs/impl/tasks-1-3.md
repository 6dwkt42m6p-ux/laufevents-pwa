# Impl-Notiz: Tasks 1–3 (Gerüst, Status, Reminder)

Tests: `tests/shared/{time,status,reminders}.test.ts` neu, 36 grün · `npm run lint && npm test && npm run build` grün.

## Für die Folge-Tasks
- `tsc -b` hat vier Projekte: `shared` (ohne DOM/Node/Worker-Typen), `app`, `node` (Vite-Config, `collector`), `worker`.
  `tests/` wird nicht typgeprüft.
- Vitest läuft wie in hub-pwa mit `jsdom`. Sammler- und Worker-Tests bei Bedarf mit `// @vitest-environment node`.
- Das Manifest hat noch keine Icons (Task 7), `events.json` noch kein Runtime-Caching (Task 7).
- `npm run collect` zeigt auf `collector/main.ts` (Task 6).

## Festlegungen, wo der Plan nichts sagt
- `phase`: ab Lauftag `closed`, auch wenn ausverkauft. Ohne `closes` nach `opens` `open` bei jedem Verfahren,
  außer `draw` ist vorbei (`closed`).
- `nextMoment`: frühester künftiger Termin aus allen `WhenField`; ausverkauft nur `draw`/`paymentDue`.
- `estimateNext`: übernimmt zusätzlich `mode` (als `estimated`), sonst ginge die Lotterie-Phase verloren.
  `paymentDue` wird nicht geschätzt. Bei Zeitangaben zählt das Datum der ersten 10 Zeichen (Offset-Schreibweise).
- `reminders`: ohne `now` gibt es keine „aktuelle“ Preisstufe, daher jede Stufe mit `until` (Schlüsselfeld `fees`).
  Reminder, deren Ereignis vor der Sendezeit liegt, werden nicht erzeugt. Liste nach `at` sortiert.

## Offene Punkte zum Plan (nicht geändert)
- Zahlungsfrist-Reminder nur bei `applied`: Wer „Platz“ markiert, bevor bezahlt ist, bekommt keine Erinnerung.
  Vorschlag: `paymentDue` auch bei `accepted`.
- Auslosung mit Uhrzeit vor 9:00 Berlin (Sydney, Tokio): kein Reminder am Tag, da nie nach dem Ereignis.
  Vorschlag: in dem Fall am Vortag senden.
- Sammler (Task 6): Zeitpunkte mit Offset des Laufs schreiben, nicht mit `Z`, sonst kann die Schätzung um einen Tag abweichen.
