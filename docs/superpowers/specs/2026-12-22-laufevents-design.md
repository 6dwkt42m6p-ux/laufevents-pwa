# Laufevents — Design

Stand 22.12.2026, Entwurf vom User freigegeben. iPhone-Web-App mit Anmeldefristen, Gebühren, Remindern und
Anmeldehilfe für rund 25 Halbmarathons und Marathons (Europa plus Majors).

## Ziele
1. Auf einen Blick sehen, welche Anmeldung offen ist, bald öffnet oder ausgelost wird.
2. Für Favoriten rechtzeitig per Push erinnert werden, auch bei ausgeschaltetem Mac.
3. Daten täglich automatisch aktualisieren, mit sichtbarer Herkunft und Verlässlichkeit.

Nicht in Version 1: automatisches Absenden oder Bezahlen, KI-Auslesung, Strava- oder Trainingsplan-Anbindung,
mehrere Nutzer, Läufe außerhalb des Katalogs (nur Vorschläge).

## Architektur
Ein Repo, TypeScript. Öffentlich, weil GitHub Pages wie bei `hub-pwa` genutzt wird: **keine persönlichen Daten im Repo.**

| Teil | Ort | Aufgabe |
|---|---|---|
| Gemeinsame Logik | `shared/` | Typen, Status, Schätzung, Reminder-Zeiten, Konflikte. Reine Funktionen, `now` ist immer Parameter |
| Sammler | `collector/` | Quellen lesen, zusammenführen, prüfen, `public/data/events.json` und `laufevents.ics` schreiben |
| App | `src/` | React-Oberfläche, offline mit letztem Stand |
| Push-Worker | `worker/` | Eigener Cloudflare Worker `laufevents-push`, Cron alle 5 Minuten, KV-Speicher |

Datenfluss: Action → Sammler → Commit und Pages-Deployment im selben Workflow → App und Worker lesen `events.json`.
Ein Commit mit `GITHUB_TOKEN` löst keinen anderen Push-Workflow aus, daher muss der Sammel-Workflow selbst deployen.

## Datenmodell
- **Race** (Laufserie): `id` (`berlin-marathon`), Name, Stadt, Land, Zeitzone, Distanz (`HM`/`M`), Serie, offizielle URL,
  alternative Wege, Checkliste. Marathon und HM desselben Events sind zwei Races.
- **Edition** (Ausgabe): `raceId`, Jahr, Lauftag, Verfahren (`lottery`, `first-come`, `qualification`), `opens`, `closes`,
  `draw`, `paymentDue`, Gebührenstufen, `soldOut`.
- Jeder Wert ist ein **Fact**: `value`, `source` (URL), `level` (`official`, `third-party`, `estimated`), `checkedAt`, `conflict`.
- Zeitpunkte sind entweder reine Daten (`2027-02-03`) oder exakte Zeiten mit Zeitzone des Laufs. Eine fehlende Uhrzeit wird
  nie erfunden, sondern als „Uhrzeit unbekannt“ angezeigt. Exakte Zeiten werden mit dem Offset des Laufs gespeichert
  (`2026-12-15T11:00:00+01:00`), nie mit `Z`: die ersten 10 Zeichen sind das Ortsdatum.
- Favoriten und Reminder hängen an der Race, damit sie für die nächste Ausgabe weitergelten. Der Bewerbungsstatus hängt an der Edition.

## Sammler
1. **Katalog** (`collector/catalog/`): geprüfte Stammdaten und offizielle Fakten, von Hand gepflegt.
2. **Offizielle Seiten:** deklarative Regeln je Lauf (URL, Feld, Regex, Format). Trifft eine Regel nicht mehr, bleibt der
   letzte gute Wert und der Lauf wird „prüfen“. Kein Lauf braucht zwingend eine Regel.
3. **Übersichten:** Parser für laufmix (`lm-lotto__zeile`) und Rundida (`<time datetime>`). Beide erlauben den Abruf per
   robots.txt. Übernommen werden nur einzelne Fakten für Katalogläufe, mit Quellenlink.
4. **Zusammenführung:** offiziell > Drittquelle > Schätzung. Widersprechen sich Quellen, gewinnt die höhere Stufe und
   `conflict` wird gesetzt. Widersprechen sich zwei Drittquellen, bleibt der letzte gute Wert.
   Bei gleicher Stufe bleibt auch ein später geprüfter gespeicherter Wert (Ausfall); Handkorrekturen brauchen ein neueres `checkedAt`.
5. **Plausibilität:** `opens ≤ closes ≤ draw`, `closes` nicht nach dem Lauftag, Gebühr 10–1000. Verstöße werden nicht übernommen.
6. **Schätzung:** Ohne Termin für die nächste Ausgabe gilt das letzte Fenster plus 364 Tage (gleicher Wochentag), Anzeige „ca.“.
   Ein geschätztes Fenster gilt nie als offen oder in Auslosung: vor dem Öffnungstermin „öffnet bald“, danach „unbekannt“.
   Läuft ein Fenster ohne bekanntes Ende, entsteht die Folgeausgabe ab 120 Tagen vor ihrem geschätzten Start.
