import type { Fact } from '../../shared/types'
import { levelLabel } from '../lib/format'

/** Ohne `sources` nur Abweichungen: „offiziell“ ist der Normalfall, „ca.“ steht schon im Text. */
export default function LevelBadge({ fact, review, sources }: { fact: Fact<unknown>; review?: boolean; sources?: boolean }) {
  const label = levelLabel(fact, review)
  if (!sources && (label === 'offiziell' || label === 'ca.')) return null
  const kind = { offiziell: 'official', Drittquelle: 'third', 'ca.': 'estimated' }[label] ?? 'review'
  return <span className={`badge badge-${kind}`}>{label}</span>
}
