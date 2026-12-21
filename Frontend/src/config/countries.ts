export const COUNTRY_CODES = ['US', 'IN'] as const

export type CountryCode = (typeof COUNTRY_CODES)[number]

export type MapBounds = [west: number, south: number, east: number, north: number]

export interface Country {
  code: CountryCode
  name: string
  nameInText: string
  mapBounds: MapBounds
  timeZones: { id: string; label: string }[]
}

export const COUNTRIES: Record<CountryCode, Country> = {
  US: {
    code: 'US',
    name: 'United States',
    nameInText: 'the United States',
    mapBounds: [-125, 24, -66.5, 49.8],
    timeZones: [
      { id: 'America/New_York', label: 'Eastern' },
      { id: 'America/Chicago', label: 'Central' },
      { id: 'America/Denver', label: 'Mountain' },
      { id: 'America/Phoenix', label: 'Arizona' },
      { id: 'America/Los_Angeles', label: 'Pacific' },
      { id: 'America/Anchorage', label: 'Alaska' },
      { id: 'Pacific/Honolulu', label: 'Hawaii' },
    ],
  },
  IN: {
    code: 'IN',
    name: 'India',
    nameInText: 'India',
    mapBounds: [68, 6.5, 97.5, 37.2],
    timeZones: [{ id: 'Asia/Kolkata', label: 'India' }],
  },
}

export function findCountry(code: string | null): Country | undefined {
  return Object.values(COUNTRIES).find((country) => country.code === code)
}
