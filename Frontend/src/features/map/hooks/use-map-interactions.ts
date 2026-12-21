import { useEffect } from 'react'
import type { Map as MapInstance, MapMouseEvent, Point } from 'maplibre-gl'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { CHECKPOINT_HIT_LAYERS, ROUTE_HIT_LAYER } from '../layers/trip-layers'

const CHECKPOINT_REACH_PX = 10

function findFeature(map: MapInstance, { x, y }: Point) {
  const reach = CHECKPOINT_REACH_PX
  const [checkpoint] = map.queryRenderedFeatures(
    [
      [x - reach, y - reach],
      [x + reach, y + reach],
    ],
    { layers: CHECKPOINT_HIT_LAYERS },
  )
  if (checkpoint) return checkpoint

  const { selectedRouteId } = useWorkspaceStore.getState()
  const routes = map.queryRenderedFeatures([x, y], { layers: [ROUTE_HIT_LAYER] })
  return routes.find(({ properties }) => properties.routeId === selectedRouteId) ?? routes[0]
}

export function useMapInteractions(map: MapInstance) {
  useEffect(() => {
    const { hoverRoute, selectCheckpoint, selectRoute } = useWorkspaceStore.getState()
    const canvas = map.getCanvas()

    const handleClick = ({ point }: MapMouseEvent) => {
      const feature = findFeature(map, point)
      if (!feature) return
      const { id, routeId } = feature.properties as { id: string; routeId: string }
      if (CHECKPOINT_HIT_LAYERS.includes(feature.layer.id)) selectCheckpoint(routeId, id)
      else selectRoute(routeId)
    }

    const handleMove = ({ point }: MapMouseEvent) => {
      const feature = map.isMoving() ? undefined : findFeature(map, point)
      canvas.style.cursor = feature ? 'pointer' : ''
      hoverRoute((feature?.properties.routeId as string | undefined) ?? null)
    }

    const handleLeave = () => hoverRoute(null)

    map.on('click', handleClick)
    map.on('mousemove', handleMove)
    map.on('mouseout', handleLeave)
    return () => {
      map.off('click', handleClick)
      map.off('mousemove', handleMove)
      map.off('mouseout', handleLeave)
    }
  }, [map])
}
