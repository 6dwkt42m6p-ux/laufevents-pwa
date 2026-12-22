import { nextMoment, phase } from '../../shared/status'
import type { Edition, Race } from '../../shared/types'
import type { AppData } from '../lib/appdata'
import { raceConflicts } from '../lib/data'
import {
  FIELD_LABEL, conflictText, countdown, distanceLabel, feeSummary, followUpText, formatDay, shortDay,
} from '../lib/format'
import LevelBadge from './LevelBadge'
import PhaseChip from './PhaseChip'
import StarButton from './StarButton'

interface Props { race: Race; edition?: Edition; followUp?: Edition; data: AppData }

/** Knappe Karte für Listen: die ganze Fläche führt ins Detail. */
export default function CompactCard({ race, edition, followUp, data }: Props) {
  const { file, user, now, toggleFavorite } = data
  const state = edition ? phase(edition, race, now) : 'unknown'
  const next = edition && nextMoment(edition, race, now)
  const fact = next && edition?.[next.field]
  const fees = edition?.fees
  const fee = fees && feeSummary(fees.value, race.tz, now)
  const review = (field: string) => edition?.needsReview?.includes(field)
  return (
    <article className="card compact">
      <div className="card-head">
        <div className="card-title">
          <h3><a className="stretched" href={`#/lauf/${encodeURIComponent(race.id)}`}>{race.name}</a></h3>
          <p className="muted">
            {edition?.raceDay && <>{formatDay(edition.raceDay.value, edition.raceDay.level)} · </>}
            {distanceLabel(race.distance)}{' '}
            {edition?.raceDay && <LevelBadge fact={edition.raceDay} review={review('raceDay')} />}
          </p>
        </div>
        <StarButton name={race.name} active={user.favorites.includes(race.id)} onToggle={() => toggleFavorite(race.id)} />
      </div>
      {edition?.raceDayNote && <p className="line">{edition.raceDayNote}</p>}
      <p className="line">
        <PhaseChip phase={state} edition={edition} />
        {fees && fee && <span>{fee} <LevelBadge fact={fees} review={review('fees')} /></span>}
      </p>
      {next && fact && (
        <p className="line">
          <span>
            {FIELD_LABEL[next.field]} <strong>{fact.level === 'estimated' && 'ca. '}{countdown(next.when, now)}</strong>
            {' · '}{shortDay(next.when, fact.level)} <LevelBadge fact={fact} review={review(next.field)} />
          </span>
        </p>
      )}
      {edition && followUp && <p className="line">{followUpText(edition, state, followUp, now)}</p>}
      {edition && raceConflicts(file, user, edition).map((c) => (
        <p key={c.name} className="warning">⚠ {conflictText(c)}</p>
      ))}
    </article>
  )
}
