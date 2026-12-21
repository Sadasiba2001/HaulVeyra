import { useEffect, useRef } from 'react'
import type { GeoJSONSource, Map as MapInstance } from 'maplibre-gl'
import type { RiskLevel } from '@/types/risk'
import type { Checkpoint } from '@/types/trip-plan'
import type { WeatherReading } from '@/types/weather'
import { TRIP_SOURCES } from '../layers/trip-layers'

export function useCheckpointRisk(
  map: MapInstance,
  checkpoints: Checkpoint[],
  readings: WeatherReading[],
) {
  const shownRef = useRef<{ checkpoints: Checkpoint[]; risks: (RiskLevel | undefined)[] }>(null)

  useEffect(() => {
    if (shownRef.current?.checkpoints !== checkpoints) {
      shownRef.current = { checkpoints, risks: [] }
    }

    const { risks } = shownRef.current
    const changes = checkpoints.flatMap(({ id }, index) => {
      const risk = readings[index]?.risk_level ?? 'unknown'
      if (risks[index] === risk) return []
      risks[index] = risk
      return [{ id, risk }]
    })
    if (changes.length === 0) return

    for (const { id, risk } of changes) {
      map.setFeatureState({ source: TRIP_SOURCES.segments, id }, { risk })
    }
    void map.getSource<GeoJSONSource>(TRIP_SOURCES.checkpoints)?.updateData({
      update: changes.map(({ id, risk }) => ({
        id,
        addOrUpdateProperties: [{ key: 'risk', value: risk }],
      })),
    })
  }, [map, checkpoints, readings])
}
