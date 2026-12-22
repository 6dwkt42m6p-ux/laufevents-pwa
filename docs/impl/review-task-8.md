## Review Task 8 (Push-Worker und Kopplung), Commits 4528a70 und 0fbf406

**Urteil: ⚠️ Nachbessern.** Nichts Blockierendes, das Gate ist grün und der Zugriff ist dicht. S1 bis S5 sollten vor dem ersten echten Einsatz behoben werden.

Gate auf sauberem Export von 0fbf406: `npm run lint`, `npm test` (180 Tests), `npm run build`, `wrangler deploy --dry-run` grün.
"Belegt" heißt: mit Probetest oder Mutation nachgestellt (Scratchpad, Repo unverändert).

### Acceptance Criteria (Plan Task 8)
- ✅ Vertrag (Routen, Status, Secrets, Vars)
- ⚠️ Step 2: Tests vorhanden, der Fall "ohne Secret" beweist aber nichts (S5)
- ✅ Step 3: Web-Push-Bibliothek, Cron, Schreiben nur bei Änderung, Hash-Vergleich, keine Logs. ⚠️ "`user` schreibt nur HTTP" verletzt (S3)
- ⚠️ Step 4: injectManifest, Berechtigung nur nach Tipp, SW ok; "Fehler sichtbar machen" liefert falsche Aussagen (S2)
- ✅ Step 5: Gate und Dry-Run

### Blockierend
Keine.

### Sollte

**S1. Ein laufender Cron legt nach "Push aus" die Daten wieder an** (belegt)
`worker/src/cron.ts:104-151` gegen `worker/src/index.ts:59-63`. Cron liest `user` und `runtime`, wartet bis 25 s auf `events.json` und den Versand, der Nutzer tippt "Push ausschalten", Cron schreibt danach `runtime`. Im KV bleiben Favoriten-IDs, Edition-Termine und Versandschlüssel liegen, dauerhaft, weil spätere Läufe ohne `user` sofort enden (`cron.ts:102`). Die Spec sagt "Push aus löscht alles". Tritt nur ein, wenn der Lauf etwas zu schreiben hat.
Vorschlag: vor dem `put` `user` erneut lesen (verkleinert das Fenster), und im Zweig ohne `user` ein vorhandenes `runtime` löschen.

**S2. Fehlermeldung verspricht eine Wiederholung, die nicht stattfindet** (belegt)
`src/lib/push.ts:3`, `:25`, `:66-79`, `:100`. Erstes "Push einschalten" ohne Netz: Meldung "Beim nächsten Öffnen wird es erneut versucht", Zustand bleibt `off`, der nächste Abgleich macht keinen einzigen Aufruf. Der Nutzer glaubt, Erinnerungen kämen noch. Derselbe Text erscheint bei jedem anderen Fehler im `catch`, etwa wenn `pushManager.subscribe` mit `InvalidAccessError` scheitert (falscher VAPID-Schlüssel im Build) oder wenn der Kopplungscode ein unsichtbares Zeichen wie U+200B enthält (`PushSection.tsx:28` entfernt es nicht, `fetch` wirft beim Header).
Vorschlag: in `enablePush` eigener Text ("Bitte noch einmal tippen"), lokale Fehler von Netzfehlern trennen, Code beim Speichern auf `[A-Za-z0-9_-]` prüfen.

**S3. Der 410-Zweig im Cron kann eine gerade erneuerte Kopplung löschen** (aus dem Code und der KV-Semantik, nicht gegen echtes KV geprüft)
`worker/src/cron.ts:145-148`. Der zweite `readUser` soll eine Neukopplung erkennen. Echtes KV bedient denselben Schlüssel am selben Standort aber bis etwa 60 s aus dem Cache, und der Cron hat ihn Sekunden vorher gelesen. Ablauf: "Push erneut einschalten" hebt das alte Abo auf, Cron versendet noch an die alte Adresse, bekommt 410, das neue `PUT` kommt an einem anderen Standort an, der zweite Read liefert weiter die alte Adresse, `delete('user')` entfernt die neue. Folge: keine Erinnerungen, bis die App wieder geöffnet wird. Der Test `tests/worker/cron.test.ts:108-114` nutzt eine sofort konsistente Map und kann das nicht zeigen.
Vorschlag: Cron löscht `user` nicht, sondern merkt `runtime.goneEndpoint`; Cron und `GET /state` behandeln genau diese Adresse als nicht gekoppelt. Damit gilt auch wieder "`user` schreibt nur HTTP".

**S4. Wächter bleibt stumm, wenn nie ein Datenstand gesehen wurde** (belegt)
`worker/src/cron.ts:134-136`. `age` ist `NaN`, `NaN > STALE_MS` ist falsch. Szenario: falsche `EVENTS_URL` oder Pages beim ersten Lauf nicht erreichbar (auch nach "Push aus" und neuer Kopplung, weil `runtime` gelöscht ist): zwei Monate 404, 0 Warnungen und natürlich auch 0 Reminder. `tests/worker/cron.test.ts:195-199` schreibt dieses Verhalten fest. Gleiches gilt für ein nicht parsbares `generatedAt`.
Vorschlag: beim ersten Lauf ohne Datei einen Startzeitpunkt merken (`runtime.seen.generatedAt = now`) und ab dort 48 h zählen.

