/**
 * Stammdaten und von Hand geprüfte Fakten. Alles in `editions` wurde am CHECKED auf der genannten
 * offiziellen Seite gelesen; was dort nicht stand, fehlt hier (nichts schätzen oder ergänzen).
 */
import type { Alternative, Distance, Edition, Fact, FeeTier, Mode, Race } from '../shared/types'

const CHECKED = '2026-12-22'

const VAL = 'https://www.valenciaciudaddelrunning.com/en'
const BERLIN = 'https://www.generali-berlin-marathon.com/en'
const BERLIN_HM = 'https://www.generali-berliner-halbmarathon.de/en'
const AMS = 'https://www.tcsamsterdammarathon.nl/en'
const KOELN = 'https://generali-koeln-marathon.de/wettbewerbe'
const WIEN = 'https://www.vienna-marathon.com/'
const HH = 'https://haspa-marathon-hamburg.de'
const KOELN_START = 'https://generali-koeln-marathon.de/save-the-date-anmeldestart-fuer-den-generali-koeln-marathon-am-25-november/'

// Veranstalterin für 2027/2028 neu ausgelost, Termin noch offen (Stadt München).
const MUC = 'https://stadt.muenchen.de/news/marathon_auslosung.html'

const CHECK = {
  account: 'Benutzerkonto auf der offiziellen Seite anlegen',
  pay: 'Zahlungsmittel bereithalten',
  data: 'Persönliche Daten und Notfallkontakt bereithalten',
  id: 'Ausweis- oder Passnummer bereithalten',
  time: 'Nachweis der Qualifikationszeit bereithalten',
}
const basic = [CHECK.account, CHECK.data, CHECK.pay]

const charity = (url?: string, text = 'Startplatz über eine Charity'): Alternative => ({ kind: 'charity', text, url })
const travel = (url?: string): Alternative => ({ kind: 'travel', text: 'Startplatz über einen Reiseveranstalter', url })
const waitlist = (url: string, text: string): Alternative => ({ kind: 'waitlist', text, url })
const resale = (url: string, text: string): Alternative => ({ kind: 'resale', text, url })
const qualifying = (url: string, text: string): Alternative => ({ kind: 'qualifying', text, url })

function race(
  id: string, name: string, city: string, country: string, tz: string, distance: Distance, url: string,
  extra: Partial<Pick<Race, 'series' | 'alternatives' | 'checklist'>> = {},
): Race {
  return { id, name, city, country, tz, distance, url, alternatives: [], checklist: basic, ...extra }
}

