import type { Checkpoint } from '@/types/trip-plan'
import type { Position } from '@/types/weather-timeline'
import { getPositionAt } from './route-path'
import type { MapRoute } from './trip-features'

export interface CorridorPiece {
  routeId: string
  checkpointIndex: number
  startFraction: number
  endFraction: number
}

export interface CorridorMesh {
  origin: [x: number, y: number]
  coordinates: Float32Array
  pieces: CorridorPiece[]
}

function projectMercator([longitude, latitude]: Position): [x: number, y: number] {
  const radians = (latitude * Math.PI) / 180
  return [
    (longitude + 180) / 360,
    (1 - Math.log(Math.tan(radians / 2 + Math.PI / 4)) / Math.PI) / 2,
  ]
}

export function listCheckpoints(mapRoutes: MapRoute[]): Checkpoint[] {
  return mapRoutes.flatMap(({ route }) => route.checkpoints)
}

export function createCorridorMesh(mapRoutes: MapRoute[], pieceMiles: number): CorridorMesh {
  const pieces: CorridorPiece[] = []
  const corners: number[] = []
  const firstCheckpoint = mapRoutes[0]?.route.checkpoints[0]
  const origin = projectMercator(
    firstCheckpoint ? [firstCheckpoint.longitude, firstCheckpoint.latitude] : [0, 0],
  )
  let checkpointOffset = 0

  for (const { route, path } of mapRoutes) {
    const { checkpoints, id: routeId } = route
    for (let index = 0; path && index < checkpoints.length - 1; index++) {
      const startMile = checkpoints[index]?.distance_miles ?? 0
      const length = (checkpoints[index + 1]?.distance_miles ?? startMile) - startMile
      const count = Math.max(1, Math.ceil(length / pieceMiles))
      let start = projectMercator(getPositionAt(path, startMile))

      for (let step = 0; step < count; step++) {
        const endFraction = (step + 1) / count
        const end = projectMercator(getPositionAt(path, startMile + length * endFraction))
        corners.push(
          start[0] - origin[0],
          start[1] - origin[1],
          end[0] - origin[0],
          end[1] - origin[1],
        )
        pieces.push({
          routeId,
          checkpointIndex: checkpointOffset + index,
          startFraction: step / count,
          endFraction,
        })
        start = end
      }
    }
    checkpointOffset += checkpoints.length
  }

  return { origin, coordinates: Float32Array.from(corners), pieces }
}
