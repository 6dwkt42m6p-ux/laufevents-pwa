# Design wie Trainingscoach, neues Icon, persönlicher Kalender

Freigegeben am 01.01.2027.

## Ziel
Die App sieht aus wie die neue Ansicht der Trainingscoach-PWA, und markierte Läufe landen mit Hinweisen im Apple Kalender.

## Design
- Farben, Radien, Glasleiste und Pillenknöpfe aus `marathon-pwa/src/ui/shell/ui.css`. Hell/Dunkel folgt dem Gerät.
- Karten deckend und ohne Rahmen, Glas nur auf der Leiste. `prefers-reduced-transparency` schaltet das Glas ab.
- Icon: Höhenprofil mit Zielfahne auf Petrol. Quelle ist `public/icons/icon.svg`, die PNGs sind daraus gerendert.

## Persönlicher Kalender
- Worker: `PUT /calendar` (Kopplungscode) speichert Favoriten und Status unter dem KV-Schlüssel `calendar` und liefert den Pfad.
  `DELETE /calendar` löscht ihn. Unabhängig von Push.
- `GET /kalender/<Token>.ics` braucht keinen Kopf, weil Apple keinen mitschickt. Das Token ist HMAC-SHA-256 des Kopplungscodes:
  es verrät den Code nicht, und die Adresse bleibt nach einer Neuinstallation gleich.
- Ist `events.json` nicht erreichbar, antwortet der Worker mit 503, nie mit einem leeren Kalender.
- Inhalt je Status: ohne → Anmeldestart, Anmeldefrist, Lauftag; beworben → Auslosung, Zahlungsfrist, Lauftag;
  Platz → Zahlungsfrist, Lauftag; Absage → nichts. Ausgebucht ohne Status → nur Lauftag.
- Geschätzt erscheint nur der Anmeldestart („ca.“). Termine, die über 30 Tage zurückliegen, entfallen.

| Termin | Hinweise mit Uhrzeit | ohne Uhrzeit |
|---|---|---|
| Anmeldestart | 15 min, 1 Tag, 7 Tage vorher | am Tag 7:00, 1 und 7 Tage vorher 9:00 |
| Anmeldestart geschätzt | – | 7 Tage vorher 9:00 |
| Anmelde-, Zahlungsfrist | 1 und 3 Tage vorher | 1 und 3 Tage vorher 9:00 |
| Auslosung | 1 Stunde vorher | am Tag 9:00 |

## Einzeltermin
`GET /termin/<Ausgabe>/<Feld>.ics` ist öffentlich, weil es nur öffentliche Daten enthält. Der Link steht im Laufdetail bei
bestätigten, künftigen Terminen. Die Adresse liegt außerhalb der App, damit iOS sie nicht im App-Fenster öffnet.

## Kleine Punkte
- Checkliste der Anmeldehilfe wird je Ausgabe im Gerät gemerkt.
- Abstand zwischen Termin und Quelle im Laufdetail.
- Sammler läuft zusätzlich abends, weil GitHub geplante Läufe um Stunden verspätet startet.

## Am iPhone zu prüfen
Hinweise des Abos, Aktualisierung nach einer Änderung, Einzeltermin aus der installierten App. Push bleibt der zweite Weg.

## Nicht enthalten
Persönliche Ansicht „Jetzt“, weitere offizielle Quellen, geführte Einrichtung, direktes Schreiben in iCloud.
