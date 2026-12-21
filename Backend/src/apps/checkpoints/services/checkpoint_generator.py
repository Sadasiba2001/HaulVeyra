from bisect import bisect_left
from collections.abc import Sequence
from datetime import timedelta
from itertools import accumulate, count, pairwise, takewhile
from math import isfinite

from src.apps.checkpoints.entities import Checkpoint
from src.apps.checkpoints.exceptions import InvalidRouteGeometryError, UnsupportedIntervalError
from src.apps.checkpoints.services.route_timeline import RouteTimeline
from src.apps.routing.entities import Route
from src.common.geography.distance import calculate_distance_meters
from src.common.geography.polyline import Coordinate
from src.common.units import METERS_PER_MILE, meters_to_miles

SUPPORTED_INTERVALS_MILES = (10, 25, 50)
DEFAULT_INTERVAL_MILES = 25
MINIMUM_FINAL_GAP_MILES = 0.1
COORDINATE_DECIMAL_PLACES = 6


def generate_checkpoints(
    route: Route, route_id: str, interval_miles: int = DEFAULT_INTERVAL_MILES
) -> tuple[Checkpoint, ...]:
    if interval_miles not in SUPPORTED_INTERVALS_MILES:
        raise UnsupportedIntervalError()

    coordinates = route.geometry.coordinates
    point_distances = measure_point_distances(route)
    timeline = RouteTimeline(route, point_distances)
    checkpoints = []
    for sequence, distance in enumerate(
        get_checkpoint_distances(route.distance_meters, interval_miles), start=1
    ):
        latitude, longitude = locate(distance, coordinates, point_distances)
        elapsed_seconds, timing_method = timeline.get_elapsed_seconds(distance)
        checkpoints.append(
            Checkpoint(
                id=build_checkpoint_id(route_id, sequence),
                sequence=sequence,
                latitude=round(latitude, COORDINATE_DECIMAL_PLACES),
                longitude=round(longitude, COORDINATE_DECIMAL_PLACES),
                distance_miles=round(meters_to_miles(distance), 2),
                arrival_time=route.departure_time + timedelta(seconds=round(elapsed_seconds)),
                elapsed_seconds=round(elapsed_seconds),
                timing_method=timing_method,
            )
        )
    return tuple(checkpoints)


def build_checkpoint_id(route_id: str, sequence: int) -> str:
    return f'{route_id}-checkpoint-{sequence}'


def measure_point_distances(route: Route) -> tuple[float, ...]:
    coordinates = route.geometry.coordinates
    if not all(is_valid_coordinate(coordinate) for coordinate in coordinates):
        raise InvalidRouteGeometryError()
    distances = tuple(
        accumulate(
            (calculate_distance_meters(start, end) for start, end in pairwise(coordinates)),
            initial=0.0,
        )
    )
    if distances[-1] <= 0 or not (isfinite(route.distance_meters) and route.distance_meters > 0):
        raise InvalidRouteGeometryError()
    scale = route.distance_meters / distances[-1]
    return (*(distance * scale for distance in distances[:-1]), route.distance_meters)


def is_valid_coordinate(coordinate: Coordinate) -> bool:
    latitude, longitude = coordinate
    return -90 <= latitude <= 90 and -180 <= longitude <= 180


def get_checkpoint_distances(total_meters: float, interval_miles: int) -> tuple[float, ...]:
    interval_meters = interval_miles * METERS_PER_MILE
    last_regular_distance = total_meters - MINIMUM_FINAL_GAP_MILES * METERS_PER_MILE
    regular_distances = takewhile(
        lambda distance: distance < last_regular_distance,
        (step * interval_meters for step in count(1)),
    )
    return (0.0, *regular_distances, total_meters)


def locate(
    distance: float, coordinates: Sequence[Coordinate], point_distances: Sequence[float]
) -> Coordinate:
    end_index = bisect_left(point_distances, distance)
    if point_distances[end_index] == distance:
        return coordinates[end_index]
    start_distance, end_distance = point_distances[end_index - 1 : end_index + 1]
    fraction = (distance - start_distance) / (end_distance - start_distance)
    (start_latitude, start_longitude), (end_latitude, end_longitude) = coordinates[
        end_index - 1 : end_index + 1
    ]
    return (
        start_latitude + fraction * (end_latitude - start_latitude),
        start_longitude + fraction * (end_longitude - start_longitude),
    )
