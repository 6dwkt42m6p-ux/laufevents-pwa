import type { EntryStatus, EventsFile, UserState } from '../../shared/types'

/** Was die Ansichten von App bekommen. */
export interface AppData {
  file: EventsFile
  user: UserState
  hidden: string[]
  now: Date
  toggleFavorite: (raceId: string) => void
  toggleHidden: (raceId: string) => void
  setStatus: (editionId: string, status: EntryStatus | undefined) => void
}
