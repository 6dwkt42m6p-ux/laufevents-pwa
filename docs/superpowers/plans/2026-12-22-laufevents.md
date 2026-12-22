# Laufevents Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iPhone-Web-App mit täglich aktualisierten Anmeldefristen, Push-Remindern und Anmeldehilfe für rund 25 Läufe.

**Architecture:** Reine Logik in `shared/` wird von Sammler (GitHub Action), React-App (Pages) und Push-Worker (Cloudflare) genutzt. Der Sammler schreibt `public/data/events.json`; App und Worker lesen nur diese Datei.

**Tech Stack:** TypeScript, React 19, Vite 8, vite-plugin-pwa, Vitest, tsx, cheerio, Cloudflare Workers + KV.

**Spec:** `docs/superpowers/specs/2026-12-22-laufevents-design.md` (vor jedem Task den passenden Abschnitt lesen).

**Regeln für alle Tasks:** Arbeitsordner `~/Documents/Claude/laufevents-pwa`, Branch `feat/v1`. Test zuerst, fehlschlagen sehen, umsetzen, grün, Commit auf Deutsch. Oberfläche und Commits deutsch. Keine persönlichen Daten (Name, Mail, eigene Läufe) in Code, Tests oder Doku. Kein Netzzugriff in Tests. Nicht pushen oder deployen, das macht der Coordinator.

---

## Dateien

```
shared/types.ts        Datenvertrag
shared/time.ts         Zeitzonen und Datumsrechnung
shared/status.ts       Status, Countdown-Ziel, Schätzung, Konflikte
shared/reminders.ts    Reminder-Kandidaten und Fälligkeit
collector/catalog.ts   Stammdaten und geprüfte Fakten
collector/sources/     laufmix.ts, rundida.ts, official.ts, http.ts
collector/merge.ts     Vorrang, Konflikt, Plausibilität
collector/ics.ts       Kalender
collector/main.ts      Ablauf
src/                   App (lib/, views/, components/)
worker/src/            index.ts (HTTP, Cron), push.ts, store.ts
tests/                 spiegelt shared/, collector/, worker/, src/
```

### Task 1: Gerüst und Datenvertrag

**Files:** Create `package.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `src/main.tsx`, `src/App.tsx`, `shared/types.ts`, `shared/time.ts`; Test `tests/shared/time.test.ts`

- [ ] **Step 1:** Konfiguration aus `../hub-pwa` übernehmen (Versionen beibehalten), `base` = `/laufevents-pwa/`, Name „Laufevents“. Dev-Abhängigkeiten `tsx`, `cheerio`, `wrangler`, `@cloudflare/workers-types` ergänzen. Vitest-`include`: `tests/**/*.test.{ts,tsx}`. Skripte: `dev`, `build`, `lint`, `test`, `collect` (`tsx collector/main.ts`). `tsc -b` prüft auch `shared`, `collector` und `worker`.
- [ ] **Step 2:** `shared/types.ts` genau so anlegen:

```ts
export type Level = 'official' | 'third-party' | 'estimated'
/** 'YYYY-MM-DD' = nur Datum bekannt; sonst ISO-Zeitpunkt mit Offset oder Z. */
export type When = string
export interface Fact<T> { value: T; source: string; level: Level; checkedAt: string; conflict?: boolean }
export type Distance = 'HM' | 'M'
export type Mode = 'lottery' | 'first-come' | 'qualification'
export interface FeeTier { amount: number; currency: string; until?: When; note?: string }
export interface Alternative { kind: 'charity' | 'travel' | 'waitlist' | 'qualifying' | 'resale'; text: string; url?: string }
export interface Race {
  id: string; name: string; city: string; country: string; tz: string; distance: Distance
  series?: 'major' | 'superhalfs' | 'superhalfs-europa'; url: string
  alternatives: Alternative[]; checklist: string[]
}
export type WhenField = 'opens' | 'closes' | 'draw' | 'paymentDue'
export interface Edition {
  id: string; raceId: string; year: number
  raceDay?: Fact<string>; mode?: Fact<Mode>
  opens?: Fact<When>; closes?: Fact<When>; draw?: Fact<When>; paymentDue?: Fact<When>
  fees?: Fact<FeeTier[]>; soldOut?: Fact<boolean>; needsReview?: string[]
}
export interface SourceStatus { id: string; url: string; ok: boolean; checkedAt: string; error?: string }
export interface EventsFile { version: 1; generatedAt: string; races: Race[]; editions: Edition[]; sources: SourceStatus[] }
export type EntryStatus = 'applied' | 'accepted' | 'rejected'
export interface UserState { favorites: string[]; status: Record<string, EntryStatus> }
```

- [ ] **Step 3:** Test schreiben, der die Funktionen aus `shared/time.ts` festlegt:

```ts
import { expect, test } from 'vitest'
import { addDays, dayIn, endOf, isDateOnly, zoned } from '../../shared/time'

