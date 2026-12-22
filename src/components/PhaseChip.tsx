import type { Phase } from '../../shared/status'
import type { Edition } from '../../shared/types'
import { phaseLabel } from '../lib/format'

const SYMBOL: Record<Phase, string> = { open: '●', upcoming: '◷', drawing: '⚄', closed: '✕', 'sold-out': '⊘', unknown: '?' }

export default function PhaseChip({ phase, edition }: { phase: Phase; edition?: Edition }) {
  return (
    <span className={`chip chip-${phase}`}>
      <span aria-hidden="true">{SYMBOL[phase]}</span> {phaseLabel(phase, edition)}
    </span>
  )
}