export const races: Race[] = [
  race('berlin-marathon', 'Berlin-Marathon', 'Berlin', 'DE', 'Europe/Berlin', 'M', `${BERLIN}/registration/run`, {
    series: 'major',
    alternatives: [
      charity(`${BERLIN}/registration/charity-race-entry`), travel(`${BERLIN}/registration/tour-operators`),
      qualifying(`${BERLIN}/registration/run`, 'Bewerbung als schneller Läufer mit Zeitnachweis (keine Platzgarantie)'),
    ],
  }),
  race('berlin-halbmarathon', 'Berliner Halbmarathon', 'Berlin', 'DE', 'Europe/Berlin', 'HM', `${BERLIN_HM}/registration/`, {
    series: 'superhalfs', alternatives: [charity(`${BERLIN_HM}/registration/charity`), travel(`${BERLIN_HM}/registration/tour-operators`)],
  }),
  race('hamburg-marathon', 'Hamburg Marathon', 'Hamburg', 'DE', 'Europe/Berlin', 'M', 'https://haspa-marathon-hamburg.de/'),
  race('hamburg-halbmarathon', 'Hamburg Halbmarathon (PSD Bank)', 'Hamburg', 'DE', 'Europe/Berlin', 'HM', 'https://www.halb-marathon.hamburg/teilnahmeinfos/'),
  race('koeln-marathon', 'Köln Marathon', 'Köln', 'DE', 'Europe/Berlin', 'M', `${KOELN}/marathon/`, {
    alternatives: [resale(`${KOELN}/marathon/`, 'Startplatzbörse der Veranstalter bis 31.08.2027')],
  }),
  race('koeln-halbmarathon', 'Köln Halbmarathon', 'Köln', 'DE', 'Europe/Berlin', 'HM', `${KOELN}/halbmarathon/`, {
    alternatives: [resale(`${KOELN}/halbmarathon/`, 'Startplatzbörse der Veranstalter bis 31.08.2027')],
  }),
  race('frankfurt-marathon', 'Frankfurt Marathon', 'Frankfurt', 'DE', 'Europe/Berlin', 'M', 'https://www.frankfurt-marathon.com/en/yourrun/marathon/registration/'),
  race('muenchen-marathon', 'München Marathon', 'München', 'DE', 'Europe/Berlin', 'M', MUC),
  race('muenchen-halbmarathon', 'München Halbmarathon', 'München', 'DE', 'Europe/Berlin', 'HM', MUC),
  race('wien-marathon', 'Vienna City Marathon', 'Wien', 'AT', 'Europe/Vienna', 'M', `${WIEN}?go=marathon`, {
    alternatives: [waitlist(`${WIEN}?go=marathon`, 'Kostenlose Warteliste, Nachrücken bis 07.03.2027')],
  }),
  race('wien-halbmarathon', 'Wien Halbmarathon', 'Wien', 'AT', 'Europe/Vienna', 'HM', `${WIEN}?go=halfmarathon`, {
    series: 'superhalfs-europa', alternatives: [waitlist(`${WIEN}?go=halfmarathon`, 'Kostenlose Warteliste, Nachrücken bis 07.03.2027')],
  }),
  race('amsterdam-marathon', 'Amsterdam Marathon', 'Amsterdam', 'NL', 'Europe/Amsterdam', 'M', `${AMS}/register`),
  race('amsterdam-halbmarathon', 'Amsterdam Halbmarathon', 'Amsterdam', 'NL', 'Europe/Amsterdam', 'HM', `${AMS}/register`, {
    alternatives: [charity(`${AMS}/register`, 'Startplatz über die Charity KWF')],
  }),
  race('kopenhagen-marathon', 'Kopenhagen Marathon', 'Kopenhagen', 'DK', 'Europe/Copenhagen', 'M', 'https://copenhagenmarathon.dk/en/', {
    alternatives: [travel('https://copenhagenmarathon.dk/en/official-tour-operators-for-copenhagen-marathon/')],
  }),
  race('kopenhagen-halbmarathon', 'Kopenhagen Halbmarathon', 'Kopenhagen', 'DK', 'Europe/Copenhagen', 'HM', 'https://cphhalf.dk/en/', {
    series: 'superhalfs', alternatives: [charity('https://cphhalf.dk/en/', 'Startplatz über die Charity realbuzz')],
  }),
  race('prag-halbmarathon', 'Prag Halbmarathon', 'Prag', 'CZ', 'Europe/Prague', 'HM', 'https://www.runczech.com/en/events/generali-prague-half-marathon-2027-2', {
    series: 'superhalfs',
  }),
  race('valencia-marathon', 'Valencia Marathon', 'Valencia', 'ES', 'Europe/Madrid', 'M', `${VAL}/marathon/registration-info/`, {
    alternatives: [waitlist(`${VAL}/marathon/registration-info/`, 'Warteliste für nicht abgeholte Plätze')],
    checklist: [CHECK.data, CHECK.id, 'Bankkarte: 5 € werden bei der Verlosung 15 Tage vorgemerkt'],
  }),
  race('valencia-halbmarathon', 'Valencia Halbmarathon', 'Valencia', 'ES', 'Europe/Madrid', 'HM', `${VAL}/half/valencia-half-marathon-registration-info/`, {
    series: 'superhalfs',
    alternatives: [waitlist(`${VAL}/half/valencia-half-marathon-registration-info/`, 'Warteliste für nicht abgeholte Plätze')],
    checklist: [CHECK.data, CHECK.id, 'Bankkarte: 5 € werden bei der Verlosung 15 Tage vorgemerkt'],
  }),
  race('paris-marathon', 'Paris Marathon', 'Paris', 'FR', 'Europe/Paris', 'M', 'https://www.asicsmarathondeparis.com/en', {
    alternatives: [
      charity('https://www.asicsmarathondeparis.com/en', 'Charity-Startplatz ab 420 € Spendensumme'),
      resale('https://www.asicsmarathondeparis.com/en', 'Offizielle Startnummernbörse'),
    ],
  }),
  race('lissabon-halbmarathon', 'Lissabon Halbmarathon', 'Lissabon', 'PT', 'Europe/Lisbon', 'HM', 'https://maratonaclubedeportugal.com/', {
    series: 'superhalfs',
  }),
  race('cardiff-halbmarathon', 'Cardiff Halbmarathon', 'Cardiff', 'GB', 'Europe/London', 'HM', 'https://www.cardiffhalfmarathon.co.uk/take-part/register/', {
    series: 'superhalfs',
    alternatives: [charity('https://www.cardiffhalfmarathon.co.uk/take-part/register/'), travel('https://www.cardiffhalfmarathon.co.uk/take-part/register/')],
  }),
  race('london-marathon', 'London Marathon', 'London', 'GB', 'Europe/London', 'M', 'https://www.londonmarathonevents.co.uk/ballot', {
    series: 'major', alternatives: [charity('https://www.londonmarathonevents.co.uk/ballot')],
  }),
  race('newyork-marathon', 'New York City Marathon', 'New York', 'US', 'America/New_York', 'M', 'https://www.nyrr.org/tcsnycmarathon', {
    series: 'major',
  }),
  race('chicago-marathon', 'Chicago Marathon', 'Chicago', 'US', 'America/Chicago', 'M', 'https://www.chicagomarathon.com/apply/', {
    series: 'major',
    alternatives: [
      charity('https://www.chicagomarathon.com/apply/', 'Charity-Startplatz, Spendensumme ab 2.500 US$'),
      travel('https://www.chicagomarathon.com/apply/'),
      qualifying('https://www.chicagomarathon.com/apply/', 'Garantierter Platz mit Qualifikationszeit'),
    ],
  }),
  race('boston-marathon', 'Boston Marathon', 'Boston', 'US', 'America/New_York', 'M', 'https://www.baa.org/races/boston-marathon/qualify/', {
    series: 'major', checklist: [...basic, CHECK.time],
    alternatives: [qualifying('https://www.baa.org/races/boston-marathon/qualify/', 'Qualifikationsnormen; die Norm allein garantiert keinen Platz')],
  }),
  race('tokio-marathon', 'Tokyo Marathon', 'Tokio', 'JP', 'Asia/Tokyo', 'M', 'https://www.marathon.tokyo/en/participants/', {
    series: 'major', alternatives: [charity('https://www.marathon.tokyo/en/participants/', 'Startplatz als Spendenläufer')],
  }),
  race('sydney-marathon', 'Sydney Marathon', 'Sydney', 'AU', 'Australia/Sydney', 'M', 'https://www.tcssydneymarathon.com/sign-up', {
    series: 'major',
    alternatives: [charity('https://www.tcssydneymarathon.com/sign-up'), travel('https://www.tcssydneymarathon.com/sign-up')],
  }),
  race('kapstadt-marathon', 'Cape Town Marathon', 'Kapstadt', 'ZA', 'Africa/Johannesburg', 'M', 'https://capetownmarathon.com/', {
    series: 'major',
  }),
]

