import type { Phase } from '../../shared/status'
import { PHASE_LABEL } from '../lib/format'

const SYMBOL: Record<Phase, string> = { open: '●', upcoming: '◷', drawing: '⚄', closed: '✕', 'sold-out': '⊘', unknown: '?' }

export default function PhaseChip({ phase }: { phase: Phase }) {
  return (
    <span className={`chip chip-${phase}`}>
      <span aria-hidden="true">{SYMBOL[phase]}</span> {PHASE_LABEL[phase]}
    </span>
  )
}
