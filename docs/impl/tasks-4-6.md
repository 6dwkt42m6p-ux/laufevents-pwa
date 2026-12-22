# Impl-Notiz: Korrekturen an shared/ und Tasks 4–6 (Katalog, Quellen, Sammler)

Tests: `tests/collector/{catalog,sources,merge,ics,main}.test.ts` neu, `tests/shared/*` ergänzt, 88 grün ·
`npm run lint && npm test && npm run build` grün · `npm run collect` am 22.12.2026 echt: alle 10 Quellen ok.

## Für App und Worker
- Je Lauf kann es 2027 (echt) und 2028 (geschätzt) geben. Geschätzte Fenster: `upcoming`, danach `unknown`.
- `shared/time.ts` hat neu `localIso(tag, stunde, minute, tz)`. Zahlungsfrist auch bei `accepted`.
- `public/data/`: `events.json`, `laufevents.ics`, `suggestions.json` (32 europäische Läufe).

## Abweichungen vom Plan
- `Found` hat zusätzlich `source` (Übersichtsseite), sonst hätte der Lauftag keinen ehrlichen Quellenlink.
- Rundida: statt `<time datetime>` der eingebettete JSON-Block `#entry-data` (auch vergangene Fenster).
- Neue Hilfsdateien `collector/sources/{match,dates}.ts`.
- Auslosung genau um 9:00 zählt wie „vor 9:00“ (am Tag selbst käme sie zu spät).
- Offizielle Regeln liefern Teil-Ausgaben ins `catalog`-Argument; eine Regel ohne Treffer setzt `needsReview`.
- Geschätzte Werte aus der vorherigen Datei werden nie fortgeschrieben, sondern neu berechnet (auch „ca.“ bei Ausfall).

## Ohne offizielle Daten
- München M/HM: keine Ausgabe; die offizielle Seite nennt nur 2025.
- New York: nyrr.org leitet in einen Warteraum um (nicht umgangen), alles aus Drittquellen.
- Lissabon HM und Kapstadt: keine eindeutigen Termine auf der offiziellen Seite, Drittquellen.

## Im Katalog weggelassen (nicht gefunden), teils von laufmix als Drittquelle ergänzt
- Preise: Berliner HM, Kopenhagen M, Prag, Paris, Cardiff, Boston, Tokio; Valencia M/HM nur als Bild (Abruf 403).
- Termine: Hamburg M Anmeldefenster; Frankfurt und Köln Anmeldefenster; Amsterdam Lauftag je Distanz (nur
  Wochenende 30./31.10.; HM daher ohne Lauftag); Cardiff und London Anmeldebeginn/-ende teils; Paris Fenster.
- Valencia: Die Seite nennt die Fristen ohne Jahr; 2026/2027 folgt aus der Überschrift „2027 Registration“.

## Offene Punkte
- `conflict` bei `draw` in Valencia M/HM: laufmix nennt unter „Ergebnis“ den Tag der E-Mail, nicht die Ziehung.
- `conflict` bei London `raceDay`: zwei Lauftage (24./25.04.), Katalog nimmt den ersten.
- Plausibilität „Gebühr 10–1000“ gilt ohne Währung: SEK-, JPY- oder ZAR-Preise würden verworfen.
- Regeln nur für Seiten mit Jahr im Text; Chicago, Sydney, Tokio, Boston sind von Hand gepflegt.
- Regeljahr ist fest 2027: für 2028 Katalog und Regeln nachziehen.
- `eslint .` prüft auch `.worktrees/`; bei Bedarf in `eslint.config.js` ignorieren.
