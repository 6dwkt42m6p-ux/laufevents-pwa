# Impl-Notiz: Korrekturen am Sammler und Task 9

Tests: `tests/collector/{merge,catalog,main}.test.ts` ergänzt (erst rot), 104 grün · `npm run lint && npm test && npm run build` grün ·
`npm run collect` am 22.12.2026: alle 10 Quellen ok, 47 Ausgaben, kein `conflict`, kein `needsReview`.

## Geändert
- soldOut flüchtig (`mergeSoldOut`; bei Ausfall der meldenden Quelle bleibt der letzte Stand), Toleranz draw 2 / raceDay 1 Tag,
  Gebührengrenze je Währung, Quellen in fester Reihenfolge, eslint ignoriert `.worktrees`.
- Schätzung nach „ausverkauft“ funktionierte schon; es fehlte nur `opens`. Jetzt durch Katalogtest gesichert.
- Task 9: `deploy.yml`, `collect.yml`, `CLAUDE.md`, `README.md`. Workflows nur als YAML geprüft, noch nie auf GitHub gelaufen.

## Ergänzte Fakten (alle official, selbst gelesen)
- Frankfurt M opens 2026-10-23: frankfurt-marathon.com/die-anmeldung-fuer-2027-ist-offen/
- Köln M/HM opens 2026-11-25 11:11: Veranstalter-News „Save the date“
- Hamburg M opens 2026-04-29 10:00: News „Staffelstartplätze … vergriffen“ („Heute um 10:00 Uhr haben wir die Anmeldung geöffnet“;
  der Artikel behandelt die Staffel, der Satz ist allgemein). mode first-come: News „Nur noch 1.000 Startplätze“
- Wien M opens 2026-04-19: vienna-marathon.com/?go=news&newsid=4487
- Amsterdam M/HM Lauftag 2027-10-31 (Sonntag): tcsamsterdammarathon.nl/en/race-week/program

## Abweichungen
- Wien HM ohne `opens`: die News sagt „ausschließlich auf der Marathondistanz“, die anderen Bewerbe folgen später.
  Die Drittangabe 19.04. wäre falsch. 2028 wird nur `closes` geschätzt.
- Frankfurt ohne `mode`: kein ausdrücklicher Satz gelesen.

## Offene Punkte
- München M/HM: kein Termin 2027 gefunden, keine Ausgabe.
- Die München-URLs im Katalog (muenchenmarathon.de) zeigen auf den alten Veranstalter (Stand 2023). marathonmuenchen.org
  ist die Seite der Ausgabe 2026; laut Wikipedia richtet 2027/2028 die Backstage Promotion GmbH aus. Vor Nutzung prüfen.
