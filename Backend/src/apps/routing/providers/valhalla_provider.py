from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta
from typing import Any

from src.apps.routing.entities import (
    ProviderRoutes,
    Route,
    RouteGeometry,
    RouteRequest,
    RouteTimingPoint,
    TruckProfile,
)
from src.apps.routing.exceptions import LocationNotRoutableError, RouteNotFoundError
from src.common.attribution import OPENSTREETMAP_ATTRIBUTION, Attribution
from src.common.clients import HttpClient, UpstreamRequestRejectedError
from src.common.exceptions import ApplicationError, ExternalServiceError
from src.common.geography.polyline import decode_polyline
from src.common.units import feet_to_meters, pounds_to_metric_tons

VALHALLA_ATTRIBUTION = Attribution('Routing by Valhalla', 'https://valhalla.openstreetmap.de/')
VALHALLA_NOTICE = 'Travel times do not account for traffic at the departure time.'
POLYLINE_PRECISION = 6
MAXIMUM_BORDER_CROSSING_COST = 43_200
REJECTION_ERRORS: dict[str, type[ApplicationError]] = {
    'NoSegment': LocationNotRoutableError,
    'NoRoute': RouteNotFoundError,
}


class ValhallaProvider:
    def __init__(self, http_client: HttpClient, routing_url: str, client_id: str) -> None:
        self._http_client = http_client
        self._routing_url = routing_url
        self._client_id = client_id

    def find_routes(self, request: RouteRequest, route_count: int) -> ProviderRoutes:
        try:
            payload = self._http_client.post_json(
                self._routing_url,
                json_body=build_request_body(request, route_count),
                headers={'X-Client-Id': self._client_id},
                is_safe_to_retry=True,
            )
        except UpstreamRequestRejectedError as error:
            raise translate_rejection(error) from None
        try:
            routes = tuple(
                normalize_route(route, request.departure_time) for route in payload['routes']
            )
        except (AttributeError, IndexError, KeyError, RuntimeError, TypeError, ValueError):
            raise ExternalServiceError() from None
        return ProviderRoutes(
            provider='valhalla',
            routes=routes,
            attributions=(VALHALLA_ATTRIBUTION, OPENSTREETMAP_ATTRIBUTION),
            notices=(VALHALLA_NOTICE,),
        )


def build_request_body(request: RouteRequest, route_count: int) -> dict[str, Any]:
    return {
        'locations': [
            {'lat': latitude, 'lon': longitude}
            for latitude, longitude in (request.origin, request.destination)
        ],
        'costing': 'truck',
        'costing_options': {'truck': build_truck_options(request.truck)},
        'alternates': route_count - 1,
        'format': 'osrm',
    }


def build_truck_options(truck: TruckProfile) -> dict[str, Any]:
    return {
        'weight': round(pounds_to_metric_tons(truck.total_weight_lb), 3),
        'axle_load': round(pounds_to_metric_tons(truck.axle_weight_lb), 3),
        'axle_count': truck.axle_count,
        'height': round(feet_to_meters(truck.height_ft), 2),
        'width': round(feet_to_meters(truck.width_ft), 2),
        'length': round(feet_to_meters(truck.length_ft), 2),
        'country_crossing_cost': MAXIMUM_BORDER_CROSSING_COST,
        'country_crossing_penalty': MAXIMUM_BORDER_CROSSING_COST,
    }


def translate_rejection(error: UpstreamRequestRejectedError) -> ApplicationError:
    code = error.payload.get('code') if isinstance(error.payload, dict) else None
    error_type = REJECTION_ERRORS.get(code)
    return error_type() if error_type else error


def normalize_route(route: Mapping[str, Any], departure_time: datetime) -> Route:
    (leg,) = route['legs']
    return Route(
        geometry=RouteGeometry.from_encoded(route['geometry'], POLYLINE_PRECISION),
        distance_meters=route['distance'],
        duration_seconds=route['duration'],
        departure_time=departure_time,
        arrival_time=departure_time + timedelta(seconds=route['duration']),
        timing_points=build_timing_points(leg['steps'][:-1]),
        country_codes=frozenset(admin['iso_3166_1_alpha3'] for admin in leg['admins']),
    )


def build_timing_points(steps: Sequence[Mapping[str, Any]]) -> tuple[RouteTimingPoint, ...]:
    timing_points = [RouteTimingPoint(point_index=0, distance_meters=0, elapsed_seconds=0)]
    for step in steps:
        previous = timing_points[-1]
        step_point_count = len(decode_polyline(step['geometry'], POLYLINE_PRECISION))
        timing_points.append(
            RouteTimingPoint(
                point_index=previous.point_index + step_point_count - 1,
                distance_meters=previous.distance_meters + step['distance'],
                elapsed_seconds=previous.elapsed_seconds + step['duration'],
            )
        )
    return tuple(timing_points)
