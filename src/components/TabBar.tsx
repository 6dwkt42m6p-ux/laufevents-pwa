// 24er-Raster, Linien in Textfarbe.
const TABS = [
  { view: 'now', hash: '#/', label: 'Jetzt', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2' },
  { view: 'all', hash: '#/alle', label: 'Alle Läufe', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { view: 'mine', hash: '#/meine', label: 'Meine', icon: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z' },
  { view: 'settings', hash: '#/einstellungen', label: 'Einstellungen',
    icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z' },
]

export default function TabBar({ active }: { active: string }) {
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <a key={t.view} href={t.hash} aria-current={active === t.view ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={t.icon} />
          </svg>
          {t.label}
        </a>
      ))}
    </nav>
  )
}
