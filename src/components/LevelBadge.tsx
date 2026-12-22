import type { Fact } from '../../shared/types'
import { levelLabel } from '../lib/format'

export default function LevelBadge({ fact, review }: { fact: Fact<unknown>; review?: boolean }) {
  const label = levelLabel(fact, review)
  const kind = { offiziell: 'official', Drittquelle: 'third', 'ca.': 'estimated' }[label] ?? 'review'
  return <span className={`badge badge-${kind}`}>{label}</span>
}
