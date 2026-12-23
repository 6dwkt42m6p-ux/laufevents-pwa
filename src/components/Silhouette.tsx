import { courseProfile } from '../data/courses'
import { linePath } from '../lib/elevation'

/** Höhenprofil als Zierleiste am Kartenrand; die Zahlen dazu stehen im Detail. */
export default function Silhouette({ raceId }: { raceId: string }) {
  const profile = courseProfile(raceId)
  if (!profile) return null
  const line = linePath(profile.heights, 300, 24)
  return (
    <svg className="silhouette" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
      <path className="profile-area" d={`${line}V24H0Z`} />
      <path className="profile-line" d={line} />
    </svg>
  )
}
