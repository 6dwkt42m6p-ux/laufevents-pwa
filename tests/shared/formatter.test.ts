import { expect, it, vi } from 'vitest'
import { dayIn, germanTime, localIso } from '../../shared/time'

it('baut je Zeitzone nur einmal ein Intl.DateTimeFormat (CPU-Grenze im Worker)', () => {
  const run = () => {
    localIso('2027-04-01', 10, 0, 'Pacific/Auckland')
    dayIn('2027-04-01T10:00:00+02:00', 'Pacific/Auckland')
    germanTime('2027-04-01T10:00:00+02:00')
  }
  run()
  const built = vi.spyOn(Intl, 'DateTimeFormat')
  run()
  expect(built).not.toHaveBeenCalled()
  built.mockRestore()
})
