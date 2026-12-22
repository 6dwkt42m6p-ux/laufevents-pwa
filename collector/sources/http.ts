/** Seite als Text laden. Generischer User-Agent ohne Kontaktdaten, 25 s Zeitlimit, nur Status 200. */
export async function getText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'laufevents-collector/1.0' }, signal: AbortSignal.timeout(25_000) })
  if (res.status !== 200) throw new Error(`Status ${res.status}`)
  return res.text()
}