test('zoned beachtet Sommer- und Winterzeit', () => {
  expect(zoned('2027-02-03', 9, 'Europe/Berlin').toISOString()).toBe('2027-02-03T08:00:00.000Z')
  expect(zoned('2027-07-03', 9, 'Europe/Berlin').toISOString()).toBe('2027-07-03T07:00:00.000Z')
  expect(zoned('2027-03-28', 9, 'Europe/Berlin').toISOString()).toBe('2027-03-28T07:00:00.000Z')
})
test('Datumsrechnung', () => {
  expect(addDays('2027-02-27', 3)).toBe('2027-03-02')
  expect(dayIn('2027-02-03T23:30:00Z', 'Europe/Berlin')).toBe('2027-02-04')
  expect(dayIn('2027-02-03', 'Asia/Tokyo')).toBe('2027-02-03')
  expect(isDateOnly('2027-02-03')).toBe(true)
})
test('Datum ohne Uhrzeit endet um Mitternacht in der Zeitzone des Laufs', () => {
  expect(endOf('2027-02-24', 'America/New_York').toISOString()).toBe('2027-02-25T05:00:00.000Z')
  expect(endOf('2027-02-24T17:00:00Z', 'America/New_York').toISOString()).toBe('2027-02-24T17:00:00.000Z')
})
```

- [ ] **Step 4:** `npm test` → FAIL, dann `shared/time.ts`:

```ts
import type { When } from './types'
export const isDateOnly = (w: When) => /^\d{4}-\d{2}-\d{2}$/.test(w)
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
function offsetMs(at: Date, tz: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(at).map(x => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000
}
/** Ortszeit in tz als Zeitpunkt. Zweiter Durchlauf korrigiert Tage mit Zeitumstellung. */
export function zoned(day: string, hour: number, tz: string): Date {
  const local = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
  const first = local - offsetMs(new Date(local), tz)
  return new Date(local - offsetMs(new Date(first), tz))
}
export const dayIn = (w: When, tz: string) =>
  isDateOnly(w) ? w : new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(w))
