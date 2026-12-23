import type { Fact } from '../../shared/types'
import { formatDay, monthShort } from '../lib/format'
import LevelBadge from './LevelBadge'

/** Lauftag als Kalenderblatt; Vorleseprogramme bekommen das volle Datum. */
export default function DateBlock({ fact, review }: { fact?: Fact<string>; review?: boolean }) {
  if (!fact) return <div className="date"><span className="date-month">Datum offen</span></div>
  const day = fact.value
  return (
    <div className="date">
      <time dateTime={day}>
        <span className="sr-only">{formatDay(day, fact.level)}</span>
        <span aria-hidden="true">
          <span className="date-month">{fact.level === 'estimated' && 'ca. '}{monthShort(day)}</span>
          <span className="date-day">{Number(day.slice(8, 10))}</span>
          <span className="date-year">{day.slice(0, 4)}</span>
        </span>
      </time>
      <LevelBadge fact={fact} review={review} />
    </div>
  )
}
