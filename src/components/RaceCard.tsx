import { nextMoment, phase } from '../../shared/status'
import type { Edition, Race } from '../../shared/types'
import { courseOf } from '../data/courses'
import type { AppData } from '../lib/appdata'
import { raceConflicts } from '../lib/data'
import {
  FIELD_LABEL, conflictText, countdown, distanceLabel, feeSummary, followUpText, shortDay,
} from '../lib/format'
import DateBlock from './DateBlock'
import LevelBadge from './LevelBadge'
import PhaseChip from './PhaseChip'
import Silhouette from './Silhouette'
import StarButton from './StarButton'

interface Props {
  race: Race; edition?: Edition; followUp?: Edition; data: AppData
  /** Aus, wenn schon die Gruppenüberschrift den Status nennt. */
  showPhase?: boolean
}

/** Karte für alle Listen: die ganze Fläche führt ins Detail. */
export default function RaceCard({ race, edition, followUp, data, showPhase = true }: Props) {
  const { file, user, now, toggleFavorite } = data
  const next = edition && nextMoment(edition, race, now)
  const fact = next && edition?.[next.field]
  const fees = edition?.fees
  const fee = fees && feeSummary(fees.value, race.tz, now)
  const review = (field: string) => edition?.needsReview?.includes(field)
  const terrain = courseOf(race.id)?.terrain
  return (
    <article className="card race">
      <DateBlock fact={edition?.raceDay} review={review('raceDay')} />
      <div className="race-body">
        <h3><a className="stretched" href={`#/lauf/${encodeURIComponent(race.id)}`}>{race.name}</a></h3>
        <p className="muted">{race.city} · {distanceLabel(race.distance)}{terrain && ` · ${terrain}`}</p>
        {edition?.raceDayNote && <p className="muted">{edition.raceDayNote}</p>}
        {showPhase && <p><PhaseChip phase={edition ? phase(edition, race, now) : 'unknown'} edition={edition} /></p>}
        {next && fact && (
          <p>
            {FIELD_LABEL[next.field]} <strong>{fact.level === 'estimated' && 'ca. '}{countdown(next.when, now)}</strong>
            {' · '}{shortDay(next.when, fact.level)} <LevelBadge fact={fact} review={review(next.field)} />
          </p>
        )}
        {fees && fee && <p className="muted">{fee} <LevelBadge fact={fees} review={review('fees')} /></p>}
        {edition && followUp && <p className="muted">{followUpText(followUp, now)}</p>}
        {edition && raceConflicts(file, user, edition).map((c) => (
          <p key={c.name} className="warning">⚠ {conflictText(c)}</p>
        ))}
      </div>
      <StarButton name={race.name} active={user.favorites.includes(race.id)} onToggle={() => toggleFavorite(race.id)} />
      <Silhouette raceId={race.id} />
    </article>
  )
}