export const startOf = (w: When, tz: string) => isDateOnly(w) ? zoned(w, 0, tz) : new Date(w)
export const endOf = (w: When, tz: string) => isDateOnly(w) ? zoned(addDays(w, 1), 0, tz) : new Date(w)
```

- [ ] **Step 5:** `npm run lint && npm test && npm run build` → grün. Commit „feat: Gerüst und Datenvertrag“.

### Task 2: Status, Schätzung, Konflikte

**Files:** Create `shared/status.ts`; Test `tests/shared/status.test.ts`

- [ ] **Step 1:** Tests für diese Schnittstelle schreiben:

```ts
export type Phase = 'open' | 'upcoming' | 'drawing' | 'closed' | 'sold-out' | 'unknown'
export function phase(e: Edition, race: Race, now: Date): Phase
export function nextMoment(e: Edition, race: Race, now: Date): { field: WhenField; when: When } | null
export function estimateNext(prev: Edition, now: string): Edition
export function conflicts(day: string, others: { editionId: string; day: string }[]): { editionId: string; days: number }[]
```

Pflichtfälle: `soldOut=true` → `sold-out`, auch bei offenem Fenster · vor `opens` → `upcoming` · zwischen `opens` und Ende von `closes` → `open` · `first-come` ohne `closes` nach `opens` → `open` · Lotterie nach `closes` und vor Ende von `draw` → `drawing` · danach oder ab Lauftag → `closed` · ohne `opens` und `closes` → `unknown` · nur `closes` bekannt und in der Zukunft → `open`.
`estimateNext`: Jahr + 1, ID `${raceId}-${year}`, `opens`/`closes`/`draw`/`raceDay` plus 364 Tage als reines Datum, `level: 'estimated'`, Quelle übernommen, keine Gebühren, kein `soldOut`. Fall: `2026-04-02` → `2027-04-01`.
`conflicts`: Abstand unter 28 Tagen. Fälle: gleicher Tag → `days: 0`; `2027-10-31` und `2027-11-07` → 7; genau 28 → kein Treffer.

- [ ] **Step 2:** FAIL sehen, umsetzen (nur `shared/time` und `shared/types` importieren), PASS, Commit „feat: Status, Schätzung und Terminkonflikte“.

### Task 3: Reminder

**Files:** Create `shared/reminders.ts`; Test `tests/shared/reminders.test.ts`

- [ ] **Step 1:** Tests für diese Schnittstelle:

```ts
export interface Reminder { key: string; raceId: string; editionId: string; title: string; body: string; at: string; until: string }
export function reminders(file: EventsFile, user: UserState): Reminder[]
export function due(all: Reminder[], sent: Record<string, string>, now: Date): Reminder[]
```

Regeln: nur Favoriten. `key` = `editionId|field|offset|when`, dadurch gilt ein verschobener Termin als neuer Reminder.
Tages-Reminder um 9:00 Europe/Berlin, gerechnet vom Berliner Kalendertag des Termins. `opens`: 7 und 1 Tag; mit Uhrzeit zusätzlich 15 Minuten vorher, ohne Uhrzeit am Tag selbst um 7:00. `closes` und `until` der aktuellen Preisstufe: 3 und 1 Tag. `draw`: am Tag um 9:00 und `paymentDue`: 3 und 1 Tag, beide nur bei Status `applied`. Geschätzte Werte: nur `opens` 7 Tage, Text enthält „voraussichtlich“.
Jeder Status unterdrückt `opens`, `closes` und Preis-Reminder. `soldOut` unterdrückt sie ebenfalls.
`until` = kleinerer Wert aus `at` + 6 Stunden und Ereignis (`endOf` bei reinem Datum). `due`: `at <= now < until` und Schlüssel nicht in `sent`.

Pflichtfälle: Öffnung `2027-04-01T08:00:00Z` → `2027-03-25T08:00Z` (Winterzeit), `2027-03-31T07:00Z` (Sommerzeit), `2027-04-01T07:45Z` · reine Daten · Sydney-Termin nachts · Status unterdrückt · schon gesendet · nach 6 h verfallen · 15-Minuten-Reminder nie nach der Öffnung · verschobener Termin bekommt neuen Schlüssel.

- [ ] **Step 2:** FAIL, umsetzen, PASS, Commit „feat: Reminder-Berechnung“.

### Task 4: Katalog

**Files:** Create `collector/catalog.ts`; Test `tests/collector/catalog.test.ts`

- [ ] **Step 1:** Test: IDs eindeutig und klein geschrieben, `Intl` akzeptiert jede Zeitzone, URLs sind `https`, jede Edition verweist auf eine Race, jeder Fact hat Quelle und Prüfdatum, 24–32 Races.
- [ ] **Step 2:** `export const races: Race[]` und `export const editions: Edition[]` füllen. Umfang: Berlin M/HM, Hamburg M/HM (PSD Bank), Köln M/HM, Frankfurt M, München M/HM, Wien M/HM, Amsterdam M/HM, Kopenhagen M/HM, Prag HM, Valencia M/HM, Paris M, Lissabon HM, Cardiff HM, London M, New York M, Chicago M, Boston M, Tokio M, Sydney M, Kapstadt M.
  Fakten jeweils von der offiziellen Seite abrufen. Nur dort gelesene Werte sind `official`; Werte aus einer Übersicht `third-party`. Nicht Auffindbares weglassen, **nichts schätzen oder aus dem Gedächtnis ergänzen**. Beide Ausgaben anlegen, wenn die letzte schon geschlossen ist und die nächste bekannt ist.
- [ ] **Step 3:** Grün, Commit „feat: Laufkatalog mit geprüften Fakten“.

### Task 5: Quellen

**Files:** Create `collector/sources/{http,laufmix,rundida,official}.ts`; Test `tests/collector/sources.test.ts`, Fixtures `tests/fixtures/{laufmix,rundida}.html` (je höchstens 6 gekürzte Einträge)

- [ ] **Step 1:** Fixtures aus einem einmaligen Abruf kürzen, darin New York, Valencia, Amsterdam und ein ausverkaufter Lauf. Tests für:

```ts
export interface Found { raceId: string | null; name: string; url: string; raceDay: string
  distance: Distance; patch: Partial<Pick<Edition, 'mode'|'opens'|'closes'|'draw'|'soldOut'|'fees'>> }
