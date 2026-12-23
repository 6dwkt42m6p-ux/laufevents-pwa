import type { Race } from '../../shared/types'
import { courseOf, courseProfile, kilometres } from '../data/courses'
import ElevationProfile from './ElevationProfile'
import ExternalLink from './ExternalLink'

const BASIS = {
  official: 'Höhen vom Veranstalter, dazwischen geradlinig verbunden.',
  model: 'Höhen aus einem Geländemodell berechnet und geglättet. Kurze Rampen und Brücken können fehlen.',
  track: 'Höhen aus der Streckendatei, geglättet. Kurze Rampen und Brücken können fehlen.',
}

export default function CourseCard({ race }: { race: Race }) {
  const course = courseOf(race.id)
  const profile = courseProfile(race.id)
  if (!course) return null
  return (
    <section className="card course">
      <div className="card-head">
        <h2>Strecke</h2>
        <span className="chip">{course.terrain}</span>
      </div>
      <p className="lead">{course.summary}</p>
      {course.notice && <p className="notice">{course.notice}</p>}
      {profile && (
        <ElevationProfile name={race.name} length={kilometres(race.distance)} heights={profile.heights} marks={course.marks} />
      )}
      <ul className="bullets">{course.points.map((text) => <li key={text}>{text}</li>)}</ul>
      <p className="fineprint">
        {profile ? `Profil: Strecke ${profile.year}. ${BASIS[profile.basis]}` : 'Kein Höhenprofil: Streckendaten waren nicht zu finden.'}
        <br />
        Quellen:{' '}
        {profile && !course.sources.some((s) => s.url === profile.source) && (
          <><ExternalLink url={profile.source}>Streckendaten</ExternalLink>{' · '}</>
        )}
        {course.sources.map((s, i) => (
          <span key={s.url}>{i > 0 && ' · '}<ExternalLink url={s.url}>{s.label}</ExternalLink></span>
        ))}
      </p>
    </section>
  )
}
