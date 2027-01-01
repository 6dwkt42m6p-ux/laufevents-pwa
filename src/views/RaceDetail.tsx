import { nextMoment, phase } from '../../shared/status'
import { isDateOnly } from '../../shared/time'
import type { Alternative, Edition, Fact, Race, WhenField } from '../../shared/types'
import { ProfileCopyList } from '../components/CopyField'
import Checklist from '../components/Checklist'
import CourseCard from '../components/CourseCard'
import DateBlock from '../components/DateBlock'
import ExternalLink from '../components/ExternalLink'
import PhaseChip from '../components/PhaseChip'
import Silhouette from '../components/Silhouette'
import StarButton from '../components/StarButton'
import type { AppData } from '../lib/appdata'
import { singleEventUrl } from '../lib/calendar'
import { listEditions, raceConflicts } from '../lib/data'
import {
  FIELD_LABEL, MODE_LABEL, conflictText, countdown, countryName, distanceLabel, formatAmount, formatDay, formatWhen, isExpired,
  levelLabel, shortDay,
} from '../lib/format'

const STATUS = [[undefined, 'Keiner'], ['applied', 'Beworben'], ['accepted', 'Platz'], ['rejected', 'Absage']] as const
const ALTERNATIVE: Record<Alternative['kind'], string> = {
  charity: 'Spendenstartplatz', travel: 'Reiseveranstalter', waitlist: 'Warteliste', qualifying: 'Qualifikation', resale: 'Startplatzbörse',
}

/** Verlässlichkeit und Quelle in einem Link. */
function Provenance({ fact, review }: { fact: Fact<unknown>; review?: boolean }) {
  const label = levelLabel(fact, review)
  return (
    <ExternalLink url={fact.source} className={`provenance${label === 'prüfen' ? ' provenance-review' : ''}`}>
      <span className="sr-only">Quelle: </span>{label === 'ca.' ? 'geschätzt' : label} ↗
    </ExternalLink>
  )
}

function EditionCard({ race, edition, data }: { race: Race; edition: Edition; data: AppData }) {
  const { file, user, now, setStatus } = data
  const next = nextMoment(edition, race, now)
  const review = (field: string) => edition.needsReview?.includes(field)
  const fields: WhenField[] = ['opens', 'closes', 'draw', 'paymentDue']
  const { raceDay, mode, fees } = edition
  return (
    <section className="card">
      <div className="card-head">
        <h2>Ausgabe {edition.year}</h2>
        <PhaseChip phase={phase(edition, race, now)} edition={edition} />
      </div>
      {raceConflicts(file, user, edition).map((c) => <p key={c.name} className="warning">⚠ {conflictText(c)}</p>)}
      <dl className="facts">
        {raceDay && (
          <div>
            <dt>Lauftag</dt>
            <dd>{formatDay(raceDay.value, raceDay.level)} <Provenance fact={raceDay} review={review('raceDay')} /></dd>
            {edition.raceDayNote && <dd>{edition.raceDayNote}</dd>}
          </div>
        )}
        {fields.map((field) => {
          const fact = edition[field]
          return fact && (
            <div key={field} className={next?.field === field ? 'next' : undefined}>
              <dt>{FIELD_LABEL[field]}</dt>
              <dd>
                {next?.field === field && <strong>{fact.level === 'estimated' && 'ca. '}{countdown(next.when, now)}</strong>}
                <span>{formatWhen(fact.value, fact.level)}</span>{' '}
                <Provenance fact={fact} review={review(field)} />{' '}
                <ExternalLink url={singleEventUrl(edition, race, field, now)} className="provenance">
                  In Kalender<span className="sr-only">: {FIELD_LABEL[field]} {edition.year}</span>
                </ExternalLink>
              </dd>
            </div>
          )
        })}
        {mode && (
          <div>
            <dt>Verfahren</dt>
            <dd>{mode.level === 'estimated' && 'voraussichtlich '}{MODE_LABEL[mode.value]} <Provenance fact={mode} review={review('mode')} /></dd>
          </div>
        )}
        {fees && (
          <div>
            <dt>Gebühr</dt>
            <dd>
              {fees.value.map((tier, i) => {
                const expired = isExpired(tier, race.tz, now)
                return (
                  <span key={i} className={expired ? 'tier expired' : 'tier'}>
                    {formatAmount(tier)}
                    {tier.until && ` bis ${isDateOnly(tier.until) ? shortDay(tier.until) : formatWhen(tier.until)}`}
                    {tier.note && ` · ${tier.note}`}
                    {expired && ' (abgelaufen)'}
                  </span>
                )
              })}
              <Provenance fact={fees} review={review('fees')} />
            </dd>
          </div>
        )}
      </dl>
      <p className="fineprint" aria-hidden="true">Mein Status</p>
      <div className="segmented" role="group" aria-label={`Mein Status ${edition.year}`}>
        {STATUS.map(([status, label]) => (
          <button key={label} type="button" aria-pressed={user.status[edition.id] === status}
            onClick={() => setStatus(edition.id, status)}>
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

export default function RaceDetail({ raceId, data, back }: { raceId: string; data: AppData; back: string }) {
  const { file, user, hidden, now, toggleFavorite, toggleHidden } = data
  const race = file.races.find((r) => r.id === raceId)
  const backLink = <a className="back" href={back}>‹ Zurück</a>
  if (!race) return <>{backLink}<h1>Lauf nicht gefunden</h1></>

  const editions = listEditions(file.editions, race, now)
  const isHidden = hidden.includes(race.id)
  const [current, ...later] = editions
  const raceDay = current?.raceDay

  return (
    <>
      {backLink}
      <header className="card race hero">
        <DateBlock fact={raceDay} review={current?.needsReview?.includes('raceDay')} />
        <div className="race-body">
          <h1>{race.name}</h1>
          <p className="muted">{race.city}, {countryName(race.country)} · {distanceLabel(race.distance)}</p>
          {raceDay && <p>Start {raceDay.level === 'estimated' && 'ca. '}<strong>{countdown(raceDay.value, now)}</strong></p>}
        </div>
        <StarButton name={race.name} active={user.favorites.includes(race.id)} onToggle={() => toggleFavorite(race.id)} />
        <Silhouette raceId={race.id} />
      </header>
      {editions.length === 0 && <PhaseChip phase="unknown" />}
      {!editions.some((e) => e.opens) && (
        <p className="muted">Für diesen Lauf gibt es keine Erinnerung an den Anmeldestart: Er ist weder bekannt noch schätzbar.</p>
      )}
      {current && <EditionCard race={race} edition={current} data={data} />}
      <CourseCard race={race} />
      {later.map((e) => <EditionCard key={e.id} race={race} edition={e} data={data} />)}

      <section className="card">
        <h2>Anmeldehilfe</h2>
        <ExternalLink url={race.url} className="button primary">Zur Seite des Veranstalters ↗</ExternalLink>
        {race.checklist.length > 0 && (
          <Checklist key={current?.id ?? race.id} id={current?.id ?? race.id} items={race.checklist} />
        )}
        <ProfileCopyList />
      </section>

      {race.alternatives.length > 0 && (
        <section className="card">
          <h2>Andere Wege zum Startplatz</h2>
          <ul className="plain">
            {race.alternatives.map((a, i) => (
              <li key={i}>
                <strong>{ALTERNATIVE[a.kind] ?? 'Sonstiges'}:</strong> {a.text} <ExternalLink url={a.url}>Mehr ↗</ExternalLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" onClick={() => toggleHidden(race.id)}>
        {isHidden ? 'Wieder einblenden' : 'Diesen Lauf ausblenden'}
      </button>
    </>
  )
}