export function parseLaufmix(html: string, races: Race[], checkedAt: string): Found[]
export function parseRundida(html: string, races: Race[], checkedAt: string): Found[]
export interface OfficialRule { raceId: string; year: number; url: string; field: WhenField | 'raceDay'; pattern: RegExp; read: (m: RegExpMatchArray) => When }
export function applyRule(rule: OfficialRule, html: string): When | null
export function getText(url: string): Promise<string>   // 25 s Timeout, User-Agent 'laufevents-collector/1.0', wirft bei Status != 200
```

  Pflichtfälle: „03.02. – 24.02.2027“ → `2027-02-03`/`2027-02-24`; „29.12.2026 – 10.01.2027“ und fehlendes erstes Jahr über den Jahreswechsel; „ab 19.12.2026“ → nur `opens`; „–“ → kein Wert; „ca.“ → `level: 'estimated'`; Gruppe „Ausverkauft“ → `soldOut`. Zuordnung über Stadt plus Distanz (Aliasliste in der Datei), nie über Teilstrings allein. Veränderte Seitenstruktur (0 Einträge) → Fehler statt leerer Liste.
- [ ] **Step 2:** Umsetzen mit cheerio. Offizielle Regeln für Valencia M („From December 15 (11:00 AM) to December 21 (10:59 AM)“) und weitere Seiten anlegen, deren statisches HTML die Fristen enthält.
- [ ] **Step 3:** Grün, Commit „feat: Quellen auslesen“.

### Task 6: Zusammenführung, Kalender, Ablauf

**Files:** Create `collector/{merge,ics,main}.ts`; Test `tests/collector/{merge,ics,main}.test.ts`

- [ ] **Step 1:** Tests für:

```ts
export function mergeFact<T>(prev: Fact<T> | undefined, next: Fact<T>[]): Fact<T> | undefined
export function plausible(e: Edition, race: Race): string[]          // Liste der Verstöße
export function buildFile(input: { races: Race[]; catalog: Edition[]; previous: EventsFile | null; found: Found[]; sources: SourceStatus[]; now: Date }): { file: EventsFile; suggestions: Found[] }
export function toIcs(file: EventsFile): string
export function run(deps: { fetchText: typeof getText; now: Date; readPrevious(): EventsFile | null; write(name: string, body: string): void }): Promise<void>
```

  Pflichtfälle: offiziell schlägt Drittquelle und setzt bei Abweichung `conflict` · zwei uneinige Drittquellen behalten den vorherigen Wert mit `conflict` · unplausibler Wert wird verworfen und steht in `needsReview` · Quelle fehlt → alter Wert mit altem `checkedAt` · Schätzung nur ohne bekannte Folgeausgabe, echter Wert ersetzt sie · eine ausgefallene Quelle stoppt nichts · alle ausgefallen → Fehler, kein Schreiben.
  ICS: CRLF, Zeilen höchstens 75 Oktette, Escaping von `,;\`, stabile UID `editionId-field@laufevents`, reine Daten als `VALUE=DATE`, „ca.“ im Titel bei Schätzung, `VALARM` 1 Tag vorher.
- [ ] **Step 2:** Umsetzen, grün. Danach `npm run collect` einmal echt laufen lassen und `public/data/events.json` gegen die Spec-Regeln durchsehen. Commit „feat: Sammler mit Kalender“.

### Task 7: App

**Files:** Create `src/lib/{data,storage,format}.ts`, `src/views/{Now,AllRaces,MyRaces,RaceDetail,Settings}.tsx`, `src/components/{RaceCard,LevelBadge,CopyField,TabBar}.tsx`, `src/styles.css`; Modify `src/App.tsx`; Test `tests/src/*.test.ts(x)`

- [ ] **Step 1:** Tests: `storage` (defekte Daten → Standardwerte; Export ohne persönliche Daten, außer ausdrücklich gewählt), `format` („Uhrzeit unbekannt“, „ca.“, Countdown), Gruppierung der Ansicht „Jetzt“ (geschlossene Läufe fehlen, 60-Tage-Grenze).
- [ ] **Step 2:** `storage`-Schlüssel: `laufevents.user` (UserState), `laufevents.hidden`, `laufevents.profile` (Name, Geburtsdatum, Verein, Bestzeit, Notfallkontakt, Shirtgröße), `laufevents.pairing`. `profile` wird nirgends außer in `CopyField` und Export gelesen.
- [ ] **Step 3:** Ansichten nach Spec-Abschnitt „App“. Hash-Navigation (`#/lauf/<raceId>`), damit ein Push direkt den Lauf öffnet. Konfliktwarnung in Karte und Detail gegen Editionen mit `applied` oder `accepted`. Externe Links mit `rel="noopener"`. Systemschrift, `prefers-color-scheme`, Bedienflächen mindestens 44 px, `env(safe-area-inset-bottom)`.
- [ ] **Step 4:** Workbox: `events.json` mit `NetworkFirst`. Icons als PNG 180/192/512, da iOS kein SVG als Home-Bildschirm-Icon nutzt.
- [ ] **Step 5:** Gate grün, Commit „feat: App-Oberfläche“.

### Task 8: Push-Worker und Kopplung

**Files:** Create `worker/{wrangler.toml,package.json,README.md}`, `worker/src/{index,push,store}.ts`, `src/lib/push.ts`, `src/push-sw.ts`; Modify `src/views/Settings.tsx`, `vite.config.ts`; Test `tests/worker/{http,cron}.test.ts`

- [ ] **Step 1:** Vertrag:

```
PUT    /state   { subscription, user: UserState }  → 204
POST   /test                                       → 204, sendet Test-Push
GET    /state                                      → { paired: boolean }
DELETE /state                                      → 204, löscht alles
Secrets: PAIRING_CODE, VAPID_PRIVATE_KEY · Vars: VAPID_PUBLIC_KEY, VAPID_SUBJECT (https-URL der App), ALLOWED_ORIGIN, EVENTS_URL
KV STATE: 'user' (schreibt nur HTTP) · 'runtime' { sent, seen, lastStaleWarning } (schreibt nur Cron)
```

- [ ] **Step 2:** Tests mit In-Memory-KV und eingespeistem `send`/`fetch`/`now`: ohne oder mit falschem Code 401 · fremde Origin ohne CORS-Freigabe · Body über 20 KB 413 · ungültige Form 400 · Subscription-Endpoint nur `https` und nur bekannte Push-Hosts (`web.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com`) · Reminder genau einmal · Versandfehler bleibt offen · 410 löscht `user` · geänderter, nicht geschätzter Termin eines Favoriten meldet sofort, erster Lauf und neu gesetzter Favorit nicht · Daten älter als 48 h warnen höchstens einmal in 24 h · `events.json` nicht erreichbar wirft nicht, zählt aber für die Warnung über den zuletzt gesehenen `generatedAt`.
- [ ] **Step 3:** Umsetzen. Web Push nach RFC 8291/8292 über eine gepflegte, Worker-taugliche Bibliothek; vor der Wahl deren Doku lesen. Cron `*/5 * * * *`. KV nur bei Änderung schreiben. Code-Vergleich über SHA-256 beider Werte ohne vorzeitigen Abbruch. Nie Code, Endpoint oder Subscription loggen.
- [ ] **Step 4:** Service Worker auf `injectManifest` umstellen: `push` zeigt immer eine Mitteilung, `notificationclick` öffnet `#/lauf/<raceId>`. Berechtigung nur nach Tipp anfragen; außerhalb der installierten App erklären, wie man sie auf den Home-Bildschirm legt. Änderungen an Favoriten und Status mit Verzögerung synchronisieren, Fehler sichtbar machen.
- [ ] **Step 5:** Gate plus `npx wrangler deploy --dry-run --config worker/wrangler.toml` grün. Commit „feat: Push-Worker und Kopplung“.

