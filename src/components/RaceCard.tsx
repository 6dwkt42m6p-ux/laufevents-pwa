import { nextMoment, phase } from '../../shared/status'
import type { Edition, Race } from '../../shared/types'
import { raceConflicts } from '../lib/data'
import { FIELD_LABEL, conflictText, countdown, countryName, distanceLabel, feeSummary, formatDay, formatWhen } from '../lib/format'
import type { AppData } from '../lib/appdata'
import LevelBadge from './LevelBadge'
import PhaseChip from './PhaseChip'
import StarButton from './StarButton'

export default function RaceCard({ race, edition, data }: { race: Race; edition?: Edition; data: AppData }) {
  const { file, user, now, toggleFavorite } = data
  const next = edition && nextMoment(edition, race, now)
  const fact = next && edition?.[next.field]
  const fee = edition?.fees && feeSummary(edition.fees.value, race.tz, now)
  const review = (field: string) => edition?.needsReview?.includes(field)
  return (
    <article className="card">
      <div className="card-head">
        <h3>
          <a className="card-link" href={`#/lauf/${encodeURIComponent(race.id)}`}>{race.name}</a>
        </h3>
        <StarButton name={race.name} active={user.favorites.includes(race.id)} onToggle={() => toggleFavorite(race.id)} />
      </div>
      <p className="muted">{race.city}, {countryName(race.country)} · {distanceLabel(race.distance)}</p>
      <PhaseChip phase={edition ? phase(edition, race, now) : 'unknown'} edition={edition} />
      <dl className="facts">
        {edition?.raceDay && (
          <div>
            <dt>Lauftag</dt>
            <dd>{formatDay(edition.raceDay.value, edition.raceDay.level)} <LevelBadge fact={edition.raceDay} review={review('raceDay')} /></dd>
            {edition.raceDayNote && <dd>{edition.raceDayNote}</dd>}
          </div>
        )}
        {next && fact && (
          <div className="next">
            <dt>{FIELD_LABEL[next.field]}</dt>
            <dd>
              <strong>{fact.level === 'estimated' && 'ca. '}{countdown(next.when, now)}</strong>
              <span>{formatWhen(next.when, fact.level)} <LevelBadge fact={fact} review={review(next.field)} /></span>
            </dd>
          </div>
        )}
        {fee && edition?.fees && (
          <div>
            <dt>Gebühr</dt>
            <dd>{fee} <LevelBadge fact={edition.fees} review={review('fees')} /></dd>
          </div>
        )}
      </dl>
      {edition && raceConflicts(file, user, edition).map((c) => (
        <p key={c.name} className="warning">⚠ {conflictText(c)}</p>
      ))}
    </article>
  )
}
