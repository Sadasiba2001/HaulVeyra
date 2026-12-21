import { useMutation } from '@tanstack/react-query'
import { requestPosition } from '@/lib/geolocation'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { useMapStore } from '@/stores/map-store'
import type { TripEnd } from '@/types/location'

const STREET_ZOOM = 14

export function useCurrentLocation(end: TripEnd | null) {
  const showDevicePosition = useLocationPickerStore((state) => state.showDevicePosition)
  const moveCamera = useMapStore((state) => state.moveCamera)

  const { mutate, isPending, error } = useMutation({
    gcTime: 0,
    mutationFn: requestPosition,
    onSuccess: ({ coords: { latitude, longitude, accuracy } }) => {
      showDevicePosition(end, { latitude, longitude }, accuracy)
      moveCamera({ center: { latitude, longitude }, zoom: STREET_ZOOM })
    },
  })

  return { locate: () => mutate(), isLocating: isPending, problem: error?.message }
}