type Field = 'raceDay' | 'mode' | 'opens' | 'closes' | 'draw' | 'paymentDue' | 'fees' | 'soldOut'
type Values = { [K in Field]?: NonNullable<Edition[K]>['value'] }

/**
 * Eine Ausgabe, deren Werte alle von `source` stammen; `other` ergänzt Werte anderer Seiten.
 * Ein drittes Element in `other` ist das Prüfdatum dieser Werte, z. B. für eine spätere Handkorrektur.
 */
export function edition(
  raceId: string, year: number, source: string, values: Values, other: [string, Values, string?][] = [],
): Edition {
  const out: Record<string, unknown> = { id: `${raceId}-${year}`, raceId, year }
  const first: [string, Values, string?] = [source, values]
  for (const [url, set, checkedAt = CHECKED] of [first, ...other]) {
    for (const [field, value] of Object.entries(set)) {
      out[field] = { value, source: url, level: 'official', checkedAt } satisfies Fact<unknown>
    }
  }
  return out as unknown as Edition
}

const lottery: Mode = 'lottery'
const firstCome: Mode = 'first-come'
const eur = (amount: number, extra: Partial<FeeTier> = {}): FeeTier => ({ amount, currency: 'EUR', ...extra })

export const editions: Edition[] = [
  edition('berlin-marathon', 2027, `${BERLIN}/registration/run`, {
    mode: lottery, opens: '2026-10-01', closes: '2026-11-12', draw: '2026-12-03', fees: [eur(215)],
  }, [[`${BERLIN}/`, { raceDay: '2027-09-26' }]]),
  edition('berlin-halbmarathon', 2027, `${BERLIN_HM}/registration/registration-information`, {
    raceDay: '2027-04-04', mode: lottery, opens: '2026-04-02', closes: '2026-05-28', draw: '2026-06-16',
  }),
  edition('hamburg-marathon', 2027, `${HH}/`, { raceDay: '2027-04-25', soldOut: true }, [
    [`${HH}/staffelstartplaetze-fuer-2027-in-rekordzeit-vergriffen/`, { opens: '2026-04-29T10:00:00+02:00' }],
    [`${HH}/nur-noch-1-000-startplaetze-fuer-den-marathon/`, { mode: firstCome }],
  ]),
  edition('hamburg-halbmarathon', 2027, 'https://www.halb-marathon.hamburg/teilnahmeinfos/', {
    raceDay: '2027-09-19', opens: '2026-11-19', closes: '2027-09-08',
    fees: [
      eur(45, { until: '2026-12-19' }), eur(50, { until: '2027-03-19' }), eur(55, { until: '2027-06-19' }),
      eur(60, { until: '2027-09-08' }), eur(65, { until: '2027-09-15', note: 'Nachmeldung 09.–15.09., falls nicht ausverkauft' }),
    ],
  }),
  edition('koeln-marathon', 2027, `${KOELN}/marathon/`, {
    raceDay: '2027-10-03', mode: firstCome, fees: [eur(140, { note: 'Startplatz 4.001–14.600' })],
  }, [[KOELN_START, { opens: '2026-11-25T11:11:00+01:00' }]]),
  edition('koeln-halbmarathon', 2027, `${KOELN}/halbmarathon/`, { raceDay: '2027-10-03', mode: firstCome, soldOut: true }, [
    [KOELN_START, { opens: '2026-11-25T11:11:00+01:00' }],
  ]),
  edition('frankfurt-marathon', 2027, 'https://www.frankfurt-marathon.com/en/yourrun/marathon/startfee/', {
    raceDay: '2027-10-31',
    fees: [
      eur(111, { note: 'Platz 1–1.000' }), eur(126, { note: 'Platz 1.001–2.500' }), eur(136, { note: 'Platz 2.501–6.000' }),
      eur(146, { note: 'Platz 6.001–9.500' }), eur(156, { note: 'Platz 9.501–13.000' }), eur(166, { note: 'Platz 13.001–16.500' }),
      eur(176, { note: 'ab Platz 16.501, bis 24.10.2027' }),
    ],
  }, [['https://www.frankfurt-marathon.com/die-anmeldung-fuer-2027-ist-offen/', { opens: '2026-10-23' }]]),
  edition('wien-marathon', 2027, `${WIEN}?go=marathon`, {
    raceDay: '2027-04-18', mode: firstCome, closes: '2026-09-20', fees: [eur(155)],
  }, [[`${WIEN}?go=news&newsid=4487`, { opens: '2026-04-19' }]]),
  edition('wien-halbmarathon', 2027, `${WIEN}?go=halfmarathon`, {
    raceDay: '2027-04-18', mode: firstCome, closes: '2026-09-02', fees: [eur(130)],
  }),
  edition('amsterdam-marathon', 2027, `${AMS}/register`, { fees: [eur(150)] }, [
    [`${AMS}/registration-starts-on-saturday-december-19`, { opens: '2026-12-19T10:00:00+01:00' }],
    [`${AMS}/race-week/program`, { raceDay: '2027-10-31' }],
  ]),
  edition('amsterdam-halbmarathon', 2027, `${AMS}/register`, { fees: [eur(45)], soldOut: true }, [
    [`${AMS}/registration-starts-on-saturday-december-19`, { opens: '2026-12-19T10:00:00+01:00' }],
    [`${AMS}/race-week/program`, { raceDay: '2027-10-31' }],
  ]),
  edition('kopenhagen-marathon', 2027, 'https://copenhagenmarathon.dk/en/entries-for-copenhagen-marathon-2027-will-be-allocated-through-a-lottery/', {
    raceDay: '2027-05-09', mode: lottery, opens: '2026-05-13T10:00:00+02:00', closes: '2026-06-03',
  }),
  edition('kopenhagen-halbmarathon', 2027, 'https://cphhalf.dk/en/lottery/', {
    raceDay: '2027-09-19', mode: lottery, opens: '2026-09-16', closes: '2026-09-30', draw: '2026-10-05',
    fees: [{ amount: 795, currency: 'DKK', note: 'zzgl. 5 % Gebühr' }],
  }, [['https://cphhalf.dk/en/', { soldOut: true }]]),
  edition('prag-halbmarathon', 2027, 'https://www.runczech.com/en/ballot-rules-generali-prague-half-marathon-2027', {
    mode: lottery, opens: '2026-07-21', closes: '2026-08-11T23:59:00+02:00', draw: '2026-08-21',
  }, [['https://www.runczech.com/en/events/generali-prague-half-marathon-2027-2', { raceDay: '2027-04-03' }]]),
  edition('valencia-marathon', 2027, `${VAL}/marathon/registration-info/`, {
    raceDay: '2027-12-05', mode: lottery, opens: '2026-12-15T11:00:00+01:00', closes: '2026-12-21T10:59:00+01:00',
    draw: '2027-01-12', paymentDue: '2027-01-20T10:59:00+01:00',
  }),
  edition('valencia-halbmarathon', 2027, `${VAL}/half/valencia-half-marathon-registration-info/`, {
    raceDay: '2027-10-24', mode: lottery, opens: '2026-11-10T11:00:00+01:00', closes: '2026-11-16T10:59:00+01:00',
    draw: '2026-11-17', paymentDue: '2026-11-25T11:00:00+01:00',
  }),
  edition('paris-marathon', 2027, 'https://www.asicsmarathondeparis.com/en', { raceDay: '2027-04-04' }),
  edition('cardiff-halbmarathon', 2027, 'https://www.cardiffhalfmarathon.co.uk/take-part/register/', {
    raceDay: '2027-10-03', mode: lottery, closes: '2026-10-18', draw: '2026-10-22',
  }),
  { ...edition('london-marathon', 2027, 'https://www.londonmarathonevents.co.uk/ballot', {
    mode: lottery, draw: '2026-07-09', paymentDue: '2026-07-31T16:00:00+01:00',
    fees: [{ amount: 275, currency: 'GBP', note: 'international' }],
  }, [['https://www.londonmarathonevents.co.uk/london-marathon', { raceDay: '2027-04-24' }]]),
  raceDayNote: 'Zwei Lauftage: Sa 24.04. und So 25.04.2027' },
  edition('chicago-marathon', 2027, 'https://www.chicagomarathon.com/apply/', {
    raceDay: '2027-10-10', mode: lottery, closes: '2026-10-29T14:00:00-05:00', draw: '2026-12-08',
    fees: [{ amount: 260, currency: 'USD', note: 'ohne US-Wohnsitz' }, { amount: 250, currency: 'USD', note: 'mit US-Wohnsitz' }],
  }),
  edition('boston-marathon', 2027, 'https://www.baa.org/races/boston-marathon/qualify/', {
    raceDay: '2027-04-19', mode: 'qualification', opens: '2026-09-14T10:00:00-04:00', closes: '2026-09-18T17:00:00-04:00',
  }),
  edition('tokio-marathon', 2027, 'https://www.marathon.tokyo/en/participants/', {
    raceDay: '2027-03-07', mode: lottery, opens: '2026-08-14T11:00:00+09:00', closes: '2026-08-28T17:00:00+09:00',
    draw: '2026-09-18', paymentDue: '2026-09-30T17:00:00+09:00',
  }),
  edition('sydney-marathon', 2027, 'https://www.tcssydneymarathon.com/sign-up', {
    raceDay: '2027-08-29', mode: lottery, opens: '2026-09-29T10:00:00+10:00', closes: '2026-10-19T10:00:00+11:00',
    draw: '2026-11-03',
    fees: [{ amount: 330, currency: 'AUD', note: 'international' }, { amount: 280, currency: 'AUD', note: 'Australien' }],
  }),
]
