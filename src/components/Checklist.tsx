import { useState } from 'react'
import { loadChecked, saveChecked } from '../lib/storage'

/** Abhakliste der Anmeldehilfe; id ist die Ausgabe, damit sie im nächsten Jahr leer beginnt. */
export default function Checklist({ id, items }: { id: string; items: string[] }) {
  const [checked, setChecked] = useState(() => loadChecked(id))
  const toggle = (item: string) => {
    const next = checked.includes(item) ? checked.filter((x) => x !== item) : [...checked, item]
    setChecked(next)
    saveChecked(id, next)
  }
  return (
    <ul className="checklist">
      {items.map((item) => (
        <li key={item}>
          <label className="check"><input type="checkbox" checked={checked.includes(item)} onChange={() => toggle(item)} />{item}</label>
        </li>
      ))}
    </ul>
  )
}
