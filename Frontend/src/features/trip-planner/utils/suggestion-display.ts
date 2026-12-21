import {
  Building2,
  Factory,
  House,
  Mailbox,
  Map,
  MapPin,
  Milestone,
  Plane,
  TrainFront,
  type LucideIcon,
} from 'lucide-react'
import type { Coordinates } from '@/types/api'
import type { LocationSuggestion, LocationType } from '@/types/location'

interface SuggestionDisplay {
  title: string
  detail: string
  typeLabel: string
  matchLabel: string | null
  Icon: LucideIcon
}

const LOCATION_TYPES: Record<LocationType, { label: string; Icon: LucideIcon }> = {
  address: { label: 'Address', Icon: House },
  airport: { label: 'Airport', Icon: Plane },
  area: { label: 'Area', Icon: Map },
  city: { label: 'City', Icon: Building2 },
  district: { label: 'District', Icon: Map },
  industrial: { label: 'Industrial', Icon: Factory },
  place: { label: 'Place', Icon: MapPin },
  postcode: { label: 'Postcode', Icon: Mailbox },
  state: { label: 'State', Icon: Map },
  station: { label: 'Station', Icon: TrainFront },
  street: { label: 'Street', Icon: Milestone },
}

const REGION_TYPES = new Set<LocationType>(['area', 'city', 'district', 'state'])

function describeRegion({ name, city, district, state, country }: LocationSuggestion): string {
  const parts = [city, district, state, country].filter((part) => part && part !== name)
  return [...new Set(parts)].join(', ')
}

export function describeSuggestion(location: LocationSuggestion): SuggestionDisplay {
  const { name, formatted_address: address, type } = location
  const { label: typeLabel, Icon } = LOCATION_TYPES[type]
  const matchLabel = location.match === 'partial' ? 'Partial' : null
  if (!name) {
    const isKnownAddress = location.city !== null && address.includes(location.city)
    return {
      title: address,
      detail: isKnownAddress ? '' : describeRegion(location),
      typeLabel,
      matchLabel,
      Icon,
    }
  }

  const remainder = address.startsWith(`${name}, `) ? address.slice(name.length + 2) : address
  const detail = REGION_TYPES.has(type) ? describeRegion(location) : remainder
  return { title: name, detail, typeLabel, matchLabel, Icon }
}

export function describeCoordinates({ latitude, longitude }: Coordinates): string {
  return `Latitude ${latitude}, longitude ${longitude}`
}