7. **Vorschläge:** unbekannte europäische Läufe der Übersichten landen in `suggestions.json`; Aufnahme nur nach Zustimmung.

Höchstens ein Abruf je Seite und Tag, generischer User-Agent ohne Kontaktdaten, 25 s Timeout. Fällt eine Quelle aus, laufen
die anderen weiter; der Quellenstatus steht in `events.json`. Fallen alle aus, wird nichts überschrieben und die Action schlägt fehl.

## App
- **Jetzt:** Gruppen offen, öffnet bald (60 Tage), wird ausgelost; mit Countdown, Gebühr und Verlässlichkeit.
- **Alle Läufe:** Filter Distanz, Land, Monat, Status; Stern für Favoriten; Ausblenden.
- **Meine Läufe:** Editionen mit Status `beworben`, `Platz`, `Absage`. Warnung bei zwei Läufen am gleichen Tag oder mit
  weniger als 28 Tagen Abstand, auch schon beim Ansehen eines neuen Laufs.
- **Laufdetail:** Termine, Gebührenstufen, Quellen, alternative Wege, Anmeldehilfe.
- **Einstellungen:** Kopplungscode, Push an/aus, Test-Push, Kalender-Abo, eigene Anmeldedaten, Export/Import.
- Sprache Deutsch, hell und dunkel, bedienbar ab 375 px Breite. Daten älter als 48 h zeigen einen Hinweis.

**Anmeldehilfe:** Direktlink, Checkliste und Kopierfelder. Persönliche Daten liegen nur in `localStorage`, gehen nie an Worker
oder Repo und sind im Export nur nach ausdrücklicher Auswahl enthalten.

## Reminder und Push
| Anlass | Zeitpunkt |
|---|---|
| Öffnung | 7 Tage, 1 Tag, 15 Minuten vorher |
| Fristende, nächste Preisstufe | 3 Tage, 1 Tag vorher |
| Neuer oder geänderter Termin | sofort |
| Nach „beworben“: Auslosung | am Tag der Auslosung; liegt sie bis 9:00 Uhr deutscher Zeit, am Vortag („Auslosung morgen früh“) |
| Nach „beworben“ oder „Platz“: Zahlungsfrist | 3 Tage, 1 Tag vorher |

- Bei Datum ohne Uhrzeit kommt der Reminder um 9:00 Uhr Europe/Berlin; statt der 15-Minuten-Meldung kommt einer um 7:00 Uhr am Öffnungstag.
- Geschätzte Termine erzeugen nur den 7-Tage-Reminder mit dem Wort „voraussichtlich“.
- Nach `beworben`, `Platz` oder `Absage` entfallen Öffnungs-, Frist- und Preisreminder dieser Ausgabe.
- Jeder Reminder hat einen festen Schlüssel und wird nur einmal gesendet. Verspätete werden bis 6 Stunden nachgeholt,
  nie nach dem Ereignis selbst. Schlägt der Versand fehl, folgt beim nächsten Lauf ein neuer Versuch.
- Antwortet der Push-Dienst mit 404 oder 410, wird die Adresse gelöscht und die App fordert zur neuen Kopplung auf.
- **Wächter:** Sind die Daten älter als 48 Stunden, kommt höchstens einmal täglich eine Warnung.

**Zugriff:** Zufälliger Kopplungscode (128 Bit) als Worker-Secret, in der installierten App eingefügt, Übertragung als
Bearer-Token, Vergleich in konstanter Zeit, CORS nur für die Pages-Origin. Gespeichert werden Push-Adresse, Favoriten,
Editionsstatus und Versandschlüssel. „Push aus“ löscht alles.

**Kalender:** `laufevents.ics` enthält alle Katalogtermine mit stabilen UIDs und funktioniert ohne Worker. iOS kann Alarme in
Abos unterdrücken; der Kalender ist Absicherung, nicht Hauptweg.

## Tests
- Parser gegen gespeicherte, gekürzte Seitenkopien; kein Netzzugriff in Tests.
- Zusammenführung, Plausibilität, Schätzung, Konflikte und Reminder test-first, inklusive Sommerzeitwechsel und Übersee-Zeitzonen.
- Worker: Zugriff, einmaliger Versand, Nachholen, 410, Wächter.
- Gate: `npm run lint && npm test && npm run build`. Abnahme: Sammellauf mit echten Quellen, Sichtprüfung bei 375 px, Test-Push aufs iPhone.

## Betrieb
Workspace-Pflichten: `CLAUDE.md`, Zeile in der Tool-Übersicht, `hub/projects.json`, `check.py`. Vom User nötig: `wrangler login`,
App auf den Home-Bildschirm legen, Kopplungscode einfügen, eigene Läufe markieren.
