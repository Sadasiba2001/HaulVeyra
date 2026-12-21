from datetime import UTC, datetime, timedelta
from typing import Any

from src.apps.routing.entities import (
    ProviderRoutes,
    Route,
    RouteGeometry,
    RouteRequest,
    RouteTimingPoint,
    TruckProfile,
)
from src.common.attribution import Attribution
from src.common.geography.countries import COUNTRIES
from src.common.geography.polyline import Coordinate

DEPARTURE_TIME = datetime(2026, 1, 31, 14, tzinfo=UTC)
ENCODED_POLYLINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'


def create_line(latitude: float, point_count: int = 100) -> tuple[Coordinate, ...]:
    return tuple((latitude, -90 + index / 100) for index in range(point_count))


def create_route(coordinates: tuple[Coordinate, ...], **overrides: Any) -> Route:
    values = {
        'geometry': RouteGeometry(ENCODED_POLYLINE, 5, coordinates),
        'distance_meters': 160_934.4,
        'duration_seconds': 7200,
        'departure_time': DEPARTURE_TIME,
        'arrival_time': DEPARTURE_TIME + timedelta(hours=2),
        'timing_points': (
            RouteTimingPoint(0, 0, 0),
            RouteTimingPoint(len(coordinates) - 1, 160_934.4, 7200),
        ),
        'country_codes': frozenset({'USA'}),
    }
    return Route(**(values | overrides))


def create_provider_routes(*routes: Route, provider: str = 'tomtom') -> ProviderRoutes:
    return ProviderRoutes(
        provider, routes, (Attribution('© TomTom', 'https://www.tomtom.com/'),)
    )


def create_route_request(country_code: str = 'US') -> RouteRequest:
    return RouteRequest(
        origin=(41.8781, -87.6298),
        destination=(39.7392, -104.9903),
        departure_time=DEPARTURE_TIME,
        truck=TruckProfile(
            cargo_weight_lb=40_000,
            empty_weight_lb=35_000,
            height_ft=13.5,
            width_ft=8.5,
            length_ft=70.5,
            axle_count=5,
            axle_weight_lb=20_000,
        ),
        countries=(COUNTRIES[country_code],),
    )
