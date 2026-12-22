# Umsetzung der Funde aus review-gesamt.md (22.12.2026)

| Fund | Status | Umsetzung |
|---|---|---|
| B1 | behoben | `mergeFact`: bei gleicher Stufe bleibt der später geprüfte gespeicherte Wert, Abweichung als `conflict`. Katalog: Prüfdatum je `other`-Eintrag |
| S1 | behoben | Folgeausgabe auch bei laufendem Fenster ohne `closes` ab 120 Tagen vor dem geschätzten Start; Hinweis im Detail ohne `opens` |
| S2 | behoben | Drittquellen: Wert einer ausgefallenen Quelle bleibt mit `conflict` |
| K1 | behoben | Offizielle Seite (einmal abgerufen) nennt 24. und 25.04.2027: `raceDayNote` in Detail und Karten |
| K2 | behoben | Sicherung braucht `favorites` und `status`; Rückfrage vor dem Ersetzen |
| K3 | behoben, Actions-Lauf ungeprüft | Rechte je Job; `::warning::` je ausgefallener Quelle oder Regel ohne Treffer |
| K4 | behoben | `sources[].reachable`; eigene Zeile „Seite erreichbar, Angaben nicht erkannt“ |
| K5 | dokumentiert | Bekannte Grenze in CLAUDE.md |

## Abweichungen und Grenzen
- B1 gilt auch innerhalb der Toleranzen (z. B. Auslosung 1 Tag verschoben), dann ohne `conflict`.
- S2 nur für Drittquellen: bei offiziellen Werten entscheidet das Prüfdatum, sonst würde eine Handkorrektur blockiert.
- Eine treffende Regel ist immer neuer als der Katalog und gewinnt gegen eine Handkorrektur; dann die Regel korrigieren.
- Die Handkorrektur muss nach dem letzten Sammellauf datiert sein (reines Datum zählt als Tagesbeginn).
- S1: In „Jetzt“ erscheint die geschätzte Folgeausgabe nicht unter „Öffnet bald“, solange die Vorausgabe offen ist.
- K4: „dauerhaft auf prüfen“ nach Umstellung auf 2028 bleibt; das löst die jährliche Pflege.

## Daten
Sammellauf: alle Quellen erreichbar. `events.json` ohne `checkedAt`/`generatedAt` verglichen: einzige Änderung ist
`raceDayNote` bei London. `.ics` und `suggestions.json`: nur Zeitstempel.
