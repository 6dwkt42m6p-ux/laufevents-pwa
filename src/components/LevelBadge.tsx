import type { Fact } from '../../shared/types'
import { levelLabel } from '../lib/format'

/** Nennt nur Abweichungen: „offiziell“ ist der Normalfall, „ca.“ steht schon im Text. */
export default function LevelBadge({ fact, review }: { fact: Fact<unknown>; review?: boolean }) {
  const label = levelLabel(fact, review)
  if (label === 'offiziell' || label === 'ca.') return null
  return <span className={`badge${label === 'prüfen' ? ' badge-review' : ''}`}>{label}</span>
}
