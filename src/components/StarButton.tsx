export default function StarButton({ name, active, onToggle }: { name: string; active: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="star" aria-pressed={active} aria-label={`Favorit: ${name}`} onClick={onToggle}>
      {active ? '★' : '☆'}
    </button>
  )
}
