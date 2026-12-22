const TABS = [
  { view: 'now', hash: '#/', icon: '◷', label: 'Jetzt' },
  { view: 'all', hash: '#/alle', icon: '☰', label: 'Alle Läufe' },
  { view: 'mine', hash: '#/meine', icon: '★', label: 'Meine' },
  { view: 'settings', hash: '#/einstellungen', icon: '⚙', label: 'Einstellungen' },
]

export default function TabBar({ active }: { active: string }) {
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <a key={t.view} href={t.hash} aria-current={active === t.view ? 'page' : undefined}>
          <span aria-hidden="true">{t.icon}</span>
          {t.label}
        </a>
      ))}
    </nav>
  )
}
