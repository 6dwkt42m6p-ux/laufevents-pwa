export type Level = 'official' | 'third-party' | 'estimated'
/** 'YYYY-MM-DD' = nur Datum bekannt; sonst ISO-Zeitpunkt mit Offset oder Z. */
export type When = string
export interface Fact<T> { value: T; source: string; level: Level; checkedAt: string; conflict?: boolean }
export type Distance = 'HM' | 'M'
export type Mode = 'lottery' | 'first-come' | 'qualification'
export interface FeeTier { amount: number; currency: string; until?: When; note?: string }
export interface Alternative { kind: 'charity' | 'travel' | 'waitlist' | 'qualifying' | 'resale'; text: string; url?: string }
export interface Race {
  id: string; name: string; city: string; country: string; tz: string; distance: Distance
  series?: 'major' | 'superhalfs' | 'superhalfs-europa'; url: string
  alternatives: Alternative[]; checklist: string[]
}
export type WhenField = 'opens' | 'closes' | 'draw' | 'paymentDue'
export interface Edition {
  id: string; raceId: string; year: number
  raceDay?: Fact<string>; mode?: Fact<Mode>
  /** Kurzer Zusatz zum Lauftag, z. B. bei zwei Lauftagen. */
  raceDayNote?: string
  opens?: Fact<When>; closes?: Fact<When>; draw?: Fact<When>; paymentDue?: Fact<When>
  fees?: Fact<FeeTier[]>; soldOut?: Fact<boolean>; needsReview?: string[]
}
export interface SourceStatus { id: string; url: string; ok: boolean; checkedAt: string; error?: string
  /** Seite kam an, aber eine Regel traf nicht. */
  reachable?: boolean
}
export interface EventsFile { version: 1; generatedAt: string; races: Race[]; editions: Edition[]; sources: SourceStatus[] }
export type EntryStatus = 'applied' | 'accepted' | 'rejected'
export interface UserState { favorites: string[]; status: Record<string, EntryStatus> }
