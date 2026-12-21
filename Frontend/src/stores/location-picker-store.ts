import { create } from 'zustand'
import type { Coordinates } from '@/types/api'
import type { TripEnd } from '@/types/location'

export interface MapPoint extends Coordinates {
  source: 'map' | 'marker' | 'device'
  end: TripEnd | null
  accuracyMeters: number | null
}

interface LocationPickerState {
  pickingEnd: TripEnd | null
  point: MapPoint | null
  startPicking: (end: TripEnd) => void
  choosePoint: (coordinates: Coordinates) => void
  moveMarker: (end: TripEnd, coordinates: Coordinates) => void
  showDevicePosition: (
    end: TripEnd | null,
    coordinates: Coordinates,
    accuracyMeters: number,
  ) => void
  close: () => void
}

const CLOSED = { pickingEnd: null, point: null }

export function isChoosingForPanel({ pickingEnd, point }: LocationPickerState): boolean {
  return pickingEnd !== null || (point?.source === 'device' && point.end !== null)
}

export const useLocationPickerStore = create<LocationPickerState>()((set) => ({
  ...CLOSED,
  startPicking: (pickingEnd) => set({ pickingEnd, point: null }),
  choosePoint: ({ latitude, longitude }) =>
    set(({ pickingEnd }) => ({
      point: { latitude, longitude, source: 'map', end: pickingEnd, accuracyMeters: null },
    })),
  moveMarker: (end, { latitude, longitude }) =>
    set({
      pickingEnd: null,
      point: { latitude, longitude, source: 'marker', end, accuracyMeters: null },
    }),
  showDevicePosition: (end, { latitude, longitude }, accuracyMeters) =>
    set({
      pickingEnd: null,
      point: { latitude, longitude, source: 'device', end, accuracyMeters },
    }),
  close: () => set(CLOSED),
}))
