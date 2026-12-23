# Design-Review und Streckeninfos (23.12.2026)

## Funde und Umsetzung
| Fund | Umsetzung |
|---|---|
| „Jetzt“ zeigte nur rund zwei Läufe, viel Leerraum | eine Karte für alle Listen (`RaceCard`), `CompactCard` entfällt |
| Lauftag im Fließtext, Listen kaum überfliegbar | Kalenderblatt links (`DateBlock`), „Alle Läufe“ nach Monaten gegliedert |
| Vier große Auswahlfelder verdrängten die Liste | Distanz als Umschalter, Land/Monat/Status zum Aufklappen |
| Status doppelt (Überschrift und Chip, Chip und Folgezeile) | Chip entfällt in „Jetzt“, Folgezeile nennt nur die nächste Ausgabe |
| Detailseite lang, „offiziell / Quelle“ in jeder Zeile | Verlässlichkeit und Quelle in einem Link |
| „Kein Status“ brach um | „Keiner“ mit Beschriftung „Mein Status“ |
| Kein eigener Charakter | Höhenprofil des Laufs als Silhouette am Kartenrand |

## Höhenprofile
- 24 aus Streckendateien, alle 250 m ein Punkt; Berliner Halbmarathon aus den Höhenangaben des Veranstalters.
- Median und Glättung entfernen Gebäude und Brücken aus dem Geländemodell. Gegenprobe Spanne berechnet/offiziell:
  Frankfurt 20/28 m, Wien 47/44 m, München 501–534/508–533 m.
- New York, Prag und Sydney nutzen die Höhen der Streckendatei, weil das Geländemodell dort Brücken auf Wasserhöhe legt oder Ufer verrauscht.
- Die Höhenachse umfasst mindestens 60 m, damit flache Kurse flach aussehen und Läufe vergleichbar bleiben.
