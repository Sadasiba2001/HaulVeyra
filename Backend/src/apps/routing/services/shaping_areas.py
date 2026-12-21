from math import cos, hypot, radians

from src.apps.routing.entities import Route, ShapingArea
from src.common.geography.distance import calculate_distance_meters

OFFSET_RATIOS = (0.1, 0.3)
RADIUS_RATIO = 0.05
MINIMUM_RADIUS_METERS = 5_000
MAXIMUM_RADIUS_METERS = 50_000


def create_shaping_areas(route: Route) -> tuple[ShapingArea, ...]:
    coordinates = route.geometry.coordinates
    (start_latitude, start_longitude), (end_latitude, end_longitude) = (
        coordinates[0],
        coordinates[-1],
    )
    middle_latitude, middle_longitude = coordinates[len(coordinates) // 2]
    longitude_scale = cos(radians((start_latitude + end_latitude) / 2))
    northward = end_latitude - start_latitude
    eastward = (end_longitude - start_longitude) * longitude_scale
    if hypot(northward, eastward) == 0:
        return ()

    trip_length_meters = calculate_distance_meters(coordinates[0], coordinates[-1])
    radius_meters = round(
        min(
            MAXIMUM_RADIUS_METERS,
            max(MINIMUM_RADIUS_METERS, trip_length_meters * RADIUS_RATIO),
        )
    )
    return tuple(
        ShapingArea(
            center=(
                middle_latitude + side * ratio * eastward,
                middle_longitude - side * ratio * northward / longitude_scale,
            ),
            radius_meters=radius_meters,
        )
        for ratio in OFFSET_RATIOS
        for side in (1, -1)
    )