**S5. Wichtige Zusagen sind durch keinen Test gedeckt** (belegt durch Mutation, alle Worker- und App-Tests bleiben grün)
- `worker/src/index.ts:28`: `Boolean(code) &&` entfernt. `tests/worker/http.test.ts`, "lehnt ohne gesetztes Secret alles ab", sendet `Bearer ` mit leerem Code; `Headers` schneidet das Leerzeichen ab, der Vergleich scheitert ohnehin. Der reale Fall (`PAIRING_CODE = undefined`, Header `Bearer undefined`) fehlt. Ohne den Guard wäre der Worker dann offen. Der Code selbst ist heute korrekt.
- `src/push-sw.ts:21`: `showNotification` entfernt. Die Listener des Service Workers sind ungetestet, nur `toNotification` ist es.
- `src/lib/push.ts:25`: Serialisierung entfernt. "Nie ein PUT nach einem DELETE" prüft nichts.

### Kleinigkeiten
- K1 `worker/src/cron.ts:75` und `shared/reminders.ts:33` vergleichen Termine als Text. Wechselt nur die Schreibweise (`10:00+02:00` zu `08:00Z`), kommt "Termin geändert" mit identischem Text, und bereits gesendete Reminder gehen ein zweites Mal raus (belegt). Ob der Sammler die Schreibweise wechselt, habe ich nicht geprüft. Vergleich und Schlüssel auf den Zeitpunkt normalisieren.
- K2 `worker/src/cron.ts:125-151`: `runtime` wird erst am Ende geschrieben. Scheitert das `put` (KV-Limit, KV-Fehler) oder bricht der Lauf nach dem Versand ab, geht derselbe Reminder alle 5 Minuten erneut raus, bis zu 6 h lang (3 Läufe, 3 Sendungen belegt). Beim heutigen Schreibvolumen unwahrscheinlich.
- K3 `src/components/PushSection.tsx:78`: liefert "Test-Push senden" 410, sagt die Meldung "Bitte Push erneut einschalten", der Knopf dazu erscheint aber erst nach dem nächsten Abgleich, weil er nur an `syncError` hängt.
- K4 `worker/src/cron.ts:123`: bei nicht erreichbarer Datei gibt es keine Reminder, auch keine aus einem früheren Stand. Ein Ausfall um den 15-Minuten-Termin verschluckt ihn. Plan und Spec verlangen keinen Cache.
- K5 `worker/src/cron.ts:56-60`: eine neue Ausgabe eines bestehenden Favoriten erzeugt bis zu vier Meldungen "Neuer Termin" auf einmal. Deckt sich mit der Spec, ggf. je Ausgabe bündeln.
- K6 `src/App.tsx:71-75`: Status auf "beworben" setzen und die App sofort schließen kann den Abgleich abschneiden (GET und PUT nacheinander, kein `keepalive`). Bis zum nächsten Öffnen kommen dann Fristerinnerungen.
- K7 `worker/src/index.ts:93`: wirft `route` (z. B. KV-Fehler), fehlen die CORS-Header, die App meldet "nicht erreichbar" statt des Fehlers.

### Vermutungen (nicht belegt)
- CPU-Grenze im kostenlosen Tarif (10 ms je Aufruf): `shared/time.ts:6-10` baut je Aufruf ein neues `Intl.DateTimeFormat`, `reminders()` rechnet alle Ausgaben aller Favoriten. Vor dem Abnahmetest mit echtem Katalog und vielen Favoriten in `wrangler tail` die CPU-Zeit ansehen. Ein Abbruch nach dem Versand führt zu K2.
- `src/lib/notify.ts:32-34`: wirft `focus()`, entfallen `postMessage` und ein Ersatz per `openWindow`. Verhalten von `notificationclick` in installierten iOS-Apps ist laut Impl-Notiz ungeprüft, offen und geschlossen am iPhone testen.
- `worker/src/store.ts:65`: liest `writeUser` einen veralteten Cache-Wert, kann ein Zurücknehmen innerhalb von 60 s als "unverändert" verworfen werden.
- Zweites Gerät mit demselben Code: es gibt nur einen Platz, beide überschreiben sich still (`src/lib/push.ts:109-113`). Laut Entwurf wohl gewollt, nirgends erwähnt.

### Ohne Befund geprüft
- Bearer-Vergleich über SHA-256 ohne Abbruch, `PAIRING_CODE` leer oder fehlend wird abgelehnt.
- CORS nur für `ALLOWED_ORIGIN`; 20-KB-Grenze greift auch ohne `Content-Length`; Formprüfung übernimmt nur bekannte Felder.
- Push-Hosts exakt verglichen, nur `https`, ohne Port und Zugangsdaten, keine Weiterleitungen.
- Keine Logs; Fehlermeldungen enthalten weder Code noch Adresse; `.dev.vars` ist gitignored und wird mit 600 angelegt.
- Versandfehler bleibt offen, Nachholgrenze 6 h, erster Lauf und neuer Favorit melden nichts.
- KV-Schreibmenge: ohne Änderung kein Schreiben, im Normalbetrieb wenige pro Tag, weit unter 1000.
- Berechtigungsfrage steht vor jedem `await`; SW zeigt auch bei unlesbarem Inhalt eine Mitteilung; Cache-Regeln entsprechen der alten Konfiguration.
- Übertragen werden nur Abo, Favoriten und Status; Anmeldedaten und Ausgeblendete bleiben auf dem Gerät.
