// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { races } from '../../collector/catalog'
import { getText } from '../../collector/sources/http'
import { LAUFMIX_URL, parseLaufmix } from '../../collector/sources/laufmix'
import { applyRule, officialRules } from '../../collector/sources/official'
import { parseRundida } from '../../collector/sources/rundida'
import type { WhenField } from '../../shared/types'

const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}.html`, import.meta.url), 'utf8')
const NOW = '2026-12-22T04:17:00.000Z'

/** Eine laufmix-Zeile mit frei wählbarem Fenster. */
const row = (window: string, { name = 'Berlin-Marathon', draw = '–', wann = '', raceDay = '26.09.2027', details = '' } = {}) =>
  `<table><tbody class="lm-lotto__gruppe"><tr class="lm-lotto__zeile"><td class="lm-lotto__lauf">
   <a class="lm-lotto__name" href="https://example.org">${name}</a><span class="lm-lotto__zusatz">Lauf ${raceDay} · Lotterie</span>
   <details><p>${details}</p></details></td><td class="lm-lotto__wert">${window}</td>
   <td class="lm-lotto__wert lm-lotto__wert--ergebnis">${draw}</td><td class="lm-lotto__wann">${wann}</td></tr></tbody></table>`
const one = (window: string, over?: Parameters<typeof row>[1]) => parseLaufmix(row(window, over), races, NOW)[0]

describe('laufmix', () => {
  const found = parseLaufmix(fixture('laufmix'), races, NOW)
  const by = (id: string) => found.find((f) => f.raceId === id)!

  test('ordnet Stadt und Distanz den Katalogläufen zu', () => {
    expect(found.map((f) => f.raceId)).toEqual([
      'amsterdam-marathon', 'newyork-marathon', 'valencia-marathon', null, 'paris-marathon', 'wien-halbmarathon',
    ])
    expect(by('newyork-marathon')).toMatchObject({ raceDay: '2027-11-07', distance: 'M', source: LAUFMIX_URL })
  })
  test('Fenster, Auslosung und Verfahren als Drittquelle', () => {
    const { patch } = by('newyork-marathon')
    expect(patch.opens).toEqual({ value: '2027-02-03', source: LAUFMIX_URL, level: 'third-party', checkedAt: NOW })
    expect(patch.closes?.value).toBe('2027-02-24')
    expect(patch.draw?.value).toBe('2027-03-03')
    expect(patch.mode?.value).toBe('lottery')
    expect(patch.fees).toBeUndefined() // Preis „Stand 2026“ ist nicht der von 2027
  })
  test('„ab …“ ergibt nur opens, „ausverkauft“ im Text eines Nachbarwettbewerbs zählt nicht', () => {
    const { patch } = by('amsterdam-marathon')
    expect(patch.opens?.value).toBe('2026-12-19')
    expect(patch.closes).toBeUndefined()
    expect(patch.soldOut).toBeUndefined()
    expect(patch.fees?.value).toEqual([{ amount: 150, currency: 'EUR' }])
  })
  test('Status „Ausverkauft“ setzt soldOut, „–“ ergibt keine Werte', () => {
    const { patch } = by('wien-halbmarathon')
    expect(patch.soldOut?.value).toBe(true)
    expect([patch.opens, patch.closes, patch.draw]).toEqual([undefined, undefined, undefined])
    expect(found[3]).toMatchObject({ raceId: null, name: 'Stockholm Halbmarathon', distance: 'HM' })
  })
  test('Gruppe „Ausverkauft“ setzt soldOut', () => {
    const html = row('–').replace('<tr class="lm-lotto__zeile">', '<tr class="lm-lotto__kopf"><th>Ausverkauft</th></tr><tr class="lm-lotto__zeile">')
    expect(parseLaufmix(html, races, NOW)[0].patch.soldOut?.value).toBe(true)
  })
  test('Jahreswechsel und fehlendes erstes Jahr', () => {
    const window = (w: string) => [one(w).patch.opens?.value, one(w).patch.closes?.value]
    expect(window('03.02. – 24.02.2027')).toEqual(['2027-02-03', '2027-02-24'])
    expect(window('29.12.2026 – 10.01.2027')).toEqual(['2026-12-29', '2027-01-10'])
    expect(window('29.12. – 10.01.2027')).toEqual(['2026-12-29', '2027-01-10'])
    expect(window('bis 10.01.2027')).toEqual([undefined, '2027-01-10'])
    expect(window('31.02.2027 – 10.03.2027')).toEqual([undefined, '2027-03-10'])
  })
  test('„ca.“ gilt als geschätzt', () => {
    const { patch } = one('ca. 01.04. – 30.04.2027')
    expect(patch.opens).toMatchObject({ value: '2027-04-01', level: 'estimated' })
    expect(patch.closes?.level).toBe('estimated')
  })
  test('nie über Teilstrings zuordnen', () => {
    expect(one('–', { name: 'Berlin City Night Marathon' }).raceId).toBeNull()
    expect(one('–', { name: 'Berliner Halbmarathon' }).raceId).toBe('berlin-halbmarathon')
  })
  test('veränderte Seitenstruktur ist ein Fehler, keine leere Liste', () => {
    expect(() => parseLaufmix('<html><body><p>neu</p></body></html>', races, NOW)).toThrow()
    expect(() => parseLaufmix(row('–', { raceDay: 'bald' }), races, NOW)).toThrow()
  })
})

describe('rundida', () => {
  const found = parseRundida(fixture('rundida'), races, NOW)
  const by = (id: string) => found.find((f) => f.raceId === id)!

  test('Zuordnung mit Sponsorennamen; Boston UK ist nicht Boston, US-Fremdläufe entfallen', () => {
    expect(found.map((f) => f.raceId)).toEqual(['newyork-marathon', null, 'tokio-marathon', 'chicago-marathon', 'kapstadt-marathon'])
    expect(found[1].name).toBe('Boston Marathon UK')
  })
  test('Zeiten mit Offset des Laufs, reine Daten bleiben Daten', () => {
    expect(by('tokio-marathon').patch.opens?.value).toBe('2026-08-14T11:00:00+09:00')
    expect(by('tokio-marathon').patch.closes?.value).toBe('2026-08-28T17:00:00+09:00')
    expect(by('chicago-marathon').patch.opens?.value).toBe('2026-10-08T08:00:00-05:00')
    expect(by('newyork-marathon').patch.closes?.value).toBe('2027-02-24')
    expect(by('newyork-marathon').patch.mode?.value).toBe('lottery')
    expect(by('newyork-marathon').patch.draw?.level).toBe('third-party')
  })
  test('Z-Zeiten werden in den Offset des Laufs umgerechnet, Unsinn und fremde Protokolle verworfen', () => {
    const data = { races: [{
      name: 'Tokyo Marathon', country: 'JP', date: '2027-03-07', zone: 'Asia/Tokyo', method: 'x', state: 'sold-out',
      url: 'javascript:alert(1)', opens: '2026-08-14', opensAt: '2026-08-14T02:00:00Z', closes: 'bald',
    }] }
    const [f] = parseRundida(`<script type="application/json" id="entry-data">${JSON.stringify(data)}</script>`, races, NOW)
    expect(f.patch.opens?.value).toBe('2026-08-14T11:00:00+09:00')
    expect(f.patch.closes).toBeUndefined()
    expect(f.patch.mode).toBeUndefined()
    expect(f.patch.soldOut?.value).toBe(true)
    expect(f.url.startsWith('https://')).toBe(true)
  })
  test('ohne Datenblock oder ohne Läufe: Fehler', () => {
    expect(() => parseRundida('<html></html>', races, NOW)).toThrow()
    expect(() => parseRundida('<script type="application/json" id="entry-data">{"races":[]}</script>', races, NOW)).toThrow()
  })
})

describe('offizielle Regeln', () => {
  const apply = (raceId: string, html: string) => {
    const out: Partial<Record<WhenField | 'raceDay', string | null>> = {}
    for (const rule of officialRules) if (rule.raceId === raceId) out[rule.field] = applyRule(rule, html)
    return out
  }
  test('Valencia Marathon: Lotteriefenster, Auslosung und Zahlungsfrist', () => {
    const html = `<h3>2027 Registration Dates and Deadlines</h3><li>From December 10 (11:00 AM) to December 14 (10:59 AM).</li>
      <li>From December 15 (11:00 AM) to <b>December 21</b> (10:59 AM).</li><p>Ballot registration</p>
      <p>12 January</p><p>Conducting the draw</p><p>13 January</p><p>Sending results to runners</p>
      <p>From 13 January (11:00 AM) to 20 January (10:59 AM)</p><p>Registration of draw winners</p>`
    expect(apply('valencia-marathon', html)).toEqual({
      opens: '2026-12-15T11:00:00+01:00', closes: '2026-12-21T10:59:00+01:00',
      draw: '2027-01-12', paymentDue: '2027-01-20T10:59:00+01:00',
    })
  })
  test('Seite der nächsten Ausgabe trifft nicht mehr', () => {
    expect(apply('valencia-marathon', '<h3>2028 Registration Dates and Deadlines</h3> From December 15 (11:00 AM) to December 21 (10:59 AM). Ballot registration').opens).toBeNull()
    expect(apply('berlin-marathon', 'Registration period for the lottery: October 1, 2027 to November 11, 2027').opens).toBeNull()
  })
  test('Berlin und Hamburg Halbmarathon', () => {
    expect(apply('berlin-marathon', '<p>Registration period for the lottery: October 1, 2026 to November 12, 2026</p><p>Announcement of lottery results: December 3, 2026</p>'))
      .toEqual({ opens: '2026-10-01', closes: '2026-11-12', draw: '2026-12-03' })
    expect(apply('hamburg-halbmarathon', '<p>Der offizielle Anmeldeschluss ist der 8. September 2027 .</p><p>Die Anmeldung zum PSD Bank Halbmarathon 2027 öffnet am 19. November 2026 .</p>'))
      .toEqual({ opens: '2026-11-19', closes: '2027-09-08' })
  })
  test('jede Regel gehört zu einem Kataloglauf und nutzt https', () => {
    expect(officialRules.length).toBeGreaterThanOrEqual(8)
    for (const rule of officialRules) {
      expect(races.map((r) => r.id)).toContain(rule.raceId)
      expect(rule.url.startsWith('https://')).toBe(true)
    }
  })
})

describe('getText', () => {
  afterEach(() => vi.unstubAllGlobals())
  test('generischer User-Agent und Zeitlimit', async () => {
    const fetchMock = vi.fn(async (...args: [string, RequestInit]) => new Response(`ok ${args[0]}`))
    vi.stubGlobal('fetch', fetchMock)
    expect(await getText('https://example.org')).toBe('ok https://example.org')
    const init = fetchMock.mock.calls[0][1]
    expect(init.headers).toEqual({ 'User-Agent': 'laufevents-collector/1.0' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
  test('wirft bei Status ungleich 200', async () => {
    vi.stubGlobal('fetch', async () => new Response('nein', { status: 202 }))
    await expect(getText('https://example.org')).rejects.toThrow('202')
  })
})
