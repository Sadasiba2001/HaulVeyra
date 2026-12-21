import { describe, expect, it } from 'vitest'
import { readCoordinates } from '../utils/coordinates'

describe('readCoordinates', () => {
  it.each([
    ['20.2961, 85.8245', 20.2961, 85.8245],
    ['20.2961,85.8245', 20.2961, 85.8245],
    ['41.87, -87.62', 41.87, -87.62],
    ['-33.9, +18.4', -33.9, 18.4],
    ['41.87° N, 87.62° W', 41.87, -87.62],
  ])('reads "%s"', (text, latitude, longitude) => {
    expect(readCoordinates(text)).toEqual({ status: 'valid', coordinates: { latitude, longitude } })
  })

  it.each(['91, 20', '20, 181', '20.29, ', '20.2.9, 85', '1, 2, 3'])(
    'explains the malformed coordinates "%s"',
    (text) => {
      expect(readCoordinates(text)).toMatchObject({
        status: 'incomplete',
        message: expect.stringContaining('latitude, then longitude') as string,
      })
    },
  )

  it.each(['Puri', '751001', '100 Main St, Chicago', 'Sector 5, Noida', ''])(
    'treats "%s" as a normal search',
    (text) => {
      expect(readCoordinates(text)).toEqual({ status: 'none' })
    },
  )
})
