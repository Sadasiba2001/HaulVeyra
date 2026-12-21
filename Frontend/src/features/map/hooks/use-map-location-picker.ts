import { useEffect, useEffectEvent } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTripPlanning } from '@/features/trip-planner/hooks/trip-planning-context'
import { useLocationSelection } from '@/features/trip-planner/hooks/use-location-selection'
import { useReverseGeocoding } from '@/features/trip-planner/hooks/use-reverse-geocoding'
import type { TripFormValues } from '@/features/trip-planner/schemas'
import {
  findTripEndsProblem,
  toPointLocation,
  toSelectedLocation,
} from '@/features/trip-planner/utils/location'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import type { TripEnd } from '@/types/location'

const SETTLE_MS = 300

export function useMapLocationPicker() {
  const { control } = useFormContext<TripFormValues>()
  const [origin, destination] = useWatch({ control, name: ['origin', 'destination'] })
  const { isAnalyzing } = useTripPlanning()
  const { changeLocation } = useLocationSelection()
  const { pickingEnd, point, moveMarker, close } = useLocationPickerStore()

  const settledPoint = useDebouncedValue(point, SETTLE_MS)
  const isSettled = settledPoint === point
  const { data, error, isFetching, refetch } = useReverseGeocoding(isSettled ? point : null)
  const found = point && isSettled && data ? toSelectedLocation(toPointLocation(data)) : null
  const movedEnd = point?.source === 'marker' ? point.end : null
  const moveProblem =
    movedEnd && found ? findTripEndsProblem({ origin, destination, [movedEnd]: found }) : null

  const applyMove = useEffectEvent(() => {
    if (movedEnd && found) changeLocation(movedEnd, found)
  })
  const canApplyMove = movedEnd !== null && found !== null && !moveProblem && !isAnalyzing

  useEffect(() => {
    if (canApplyMove) applyMove()
  }, [canApplyMove])

  return {
    ends: { origin, destination },
    pickingEnd,
    point,
    found,
    addressDistanceMeters: found ? (data?.nearest_address?.distance_meters ?? null) : null,
    error: isSettled && !isFetching ? error : null,
    moveProblem,
    isAnalyzing,
    canMove: (end: TripEnd) => !isAnalyzing && (movedEnd === null || movedEnd === end),
    moveMarker,
    retry: () => void refetch(),
    choose: (end: TripEnd) => {
      if (found) changeLocation(end, found)
    },
    close,
  }
}

export type MapLocationPicker = ReturnType<typeof useMapLocationPicker>
