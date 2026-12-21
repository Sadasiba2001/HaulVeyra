from math import asin, cos, radians, sin, sqrt

from src.common.geography.polyline import Coordinate

EARTH_RADIUS_METERS = 6_371_008.8


def calculate_distance_meters(start: Coordinate, end: Coordinate) -> float:
    start_latitude, start_longitude = map(radians, start)
    end_latitude, end_longitude = map(radians, end)
    haversine = (
        sin((end_latitude - start_latitude) / 2) ** 2
        + cos(start_latitude)
        * cos(end_latitude)
        * sin((end_longitude - start_longitude) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_METERS * asin(sqrt(min(1.0, haversine)))