### Task 9: Automatik, Doku, Workspace

**Files:** Create `.github/workflows/{deploy,collect}.yml`, `CLAUDE.md`, `README.md`

- [ ] **Step 1:** `deploy.yml` wie `hub-pwa`, zusätzlich `workflow_call`, `npm test` vor dem Build und Checkout von `ref: main`. `collect.yml`: `cron: '17 4 * * *'` und `workflow_dispatch`, `permissions: contents: write, pages: write, id-token: write`, Schritte `npm ci`, `npm run collect`, Commit von `public/data`, Push, danach Job `uses: ./.github/workflows/deploy.yml`.
- [ ] **Step 2:** `CLAUDE.md` nach `../hub/workspace/CLAUDE_TEMPLATE.md` (höchstens 8 KB), `README.md` mit Einrichtung. Workspace-Einträge macht der Coordinator.
- [ ] **Step 3:** Voll-Gate grün, Commit „chore: Automatik und Doku“.

### Abnahme (Coordinator)
- [ ] Voll-Gate selbst ausführen, Sammellauf prüfen, App bei 375 px hell und dunkel ansehen.
- [ ] Repo anlegen, pushen, Pages aktivieren, beide Workflows prüfen.
- [ ] Nach `wrangler login` durch den User: KV, Secrets, Deployment, Test-Push.
- [ ] Zeile in `../README.md`, Eintrag in `../hub/projects.json`, `check.py`, Memory-Zeiger.
