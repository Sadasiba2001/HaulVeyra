import math
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any

from src.apps.routing.entities import (
    ProviderRoutes,
    Route,
    RouteGeometry,
    RouteRequest,
    RouteTimingPoint,
    ShapingArea,
    TruckProfile,
)
from src.apps.routing.exceptions import LocationNotRoutableError, RouteNotFoundError
from src.common.attribution import Attribution
from src.common.clients import HttpClient, UpstreamRequestRejectedError
from src.common.exceptions import ApplicationError, ExternalServiceError
from src.common.geography.polyline import Coordinate
from src.common.units import feet_to_meters, pounds_to_kilograms

REJECTION_ERRORS: dict[str, type[ApplicationError]] = {
    'MAP_MATCHING_FAILURE': LocationNotRoutableError,
    'NO_ROUTE_FOUND': RouteNotFoundError,
}


class TomTomProvider:
    def __init__(
        self,
        http_client: HttpClient,
        routing_url: str,
        api_key: str,
        get_attribution: Callable[[], Attribution],
    ) -> None:
        self._http_client = http_client
        self._get_attribution = get_attribution
        self._routing_url = routing_url.rstrip('/')
        self._api_key = api_key

    def find_routes(self, request: RouteRequest, route_count: int) -> ProviderRoutes:
        return self._request_routes(
            build_route_url(self._routing_url, request), request, route_count - 1
        )

    def find_route_through(
        self, request: RouteRequest, shaping_area: ShapingArea
    ) -> ProviderRoutes:
        return self._request_routes(
            build_route_url(self._routing_url, request, shaping_area), request, 0
        )

    def _request_routes(
        self, url: str, request: RouteRequest, alternative_count: int
    ) -> ProviderRoutes:
        try:
            payload = self._http_client.get_json(
                url,
                params={
                    'key': self._api_key,
                    'maxAlternatives': alternative_count,
                    'departAt': request.departure_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                    'traffic': 'true',
                    'avoid': 'borderCrossings',
                    'sectionType': ['country', 'travelMode'],
                    'routeRepresentation': 'encodedPolyline',
                    'extendedRouteRepresentation': ['travelTime', 'distance'],
                    **build_vehicle_parameters(request.truck),
                },
            )
        except UpstreamRequestRejectedError as error:
            raise translate_rejection(error) from None
        try:
            routes = tuple(normalize_route(route) for route in payload['routes'])
        except (AttributeError, IndexError, KeyError, RuntimeError, TypeError, ValueError):
            raise ExternalServiceError() from None
        return ProviderRoutes('tomtom', routes, (self._get_attribution(),))


def build_route_url(
    routing_url: str, request: RouteRequest, shaping_area: ShapingArea | None = None
) -> str:
    shaping_locations = (
        [f'circle({format_location(shaping_area.center)},{shaping_area.radius_meters})']
        if shaping_area
        else []
    )
    locations = ':'.join(
        (format_location(request.origin), *shaping_locations, format_location(request.destination))
    )
    return f'{routing_url}/{locations}/json'


def format_location(coordinate: Coordinate) -> str:
    latitude, longitude = coordinate
    return f'{latitude:.6f},{longitude:.6f}'


def build_vehicle_parameters(truck: TruckProfile) -> dict[str, Any]:
    return {
        'travelMode': 'truck',
        'vehicleCommercial': 'true',
        'vehicleWeight': math.ceil(pounds_to_kilograms(truck.total_weight_lb)),
        'vehicleAxleWeight': math.ceil(pounds_to_kilograms(truck.axle_weight_lb)),
        'vehicleNumberOfAxles': truck.axle_count,
        'vehicleHeight': round(feet_to_meters(truck.height_ft), 2),
        'vehicleWidth': round(feet_to_meters(truck.width_ft), 2),
        'vehicleLength': round(feet_to_meters(truck.length_ft), 2),
    }


def translate_rejection(error: UpstreamRequestRejectedError) -> ApplicationError:
    details = error.payload.get('detailedError') if isinstance(error.payload, dict) else None
    code = details.get('code') if isinstance(details, dict) else None
    error_type = REJECTION_ERRORS.get(code)
    return error_type() if error_type else error


def normalize_route(route: Mapping[str, Any]) -> Route:
    summary = route['summary']
    (leg,) = route['legs']
    return Route(
        geometry=RouteGeometry.from_encoded(
            leg['encodedPolyline'], leg['encodedPolylinePrecision']
        ),
        distance_meters=summary['lengthInMeters'],
        duration_seconds=summary['travelTimeInSeconds'],
        departure_time=datetime.fromisoformat(summary['departureTime']).astimezone(UTC),
        arrival_time=datetime.fromisoformat(summary['arrivalTime']).astimezone(UTC),
        timing_points=tuple(
            RouteTimingPoint(
                point_index=point['pointIndex'],
                distance_meters=point['distanceInMeters'],
                elapsed_seconds=point['travelTimeInSeconds'],
            )
            for point in route.get('progress', ())
        ),
        country_codes=frozenset(
            section['countryCode']
            for section in route['sections']
            if section['sectionType'] == 'COUNTRY'
        ),
        has_unclassified_roads=any(
            section['sectionType'] == 'TRAVEL_MODE' and section['travelMode'] != 'truck'
            for section in route['sections']
        ),
    )
