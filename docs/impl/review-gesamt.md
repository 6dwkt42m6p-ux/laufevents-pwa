## Gesamt-Review feat/v1 vor Veröffentlichung (Stand 58a89e3, 22.12.2026)

**Urteil: ⚠️ Nachbessern.** B1 vor der Veröffentlichung beheben. Gate selbst ausgeführt: 281 Tests, Lint, tsc und Build grün.
"Belegt" heißt: per Probetest oder Live-Abruf nachgestellt (Scratchpad, Repo unverändert).

### Blockierend

**B1. Ein gescheiterter Abruf ersetzt einen verschobenen offiziellen Termin durch den alten Katalogwert** (belegt)
`collector/merge.ts:45-52`, `collector/main.ts:31-33`, `collector/catalog.ts:7`.
Valencia verlegt die Auslosung auf 19.01., die Regel liest das (events.json: 19.01., Konflikt). Am nächsten Tag ist die Seite
nicht erreichbar oder die Regel trifft nicht: `next` enthält nur den Katalog (12.01., ebenfalls `official`), der letzte gute
Wert wird nicht berücksichtigt. Ergebnis: 12.01., ohne Konflikt. Gilt für opens/closes/draw/paymentDue aller Läufe mit Regel.
Folgen: falsche Frist in App und Kalender, Push "Termin geändert" mit dem alten Datum, beim nächsten Erfolg wieder zurück.
Widerspricht Spec ("trifft eine Regel nicht mehr, bleibt der letzte gute Wert").
Vorschlag: bei gleicher Stufe bleibt `prev`, wenn sein `checkedAt` neuer ist als das aller Kandidaten. Test mit drei Läufen
(Katalog, Regel mit neuem Wert, Ausfall). Handkorrekturen im Katalog brauchen dann ein neueres `checkedAt` je Eintrag.

### Sollte

**S1. Manche Favoriten bekommen nie eine Öffnungserinnerung für 2028** (belegt für Frankfurt)
`collector/merge.ts:113-121`. Frankfurt 2027 hat nur `opens` (23.10.2026) und gilt bis zum Lauftag 31.10.2027 als "offen",
erst danach entsteht die Schätzung: `opens` 22.10.2027, also schon vorbei, Status "unbekannt", 0 Reminder. Katalog und Regeln
sind auf 2027 festgelegt, eine Übersicht liefert für Frankfurt kein Fenster. Wien Halbmarathon hat nur `closes`, seine
Schätzung erzeugt keinerlei Reminder (aus dem Code). München hat gar keine Ausgabe.
Vorschlag: auch aus "offen" ohne `closes` schätzen, sobald das Folgefenster in Sichtweite ist; in der App kennzeichnen,
für welche Läufe es keine Erinnerung geben kann.

**S2. Fällt eine Übersicht aus, gewinnt die andere Drittquelle kommentarlos** (belegt)
`collector/merge.ts:50-52`. Tag 1 laufmix: NYC öffnet 03.02. Tag 2 laufmix aus, rundida meldet 24.02.: Ergebnis 24.02., ohne
Konflikt. Das kann den Anmeldestart nach hinten verschieben. Spec: bei Widerspruch zweier Drittquellen bleibt der letzte
gute Wert. Heute stimmen beide bei NYC überein.
Vorschlag: stammt `prev` aus einer ausgefallenen Quelle gleicher Stufe (URL in `failed`), `prev` behalten und `conflict` setzen.

### Kleinigkeiten
- K1 London: laufmix nennt 2027 zwei Lauftage (24. und 25.04.), angezeigt wird nur "24.04. offiziell" (`catalog.ts:222`);
  die Toleranz von 1 Tag unterdrückt den Hinweis. Offizielle Seite dazu nicht geprüft.
- K2 `src/lib/storage.ts:68-73`: `{"version":1,"user":{}}` löscht Favoriten, Status, Ausgeblendete und meldet Erfolg, ohne
  Rückfrage (aus dem Code). "Kopieren" hat kein Gegenstück zum Einfügen.
- K3 `.github/workflows/collect.yml:9`: `contents: write` gilt auch für `npm ci` und den Sammler; Rechte je Job setzen.
  Einzelne Quellenausfälle und "Regel ohne Treffer" lassen den Lauf grün, niemand wird benachrichtigt.
- K4 `collector/main.ts:36`: nach Umstellung einer Seite auf 2028 meldet die App "Nicht erreichbar: official-…", obwohl sie
  erreichbar ist, und die 2027er-Werte bleiben dauerhaft auf "prüfen".
- K5 Ein aus dem Katalog entfernter falscher Wert lebt über `previous` weiter (`merge.ts:39`); Korrektur nur von Hand in
  events.json (aus dem Code).

### Daten (Stichprobe, Live-Abruf 22.12.)
- Neuer Sammellauf gegen den Stand im Repo: keine Wertabweichung, alle 10 Quellen erreichbar.
- Text gegen Werte geprüft: Valencia M/HM, Berlin M/HM, Hamburg HM (inkl. Gebührenstufen), Prag, Wien M/HM, laufmix-Zeilen,
  rundida-Datenblock. Passt, bis auf K1.
- Nicht gegen die Quelle geprüft: Katalogwerte ohne Regel (u. a. Frankfurt, Köln, Hamburg M, Kopenhagen, London, Boston,
  Tokio, Sydney, Chicago, Paris, Cardiff).

### Gegenprüfung fdbe877 gegen review-task-8.md
- S2, S3, S4, K1, K2, K3, K5, K7: im Code behoben. S5: Tests ergänzt (Mutationen nicht wiederholt).
- S1: behoben, aber erst durch den nächsten Cron-Lauf sicher. Das erneute `readUser` (`cron.ts:144`) kann aus dem KV-Cache
  den alten Wert liefern (Vermutung); `dropRuntime` räumt dann 5 Minuten später auf.
- K4 offen (kein Cache bei nicht erreichbarer Datei). K6 nur teilweise: `keepalive` rettet laufende Anfragen, das `PUT` nach
  dem `GET` startet bei geschlossener App trotzdem nicht.

### Ohne Befund
- Fremde Inhalte: Parser übernehmen nur geprüfte Daten/Beträge, React escaped, Links nur `https`.
- localStorage: defekte Werte fallen einzeln weg, Schreibfehler werden angezeigt, Kopplungscode nie im Export.
- Offline: `events.json` NetworkFirst, Hinweis ab 48 h, ein gescheiterter Abruf ersetzt den Stand nicht. Am Gerät ungetestet;
  nach einem Service-Worker-Update lädt eine offene App nicht selbst neu.
- Workflows: Sammlerfehler bricht vor dem Commit ab, Deploy läuft Tests und Build. Echter Actions-Lauf ungeprüft.
